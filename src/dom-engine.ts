import { CompatLayer } from "./compat.ts";
import { ICONS, isMediaKindEnabled } from "./constants.ts";
import { DownloadService } from "./downloader.ts";
import { HistoryManager } from "./history.ts";
import { resolveLocale, t } from "./i18n.ts";
import {
  extractMediaKeyFromUrl,
  isVideoPosterUrl,
  resolveDomTweetContext,
} from "./media-resolver.ts";
import { TweetCache } from "./parser.ts";
import { getOverlayStyles } from "./styles.ts";
import type { ButtonState, MediaKind, UserSettings } from "./types.ts";
import { UiController } from "./ui.ts";

const MEDIA_URL_RE =
  /\/(?:media|profile_banners|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//;

const SKIP_IMAGE_URLS = new Set([
  "https://pbs.twimg.com/media/GxJIrSUagAAK-ZP?format=jpg&name=240x240",
]);

const RING_CIRCUMFERENCE = 94.25;

interface ButtonMeta {
  kind: MediaKind | "banner" | "multi";
  url: string;
  mediaKey: string | null;
  tweetId: string | null;
  author: string | null;
  videoIndex: number;
  photoIndex: number;
  directVideoUrl: string | null;
}

export class DomEngine {
  private readonly compat: CompatLayer;
  private readonly history: HistoryManager;
  private readonly cache: TweetCache;
  private readonly downloader: DownloadService;
  private readonly ui: UiController;
  private readonly getSettings: () => UserSettings;

  private observer: MutationObserver | null = null;
  private pendingRoots = new Set<Element>();
  private rafScheduled = false;
  private styleEl: HTMLStyleElement | null = null;

  private processedMedia = new WeakSet<Element>();
  private processedArticles = new WeakSet<Element>();
  private processedLinks = new WeakSet<Element>();
  private buttonMeta = new WeakMap<HTMLButtonElement, ButtonMeta>();
  private articleVideoCounters = new WeakMap<Element, Map<string, number>>();
  private lastCleanedTitle = "";
  private lastMediaFilterKey = "";

  constructor(deps: {
    compat: CompatLayer;
    history: HistoryManager;
    cache: TweetCache;
    downloader: DownloadService;
    ui: UiController;
    getSettings: () => UserSettings;
  }) {
    this.compat = deps.compat;
    this.history = deps.history;
    this.cache = deps.cache;
    this.downloader = deps.downloader;
    this.ui = deps.ui;
    this.getSettings = deps.getSettings;
  }

  start(): void {
    this.injectStyles();
    this.applySettingsToDocument();
    this.bindDelegatedEvents();

    // Initial scan of already-rendered body
    if (document.body) {
      this.enqueueRoot(document.body);
    }

    this.observer = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === "attributes") {
          const target = m.target;
          if (target instanceof HTMLImageElement || target instanceof HTMLVideoElement) {
            this.processedMedia.delete(target);
            this.enqueueRoot(target);
          }
          continue;
        }
        const added = m.addedNodes;
        for (let j = 0; j < added.length; j++) {
          const node = added[j];
          if (node.nodeType === Node.ELEMENT_NODE) {
            this.enqueueRoot(node as Element);
          }
        }
      }
      if (this.getSettings().cleanPageTitle) {
        this.cleanDocumentTitle();
      }
    });

    this.observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "poster"],
    });
  }

  destroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.styleEl?.remove();
    this.styleEl = null;
  }

  applySettingsToDocument(): void {
    const s = this.getSettings();
    const root = document.documentElement;
    root.dataset.xmsCorner = s.buttonCorner;
    root.style.setProperty("--xms-btn-offset-x", `${s.buttonOffsetX}px`);
    root.style.setProperty("--xms-btn-offset-y", `${s.buttonOffsetY}px`);
    root.dataset.xmsVisibility = s.buttonVisibility;
    root.dataset.xmsSize = s.buttonSize;
    root.dataset.xmsBadges = String(s.showMediaTypeBadge);
    root.dataset.xmsSaveAll = String(s.showSaveAllBar);
    root.dataset.xmsVisited = String(s.highlightVisitedLinks);
    root.dataset.xmsCarouselGrid = String(s.expandCarouselGrid);

    if (s.directLinks && document.body) {
      this.processDirectLinks(document.body);
    }
    if (s.cleanPageTitle) {
      this.cleanDocumentTitle();
    }

    const filterKey = `${s.enablePhotos}|${s.enableVideos}|${s.enableGifs}`;
    if (filterKey !== this.lastMediaFilterKey) {
      this.lastMediaFilterKey = filterKey;
      this.resyncMediaTypeButtons();
    }
  }

  private resyncMediaTypeButtons(): void {
    const settings = this.getSettings();
    const buttons = document.querySelectorAll<HTMLButtonElement>(".xms-btn");
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      const meta = this.buttonMeta.get(btn);
      const kind = meta?.kind ?? (btn.dataset.kind as ButtonMeta["kind"] | undefined);
      if (!kind || !isMediaKindEnabled(settings, kind)) {
        btn.remove();
      }
    }
    document.querySelectorAll(".xms-save-all-btn").forEach((el) => el.remove());
    this.processedMedia = new WeakSet();
    this.processedArticles = new WeakSet();
    this.articleVideoCounters = new WeakMap();
    if (document.body) this.enqueueRoot(document.body);
  }

  private injectStyles(): void {
    if (this.styleEl) return;
    const style = document.createElement("style");
    style.id = "xms-overlay-styles";
    style.textContent = getOverlayStyles();
    (document.head || document.documentElement).appendChild(style);
    this.styleEl = style;
  }

  private enqueueRoot(el: Element): void {
    if (el.id === "xms-shadow-host" || el.classList?.contains("xms-btn")) return;
    this.pendingRoots.add(el);
    if (!this.rafScheduled) {
      this.rafScheduled = true;
      const schedule =
        typeof requestAnimationFrame === "function"
          ? requestAnimationFrame
          : (fn: FrameRequestCallback) => setTimeout(fn, 16);
      schedule(() => this.flushPending());
    }
  }

  private flushPending(): void {
    this.rafScheduled = false;
    if (this.pendingRoots.size === 0) return;

    const roots = Array.from(this.pendingRoots);
    this.pendingRoots.clear();

    const settings = this.getSettings();

    for (let i = 0; i < roots.length; i++) {
      const root = roots[i];
      if (!root.isConnected) continue;

      // Process videos FIRST so poster <img> deduplication sees existing video buttons
      if (root.tagName === "VIDEO") {
        this.handleVideoElement(root as HTMLVideoElement);
      } else {
        const videos = root.querySelectorAll("video");
        for (let v = 0; v < videos.length; v++) {
          this.handleVideoElement(videos[v]);
        }
      }

      // Process images
      if (root.tagName === "IMG") {
        this.handleImageElement(root as HTMLImageElement);
      } else {
        const imgs = root.querySelectorAll("img");
        for (let k = 0; k < imgs.length; k++) {
          this.handleImageElement(imgs[k]);
        }
      }

      // Process tweets for optional "Save All" button
      if (root.tagName === "ARTICLE" || root.matches?.('[data-testid="tweet"]')) {
        this.maybeMountSaveAllButton(root as HTMLElement);
      } else {
        const articles = root.querySelectorAll('article, [data-testid="tweet"]');
        for (let a = 0; a < articles.length; a++) {
          this.maybeMountSaveAllButton(articles[a] as HTMLElement);
        }
      }

      // Optional: Direct t.co link unwrapping
      if (settings.directLinks) {
        this.processDirectLinks(root);
      }
    }
  }

  private shouldHandleImage(img: HTMLImageElement): boolean {
    const src = img.currentSrc || img.src || "";
    if (!src || src.startsWith("data:") || src.endsWith(".svg")) return false;
    if (SKIP_IMAGE_URLS.has(src)) return false;
    if (img.closest("button")) return false;
    if (img.closest('[data-testid="Tweet-User-Avatar"], .x-avatar')) return false;
    if (src.includes("/profile_images/") || src.includes("/emoji/")) return false;

    // Fast path: known X media CDN URLs don't require waiting for layout width!
    if (MEDIA_URL_RE.test(src)) {
      return true;
    }

    return false;
  }

  private getNextVideoIndex(article: Element | null, tweetId: string | null): number {
    if (!article || !tweetId) return 0;
    let map = this.articleVideoCounters.get(article);
    if (!map) {
      map = new Map<string, number>();
      this.articleVideoCounters.set(article, map);
    }
    const idx = map.get(tweetId) ?? 0;
    map.set(tweetId, idx + 1);
    return idx;
  }

  private findExistingButtonForMediaKey(scope: Element, mediaKey: string | null): HTMLButtonElement | null {
    if (!mediaKey) return null;
    const btns = scope.querySelectorAll<HTMLButtonElement>(".xms-btn");
    for (let i = 0; i < btns.length; i++) {
      const meta = this.buttonMeta.get(btns[i]);
      if (meta && meta.mediaKey === mediaKey) {
        return btns[i];
      }
    }
    return null;
  }

  private findMediaContainer(elem: HTMLElement): HTMLElement {
    const tweetPhoto = elem.closest<HTMLElement>('[data-testid="tweetPhoto"]');
    if (tweetPhoto) return tweetPhoto;

    const videoComp = elem.closest<HTMLElement>('[data-testid="videoComponent"]');
    if (videoComp?.parentElement) return videoComp.parentElement;

    // Prefer X's already-positioned media box. Never pick `display:contents` or
    // a fullscreen overlay <a> that does not actually wrap the media — forcing
    // `position:relative` on those nodes collapses image layout on x.com.
    let node: HTMLElement | null = elem.parentElement;
    let fallback: HTMLElement | null = null;
    for (let depth = 0; node && depth < 8 && node !== document.body; depth++, node = node.parentElement) {
      if (node.tagName === "ARTICLE") break;
      const cls = typeof node.className === "string" ? node.className : "";
      if (cls.includes("contents")) continue;
      if (cls.includes("relative") && (cls.includes("overflow-hidden") || cls.includes("overflow-clip"))) {
        return node;
      }
      if (!fallback) fallback = node;
    }

    const mediaAnchor = elem.closest<HTMLElement>(
      'a[href*="/photo/"], a[href*="/video/"], a[href*="/status/"]'
    );
    if (mediaAnchor && mediaAnchor.contains(elem) && mediaAnchor.querySelector("img, video")) {
      return mediaAnchor;
    }

    return fallback || elem.parentElement || elem;
  }

  private handleVideoElement(video: HTMLVideoElement): void {
    if (this.processedMedia.has(video)) return;
    this.processedMedia.add(video);

    const poster = video.getAttribute("poster") || "";
    const directSrc = video.currentSrc || video.getAttribute("src") || "";
    const mediaKey = extractMediaKeyFromUrl(poster) || extractMediaKeyFromUrl(directSrc);
    const ctx = resolveDomTweetContext(video);
    const scope = ctx.tweetElement || video.parentElement || document.body;
    const container = this.findMediaContainer(video);
    const isGif =
      poster.includes("tweet_video_thumb") ||
      directSrc.includes("/tweet_video/") ||
      Boolean(container.querySelector('[aria-label="GIF"], [data-testid="gifBadge"]'));
    const kind: MediaKind = isGif ? "animated_gif" : "video";
    if (!isMediaKindEnabled(this.getSettings(), kind)) return;

    // Deduplicate against poster image buttons
    const existing = this.findExistingButtonForMediaKey(scope, mediaKey);
    if (existing) {
      const meta = this.buttonMeta.get(existing);
      if (meta && (meta.kind === "video" || meta.kind === "animated_gif")) {
        return;
      }
      existing.remove();
    }

    const videoIndex = this.getNextVideoIndex(ctx.tweetElement, ctx.tweetId);

    const historyKey =
      videoIndex > 0 && ctx.tweetId ? `${ctx.tweetId}-${videoIndex}` : ctx.tweetId || mediaKey || "";
    const alreadySaved = this.history.hasVideo(
      historyKey,
      ctx.tweetId || undefined,
      this.getSettings().historyMode
    );

    this.mountButton(container, {
      kind,
      url: poster || directSrc,
      mediaKey,
      tweetId: ctx.tweetId,
      author: ctx.author,
      videoIndex,
      photoIndex: videoIndex + 1,
      directVideoUrl: directSrc && !directSrc.startsWith("blob:") ? directSrc : null,
    }, alreadySaved, isGif ? "GIF" : "MP4");
  }

  private handleImageElement(img: HTMLImageElement): void {
    if (this.processedMedia.has(img)) return;
    if (!this.shouldHandleImage(img)) return;
    this.processedMedia.add(img);

    const src = img.currentSrc || img.src;
    const mediaKey = extractMediaKeyFromUrl(src);
    const ctx = resolveDomTweetContext(img);
    const container = this.findMediaContainer(img);

    // If this container already hosts a <video>, skip treating its poster <img> as a photo!
    if (container.querySelector("video")) {
      return;
    }

    const scope = ctx.tweetElement || container;
    if (this.findExistingButtonForMediaKey(scope, mediaKey)) {
      return;
    }

    const isBanner = src.includes("/profile_banners/");
    const isThumbTile = Boolean(img.closest('li[role="listitem"]'));
    const isVideoThumb = isVideoPosterUrl(src);
    const isMultiMediaThumb = isThumbTile && Boolean(container.querySelector("svg"));

    // Determine 1-based photo order within the enclosing article
    let photoIndex = 1;
    if (ctx.tweetElement && !isBanner && !isThumbTile) {
      const existingPhotos = ctx.tweetElement.querySelectorAll('.xms-btn[data-kind="photo"]');
      photoIndex = existingPhotos.length + 1;
    }

    let kind: ButtonMeta["kind"] = "photo";
    let badge: string | undefined;
    let alreadySaved = false;

    if (isBanner) {
      kind = "banner";
      badge = "BG";
      alreadySaved = mediaKey
        ? this.history.hasImage(mediaKey, ctx.tweetId || undefined, this.getSettings().historyMode)
        : false;
    } else if (isMultiMediaThumb) {
      kind = "multi";
      badge = "ALL";
      alreadySaved = mediaKey
        ? this.history.hasImage(mediaKey, ctx.tweetId || undefined, this.getSettings().historyMode)
        : false;
    } else if (isVideoThumb) {
      const isGif = src.includes("tweet_video_thumb");
      kind = isGif ? "animated_gif" : "video";
      badge = isGif ? "GIF" : "MP4";
      alreadySaved = this.history.hasVideo(
        ctx.tweetId || mediaKey || "",
        ctx.tweetId || undefined,
        this.getSettings().historyMode
      );
    } else {
      kind = "photo";
      alreadySaved = mediaKey
        ? this.history.hasImage(mediaKey, ctx.tweetId || undefined, this.getSettings().historyMode)
        : false;
    }

    if (!isMediaKindEnabled(this.getSettings(), kind)) return;

    this.mountButton(
      container,
      {
        kind,
        url: src,
        mediaKey,
        tweetId: ctx.tweetId,
        author: ctx.author,
        videoIndex: 0,
        photoIndex,
        directVideoUrl: null,
      },
      alreadySaved,
      badge
    );
  }

  private mountButton(
    container: HTMLElement,
    meta: ButtonMeta,
    alreadySaved: boolean,
    badgeText?: string
  ): HTMLButtonElement | null {
    if (!isMediaKindEnabled(this.getSettings(), meta.kind)) return null;
    container.dataset.xmsWrapper = "true";

    // Clean up any stale button left by React virtualized DOM recycling
    const prevBtn = container.querySelector<HTMLButtonElement>(":scope > .xms-btn");
    if (prevBtn) {
      const prevMeta = this.buttonMeta.get(prevBtn);
      if (prevMeta && prevMeta.mediaKey === meta.mediaKey && prevMeta.kind === meta.kind) {
        return prevBtn;
      }
      prevBtn.remove();
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = badgeText ? "xms-btn xms-has-badge" : "xms-btn";
    btn.dataset.kind = meta.kind;

    const initialState: ButtonState = alreadySaved ? "saved-before" : "idle";
    const locale = resolveLocale(this.getSettings().locale);
    const labelKey = alreadySaved
      ? "btnDownloadedBefore"
      : meta.kind === "multi"
        ? "btnDownloadAll"
        : meta.kind === "animated_gif"
          ? "btnDownloadGif"
          : meta.kind === "video"
            ? "btnDownloadVideo"
            : "btnDownloadImage";

    btn.setAttribute("aria-label", t(locale, labelKey));
    btn.title = t(locale, labelKey);

    btn.innerHTML = `
      <svg class="xms-ring" viewBox="0 0 36 36" aria-hidden="true">
        <circle class="xms-ring-track" cx="18" cy="18" r="15"></circle>
        <circle class="xms-ring-fill" cx="18" cy="18" r="15"></circle>
      </svg>
      <span class="xms-btn-icon">${alreadySaved ? ICONS.historyCheck : meta.kind === "multi" ? ICONS.layers : ICONS.download}</span>
      ${badgeText ? `<span class="xms-btn-badge">${badgeText}</span>` : ""}
    `;

    btn.dataset.state = initialState;
    this.buttonMeta.set(btn, meta);
    container.appendChild(btn);
    return btn;
  }

  private maybeMountSaveAllButton(article: HTMLElement): void {
    if (this.processedArticles.has(article)) return;
    // Do not mount inside nested quoted tweet articles
    if (article.closest('[data-slot="embedded-tweet-frame"]')) return;

    // Count media elements directly owned by this tweet (excluding nested quotes)
    const ownMediaBtns = Array.from(article.querySelectorAll<HTMLButtonElement>(".xms-btn")).filter(
      (b) => {
        const quoteOwner = b.closest('[data-slot="embedded-tweet-frame"]');
        return !quoteOwner || !article.contains(quoteOwner);
      }
    );

    if (ownMediaBtns.length < 2) return;

    // Locate engagement bar (supports BOTH 2026 X DOM and Legacy X DOM)
    const actionBar =
      article.querySelector<HTMLElement>('[data-engagement-action="share"]')?.parentElement ||
      article.querySelector<HTMLElement>('[role="group"]:last-of-type');

    if (!actionBar || actionBar.querySelector(".xms-save-all-btn")) return;

    this.processedArticles.add(article);

    const locale = resolveLocale(this.getSettings().locale);
    const count = String(ownMediaBtns.length);
    const label = `${t(locale, "btnDownloadAll")} (${count})`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "xms-save-all-btn";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.innerHTML = `<span class="xms-save-all-icon">${ICONS.download}<span class="xms-save-all-count">${count}</span></span>`;
    btn.dataset.digits = String(count.length);
    actionBar.appendChild(btn);
  }

  private setButtonState(
    btn: HTMLButtonElement,
    state: ButtonState,
    progressPercent?: number,
    tooltip?: string
  ): void {
    btn.dataset.state = state;
    const iconWrap = btn.querySelector(".xms-btn-icon");
    if (iconWrap) {
      if (state === "saved-now") {
        iconWrap.innerHTML = ICONS.check;
      } else if (state === "saved-before") {
        iconWrap.innerHTML = ICONS.historyCheck;
      } else if (state === "warning") {
        iconWrap.innerHTML = ICONS.warning;
      } else if (state === "error") {
        iconWrap.innerHTML = ICONS.error;
      } else {
        const meta = this.buttonMeta.get(btn);
        iconWrap.innerHTML = meta?.kind === "multi" ? ICONS.layers : ICONS.download;
      }
    }

    const ringFill = btn.querySelector<SVGCircleElement>(".xms-ring-fill");
    if (ringFill) {
      if (typeof progressPercent === "number") {
        const clamped = Math.max(0, Math.min(100, progressPercent));
        const offset = RING_CIRCUMFERENCE * (1 - clamped / 100);
        ringFill.style.setProperty("--xms-ring-offset", offset.toFixed(2));
      } else {
        ringFill.style.setProperty("--xms-ring-offset", String(RING_CIRCUMFERENCE));
      }
    }

    if (tooltip) {
      btn.title = tooltip;
    }
  }

  private bindDelegatedEvents(): void {
    // Single capture-phase click delegation prevents X's own link/lightbox navigation from hijacking clicks
    document.addEventListener(
      "click",
      (ev: MouseEvent) => {
        const target = ev.target as Element | null;
        if (!target) return;

        const mediaBtn = target.closest<HTMLButtonElement>(".xms-btn");
        if (mediaBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();

          if (ev.shiftKey && this.getSettings().shiftClickCopiesUrl) {
            void this.handleCopyDirectUrl(mediaBtn);
          } else {
            void this.handleMediaButtonClick(mediaBtn);
          }
          return;
        }

        const saveAllBtn = target.closest<HTMLButtonElement>(".xms-save-all-btn");
        if (saveAllBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          void this.handleSaveAllClick(saveAllBtn);
        }
      },
      true
    );

    // Right-click on media button copies direct URL when enabled
    document.addEventListener(
      "contextmenu",
      (ev: MouseEvent) => {
        if (!this.getSettings().shiftClickCopiesUrl) return;
        const target = ev.target as Element | null;
        const mediaBtn = target?.closest<HTMLButtonElement>(".xms-btn");
        if (!mediaBtn) return;
        ev.preventDefault();
        ev.stopPropagation();
        void this.handleCopyDirectUrl(mediaBtn);
      },
      true
    );

    // Lightbox quick shortcut: press `S` when viewing /photo/ or /video/ fullscreen
    window.addEventListener("keydown", (ev: KeyboardEvent) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      if (ev.key !== "s" && ev.key !== "S") return;
      const active = document.activeElement;
      if (
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          (active as HTMLElement).isContentEditable)
      ) {
        return;
      }
      if (!/\/status\/\d+\/(photo|video)\/\d+/.test(location.pathname)) return;
      const dialogBtn =
        document.querySelector<HTMLButtonElement>('[role="dialog"] .xms-btn') ||
        document.querySelector<HTMLButtonElement>(".xms-btn");
      if (dialogBtn) {
        ev.preventDefault();
        void this.handleMediaButtonClick(dialogBtn);
      }
    });
  }

  private async handleCopyDirectUrl(btn: HTMLButtonElement): Promise<void> {
    const meta = this.buttonMeta.get(btn);
    if (!meta) return;
    const locale = resolveLocale(this.getSettings().locale);

    try {
      const directUrl = await this.downloader.resolveDirectUrl({
        kind: meta.kind === "multi" ? "photo" : meta.kind,
        tweetId: meta.tweetId,
        url: meta.url,
        videoIndex: meta.videoIndex,
      });
      const ok = await this.compat.copyText(directUrl);
      this.ui.showToast({
        id: `copy-${Date.now()}`,
        kind: ok ? "success" : "error",
        title: t(locale, ok ? "toastCopied" : "toastCopyFailed"),
        detail: directUrl,
      });
    } catch (err) {
      this.ui.showToast({
        id: `copy-err-${Date.now()}`,
        kind: "error",
        title: t(locale, "toastCopyFailed"),
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private async handleMediaButtonClick(btn: HTMLButtonElement): Promise<void> {
    const meta = this.buttonMeta.get(btn);
    if (!meta) return;
    if (btn.dataset.state === "downloading" || btn.dataset.state === "queued") return;

    const locale = resolveLocale(this.getSettings().locale);

    // Refresh tweet context in case SPA navigation updated DOM lazily
    if (!meta.tweetId || !meta.author) {
      const freshCtx = resolveDomTweetContext(btn);
      if (freshCtx.tweetId) meta.tweetId = freshCtx.tweetId;
      if (freshCtx.author) meta.author = freshCtx.author;
    }

    if (meta.kind === "multi") {
      await this.handleMultiMediaThumbClick(btn, meta);
      return;
    }

    this.setButtonState(btn, "queued", 0);

    try {
      let outcome;
      if (meta.kind === "video" || meta.kind === "animated_gif") {
        outcome = await this.downloader.resolveAndDownloadVideo({
          tweetId: meta.tweetId || "",
          authorHint: meta.author,
          posterUrl: meta.url,
          directVideoUrl: meta.directVideoUrl,
          videoIndex: meta.videoIndex,
          onProgress: (p) => {
            this.setButtonState(btn, "downloading", p.percent, `${p.percent}%`);
          },
        });
      } else {
        const cachedTweet = meta.tweetId ? this.cache.get(meta.tweetId) : undefined;
        const matchedPhoto = cachedTweet?.medias.find(
          (m) =>
            extractMediaKeyFromUrl(m.previewUrl) === meta.mediaKey ||
            extractMediaKeyFromUrl(m.downloadUrl) === meta.mediaKey
        );

        outcome = await this.downloader.downloadPhoto({
          kind: meta.kind,
          tweetId: meta.tweetId || "0",
          author: cachedTweet?.author || meta.author || "unknown",
          authorName: cachedTweet?.authorName,
          url: matchedPhoto?.downloadUrl || meta.url,
          mediaId: matchedPhoto?.mediaId,
          index: matchedPhoto?.index ?? meta.photoIndex,
          createdAt: cachedTweet?.createdAt,
          width: matchedPhoto?.width,
          height: matchedPhoto?.height,
          onProgress: (p) => {
            this.setButtonState(btn, "downloading", p.percent, `${p.percent}%`);
          },
        });
      }

      if (outcome.isSample) {
        this.setButtonState(btn, "warning", 100, t(locale, "toastSampleFallback"));
        this.ui.showToast({
          id: `warn-${Date.now()}`,
          kind: "warning",
          title: t(locale, "toastSampleFallback"),
          detail: outcome.filename,
        });
      } else {
        this.setButtonState(btn, "saved-now", 100, `${t(locale, "btnDownloadedNow")}: ${outcome.filename}`);
        this.ui.showToast({
          id: `saved-${outcome.filename}`,
          kind: "success",
          title: t(locale, "toastSaved"),
          detail: outcome.filename,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setButtonState(btn, "error", 0, msg);
      this.ui.showToast({
        id: `err-${Date.now()}`,
        kind: "error",
        title: t(locale, "toastDownloadFailed"),
        detail: msg,
        retry: () => void this.handleMediaButtonClick(btn),
      });
    }
  }

  private async handleMultiMediaThumbClick(
    btn: HTMLButtonElement,
    meta: ButtonMeta
  ): Promise<void> {
    const locale = resolveLocale(this.getSettings().locale);
    const toastId = `batch-${meta.tweetId || Date.now()}`;
    this.setButtonState(btn, "downloading", 10);
    this.ui.showToast({
      id: toastId,
      kind: "progress",
      title: t(locale, "toastBatchStart"),
      progress: 10,
    });

    try {
      const res = await this.downloader.downloadAllFromTweet(
        meta.tweetId || "",
        meta.author,
        [meta.url],
        (done, total) => {
          const pct = Math.round((done / total) * 100);
          this.setButtonState(btn, "downloading", pct, `${done}/${total}`);
          this.ui.showToast({
            id: toastId,
            kind: "progress",
            title: `${t(locale, "toastBatchStart")} (${done}/${total})`,
            progress: pct,
          });
        }
      );

      this.setButtonState(btn, res.failed > 0 ? "warning" : "saved-now", 100);
      this.ui.showToast({
        id: toastId,
        kind: res.failed > 0 ? "warning" : "success",
        title: `${t(locale, "toastBatchDone")} (${res.succeeded}/${res.total})`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setButtonState(btn, "error", 0, msg);
      this.ui.showToast({
        id: toastId,
        kind: "error",
        title: t(locale, "toastDownloadFailed"),
        detail: msg,
        retry: () => void this.handleMultiMediaThumbClick(btn, meta),
      });
    }
  }

  private async handleSaveAllClick(saveAllBtn: HTMLButtonElement): Promise<void> {
    if (saveAllBtn.dataset.state === "downloading") return;
    const article = saveAllBtn.closest<HTMLElement>('article, [data-testid="tweet"]');
    if (!article) return;

    const locale = resolveLocale(this.getSettings().locale);
    const ctx = resolveDomTweetContext(saveAllBtn);

    const ownMediaBtns = Array.from(article.querySelectorAll<HTMLButtonElement>(".xms-btn")).filter(
      (b) => {
        const q = b.closest('[data-slot="embedded-tweet-frame"]');
        return !q || !article.contains(q);
      }
    );
    const hasVideoInDom = ownMediaBtns.some(
      (b) => b.dataset.kind === "video" || b.dataset.kind === "animated_gif"
    );
    const ownPhotos = ownMediaBtns
      .map((b) => this.buttonMeta.get(b)?.url)
      .filter((u): u is string => Boolean(u));

    const toastId = `saveall-${ctx.tweetId || Date.now()}`;
    saveAllBtn.dataset.state = "downloading";
    this.ui.showToast({
      id: toastId,
      kind: "progress",
      title: `${t(locale, "toastBatchStart")} @${ctx.author || ""}`.trim(),
      progress: 5,
    });

    try {
      const res = await this.downloader.downloadAllFromTweet(
        ctx.tweetId || "",
        ctx.author,
        ownPhotos,
        (done, total) => {
          const pct = Math.round((done / total) * 100);
          this.ui.showToast({
            id: toastId,
            kind: "progress",
            title: `${t(locale, "toastBatchStart")} (${done}/${total})`,
            progress: pct,
          });
        },
        { skipNetworkIfPhotosPresent: !hasVideoInDom }
      );

      saveAllBtn.dataset.state = "saved-now";
      this.ui.showToast({
        id: toastId,
        kind: res.failed > 0 ? "warning" : "success",
        title: `${t(locale, "toastBatchDone")} (${res.succeeded}/${res.total})`,
      });
    } catch (err) {
      saveAllBtn.dataset.state = "idle";
      this.ui.showToast({
        id: toastId,
        kind: "error",
        title: t(locale, "toastDownloadFailed"),
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private processDirectLinks(root: Element): void {
    const anchors = root.querySelectorAll<HTMLAnchorElement>('a[href^="https://t.co/"]');
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (this.processedLinks.has(a)) continue;
      this.processedLinks.add(a);

      const text = (a.textContent || "").trim();
      if (!text || text.endsWith("…") || text.includes(" ")) continue;

      const cleanUrl = /^https?:\/\//i.test(text) ? text : `https://${text}`;
      try {
        const parsed = new URL(cleanUrl);
        if (parsed.hostname.includes(".")) {
          a.dataset.xmsOrigHref = a.href;
          a.href = parsed.toString();
          a.rel = "nofollow noopener noreferrer";
        }
      } catch {
        // leave untouched
      }
    }
  }

  private cleanDocumentTitle(): void {
    if (!/\/status\/\d+/.test(location.pathname)) return;
    const raw = document.title;
    if (!raw || raw === this.lastCleanedTitle) return;

    const cleaned = raw
      .replace(/\s+on X:\s+/i, ": ")
      .replace(/\s*\/\s*X$/, "")
      .trim();

    if (cleaned && cleaned !== raw) {
      document.title = cleaned;
      this.lastCleanedTitle = cleaned;
    }
  }
}

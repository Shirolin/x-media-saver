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
import type { ButtonState, MediaItem, MediaKind, TweetRecord, UserSettings } from "./types.ts";
import { UiController } from "./ui.ts";

const MEDIA_URL_RE =
  /\/(?:media|profile_banners|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//;

const SKIP_IMAGE_URLS = new Set([
  "https://pbs.twimg.com/media/GxJIrSUagAAK-ZP?format=jpg&name=240x240",
]);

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
  private buttonsByTweetId = new Map<string, Set<HTMLButtonElement>>();
  private unresolvedButtons = new Set<HTMLButtonElement>();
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
          } else if (typeof HTMLSourceElement !== "undefined" && target instanceof HTMLSourceElement) {
            const parentVideo = target.parentElement;
            if (parentVideo && parentVideo.tagName === "VIDEO") {
              this.processedMedia.delete(parentVideo);
              this.enqueueRoot(parentVideo);
            }
          }
          continue;
        }
        const added = m.addedNodes;
        for (let j = 0; j < added.length; j++) {
          const node = added[j];
          if (node.nodeType === Node.ELEMENT_NODE) {
            const el = node as Element;
            if (el.tagName === "SOURCE" && el.parentElement?.tagName === "VIDEO") {
              this.processedMedia.delete(el.parentElement);
              this.enqueueRoot(el.parentElement);
            } else {
              this.enqueueRoot(el);
            }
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
    this.buttonsByTweetId.clear();
    this.unresolvedButtons.clear();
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
    this.buttonsByTweetId.clear();
    this.unresolvedButtons.clear();
    const buttons = document.querySelectorAll<HTMLButtonElement>(".xms-btn");
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      const meta = this.buttonMeta.get(btn);
      const kind = meta?.kind ?? (btn.dataset.kind as ButtonMeta["kind"] | undefined);
      if (!kind || !isMediaKindEnabled(settings, kind)) {
        btn.remove();
      } else if (meta && btn.isConnected) {
        this.indexButton(btn, meta);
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

  private indexButton(btn: HTMLButtonElement, meta: ButtonMeta): void {
    if (meta.kind === "banner" || meta.kind === "multi") return;
    if (meta.tweetId) {
      let bucket = this.buttonsByTweetId.get(meta.tweetId);
      if (!bucket) {
        bucket = new Set<HTMLButtonElement>();
        this.buttonsByTweetId.set(meta.tweetId, bucket);
      }
      bucket.add(btn);
      this.unresolvedButtons.delete(btn);
    } else {
      this.unresolvedButtons.add(btn);
    }
  }

  private unindexButton(btn: HTMLButtonElement, tweetIdHint?: string | null): void {
    this.unresolvedButtons.delete(btn);
    const tweetId = tweetIdHint ?? this.buttonMeta.get(btn)?.tweetId;
    if (tweetId) {
      const bucket = this.buttonsByTweetId.get(tweetId);
      if (bucket) {
        bucket.delete(btn);
        if (bucket.size === 0) {
          this.buttonsByTweetId.delete(tweetId);
        }
      }
    }
  }

  private getPreviewMediaKey(media: MediaItem): string | null {
    if (media.previewMediaKey !== undefined) return media.previewMediaKey;
    const key = extractMediaKeyFromUrl(media.previewUrl);
    media.previewMediaKey = key;
    return key;
  }

  private getDownloadMediaKey(media: MediaItem): string | null {
    if (media.downloadMediaKey !== undefined) return media.downloadMediaKey;
    const key =
      media.downloadUrl === media.previewUrl
        ? this.getPreviewMediaKey(media)
        : extractMediaKeyFromUrl(media.downloadUrl);
    media.downloadMediaKey = key;
    return key;
  }

  private findCachedMediaInRecord(
    record: TweetRecord | undefined,
    mediaKey: string | null,
    url: string | null
  ): MediaItem | null {
    if (!record || record.medias.length === 0) return null;
    const key = mediaKey || extractMediaKeyFromUrl(url);
    if (key) {
      for (let i = 0; i < record.medias.length; i++) {
        const m = record.medias[i];
        if (
          m.mediaId === key ||
          m.mediaKey === key ||
          this.getPreviewMediaKey(m) === key ||
          this.getDownloadMediaKey(m) === key
        ) {
          return m;
        }
      }
    }
    const clean = url ? url.split("?")[0] : "";
    if (clean) {
      for (let i = 0; i < record.medias.length; i++) {
        const m = record.medias[i];
        const preview = m.previewUrl ? m.previewUrl.split("?")[0] : "";
        const download = m.downloadUrl ? m.downloadUrl.split("?")[0] : "";
        if (preview === clean || download === clean) {
          return m;
        }
      }
    }
    return null;
  }

  private findCachedMedia(
    tweetId: string | null,
    mediaKey: string | null,
    url: string | null,
    record?: TweetRecord
  ): MediaItem | null {
    if (record) {
      return this.findCachedMediaInRecord(record, mediaKey, url);
    }
    if (!tweetId) return null;
    return this.findCachedMediaInRecord(this.cache.peek(tweetId), mediaKey, url);
  }

  private hasGifIndicator(video: HTMLVideoElement, container: HTMLElement): boolean {
    const ownLabel = (video.getAttribute("aria-label") || "").toUpperCase();
    if (/\bGIF\b/.test(ownLabel)) return true;
    const badge = container.querySelector<HTMLElement>('[aria-label="GIF"], [data-testid="gifBadge"], [data-testid="GifBadge"]');
    if (badge) return true;
    const posterAlt = (container.querySelector("img")?.getAttribute("alt") || "").toUpperCase();
    return /\bGIF\b/.test(posterAlt);
  }

  private reconcileButton(
    btn: HTMLButtonElement,
    meta: ButtonMeta,
    record: TweetRecord
  ): void {
    const cached = this.findCachedMedia(meta.tweetId, meta.mediaKey, meta.url, record);
    if (!cached) return;

    const nextKind: MediaKind = cached.type;
    if (nextKind === meta.kind) {
      if (!meta.url && cached.previewUrl) meta.url = cached.previewUrl;
      if (!meta.mediaKey && cached.previewUrl) {
        meta.mediaKey = this.getPreviewMediaKey(cached);
      }
      return;
    }

    const container = btn.parentElement;
    if (!container) return;
    const nextMeta: ButtonMeta = {
      ...meta,
      kind: nextKind,
      url: meta.url || cached.previewUrl,
      mediaKey: meta.mediaKey || this.getPreviewMediaKey(cached),
      videoIndex: nextKind === "photo" ? 0 : meta.videoIndex,
    };
    const badge =
      nextKind === "animated_gif" ? "GIF" : nextKind === "video" ? "MP4" : undefined;
    this.mountButton(container, nextMeta, btn.dataset.state === "saved-before", badge);
  }

  private reconcileBucket(tweetId: string, record: TweetRecord): void {
    const bucket = this.buttonsByTweetId.get(tweetId);
    if (!bucket || bucket.size === 0) return;

    const buttons = Array.from(bucket);
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      if (!btn.isConnected) {
        bucket.delete(btn);
        continue;
      }
      const meta = this.buttonMeta.get(btn);
      if (!meta || meta.kind === "banner" || meta.kind === "multi") {
        bucket.delete(btn);
        continue;
      }
      this.reconcileButton(btn, meta, record);
    }
    if (bucket.size === 0) {
      this.buttonsByTweetId.delete(tweetId);
    }
  }

  private reconcileUnresolvedButtons(batchById?: Map<string, TweetRecord>): void {
    if (this.unresolvedButtons.size === 0) return;
    const buttons = Array.from(this.unresolvedButtons);
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      if (!btn.isConnected) {
        this.unresolvedButtons.delete(btn);
        continue;
      }
      const meta = this.buttonMeta.get(btn);
      if (!meta || meta.kind === "banner" || meta.kind === "multi") {
        this.unresolvedButtons.delete(btn);
        continue;
      }

      const ctx = resolveDomTweetContext(btn);
      if (!ctx.tweetId) continue;

      meta.tweetId = ctx.tweetId;
      if (ctx.author) {
        meta.author = ctx.author;
      }
      this.indexButton(btn, meta);

      const batchRecord = batchById?.get(ctx.tweetId);
      const cachedRecord = this.cache.peek(ctx.tweetId);
      const record =
        cachedRecord && (!batchRecord || cachedRecord.medias.length > batchRecord.medias.length)
          ? cachedRecord
          : batchRecord ?? cachedRecord;
      if (record && record.medias.length > 0) {
        this.reconcileButton(btn, meta, record);
      }
    }
  }

  /**
   * Reconciles already-mounted media buttons with GraphQL metadata that arrived after
   * the DOM rendered (e.g. a poster image is first seen as a photo, then a delayed
   * player or timeline response reveals it is a video/GIF).
   */
  refreshButtonsFromCache(capturedTweets?: TweetRecord[]): void {
    if (capturedTweets !== undefined) {
      let batchById: Map<string, TweetRecord> | undefined;
      if (this.unresolvedButtons.size > 0 && capturedTweets.length > 0) {
        batchById = new Map<string, TweetRecord>();
      }

      for (let i = 0; i < capturedTweets.length; i++) {
        const tweet = capturedTweets[i];
        if (!tweet || tweet.medias.length === 0) continue;
        if (batchById) {
          const prev = batchById.get(tweet.tweetId);
          if (!prev || tweet.medias.length >= prev.medias.length) {
            batchById.set(tweet.tweetId, tweet);
          }
        }
        if (!this.buttonsByTweetId.has(tweet.tweetId)) continue;
        const cachedRecord = this.cache.peek(tweet.tweetId);
        const record =
          cachedRecord && cachedRecord.medias.length > tweet.medias.length ? cachedRecord : tweet;
        this.reconcileBucket(tweet.tweetId, record);
      }

      this.reconcileUnresolvedButtons(batchById);
      return;
    }

    const entries = Array.from(this.buttonsByTweetId.entries());
    for (let i = 0; i < entries.length; i++) {
      const [tweetId, bucket] = entries[i];
      const record = this.cache.peek(tweetId);
      if (!record || record.medias.length === 0) {
        for (const btn of Array.from(bucket)) {
          if (!btn.isConnected) {
            bucket.delete(btn);
          }
        }
        if (bucket.size === 0) {
          this.buttonsByTweetId.delete(tweetId);
        }
        continue;
      }
      this.reconcileBucket(tweetId, record);
    }

    this.reconcileUnresolvedButtons();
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

    let poster = video.poster || video.getAttribute("poster") || "";
    const sourceEl = video.querySelector<HTMLSourceElement>("source[src]");
    const directSrc =
      video.currentSrc || video.getAttribute("src") || sourceEl?.getAttribute("src") || "";
    const ctx = resolveDomTweetContext(video);
    const scope = ctx.tweetElement || video.parentElement || document.body;
    const container = this.findMediaContainer(video);
    let mediaKey = extractMediaKeyFromUrl(poster) || extractMediaKeyFromUrl(directSrc);
    if (!poster && !directSrc) {
      const posterImg = container.querySelector<HTMLImageElement>(
        'img[alt="Video thumbnail"], img[src*="thumb/"], img[src*="/media/"]'
      );
      if (posterImg) {
        poster = posterImg.currentSrc || posterImg.src || posterImg.getAttribute("src") || "";
        mediaKey = extractMediaKeyFromUrl(poster);
      }
    }

    const cached = this.findCachedMedia(ctx.tweetId, mediaKey, poster || directSrc);
    const domSaysGif =
      poster.includes("tweet_video_thumb") ||
      directSrc.includes("/tweet_video/") ||
      this.hasGifIndicator(video, container);
    const kind: MediaKind =
      cached && (cached.type === "video" || cached.type === "animated_gif")
        ? cached.type
        : domSaysGif
          ? "animated_gif"
          : "video";
    if (!isMediaKindEnabled(this.getSettings(), kind)) return;

    // Deduplicate against poster image buttons
    const existing = this.findExistingButtonForMediaKey(scope, mediaKey);
    if (existing) {
      const meta = this.buttonMeta.get(existing);
      if (meta && (meta.kind === "video" || meta.kind === "animated_gif")) {
        if (meta.kind === kind) {
          if (!meta.url && (poster || directSrc)) meta.url = poster || directSrc;
          if (!meta.directVideoUrl && directSrc && !directSrc.startsWith("blob:")) {
            meta.directVideoUrl = directSrc;
          }
          return;
        }
        const existingContainer = existing.parentElement;
        if (existingContainer) {
          this.mountButton(
            existingContainer,
            {
              ...meta,
              kind,
              url: poster || directSrc || meta.url,
              mediaKey: mediaKey || meta.mediaKey,
              directVideoUrl: directSrc && !directSrc.startsWith("blob:") ? directSrc : meta.directVideoUrl,
            },
            existing.dataset.state === "saved-before",
            kind === "animated_gif" ? "GIF" : "MP4"
          );
          return;
        }
      }
      this.unindexButton(existing);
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
    }, alreadySaved, kind === "animated_gif" ? "GIF" : "MP4");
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
    const cachedMedia = this.findCachedMedia(ctx.tweetId, mediaKey, src);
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
    } else if (cachedMedia && (cachedMedia.type === "video" || cachedMedia.type === "animated_gif")) {
      kind = cachedMedia.type;
      badge = kind === "animated_gif" ? "GIF" : "MP4";
      alreadySaved = this.history.hasVideo(
        ctx.tweetId || mediaKey || "",
        ctx.tweetId || undefined,
        this.getSettings().historyMode
      );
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
      this.unindexButton(prevBtn);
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
      <span class="xms-btn-icon">${alreadySaved ? ICONS.historyCheck : meta.kind === "multi" ? ICONS.layers : ICONS.download}</span>
      ${badgeText ? `<span class="xms-btn-badge">${badgeText}</span>` : ""}
    `;
    btn.style.setProperty("--xms-progress", "0");

    btn.dataset.state = initialState;
    this.buttonMeta.set(btn, meta);
    this.indexButton(btn, meta);
    container.appendChild(btn);
    return btn;
  }

  private buildSaveAllButton(share: HTMLElement | null, label: string): HTMLButtonElement {
    const btn = (
      share ? (share.cloneNode(true) as HTMLElement) : document.createElement("button")
    ) as HTMLButtonElement;
    if (btn.tagName !== "BUTTON") {
      const fallback = document.createElement("button");
      fallback.className = share?.className || "";
      fallback.innerHTML = share?.innerHTML || "";
      return this.buildSaveAllButton(fallback, label);
    }
    btn.type = "button";
    btn.classList.add("xms-save-all-btn");
    for (const attr of [...btn.attributes]) {
      const name = attr.name;
      if (name === "class" || name === "type") continue;
      btn.removeAttribute(name);
    }
    btn.title = label;
    btn.setAttribute("aria-label", label);
    const pill =
      btn.querySelector<HTMLElement>(".x-engagement-pill") ||
      btn.querySelector<HTMLElement>(":scope > span");
    if (pill) {
      pill.innerHTML = ICONS.downloadBar;
    } else {
      btn.innerHTML = `<span class="xms-save-all-icon">${ICONS.downloadBar}</span>`;
    }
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
    const share = article.querySelector<HTMLElement>('[data-engagement-action="share"]');
    const actionBar =
      share?.parentElement || article.querySelector<HTMLElement>('[role="group"]:last-of-type');

    if (!actionBar || actionBar.querySelector(".xms-save-all-btn")) return;

    this.processedArticles.add(article);

    const locale = resolveLocale(this.getSettings().locale);
    const count = String(ownMediaBtns.length);
    const label = t(locale, "btnSaveAllCount").replace("{count}", count);
    const btn = this.buildSaveAllButton(share, label);
    if (share && share.parentElement === actionBar) {
      share.insertAdjacentElement("afterend", btn);
    } else {
      actionBar.appendChild(btn);
    }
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

    const clamped = Math.max(0, Math.min(100, progressPercent ?? 0));
    btn.style.setProperty("--xms-progress", (clamped / 100).toFixed(3));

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
        if (!this.getSettings().rightClickCopiesUrl) return;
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
        id: "xms-copy",
        kind: ok ? "success" : "error",
        title: t(locale, ok ? "toastCopied" : "toastCopyFailed"),
      });
    } catch (err) {
      this.ui.showToast({
        id: "xms-copy",
        kind: "error",
        title: t(locale, "toastCopyFailed"),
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
      const hadTweetId = Boolean(meta.tweetId);
      const freshCtx = resolveDomTweetContext(btn);
      if (freshCtx.tweetId) meta.tweetId = freshCtx.tweetId;
      if (freshCtx.author) meta.author = freshCtx.author;
      if (!hadTweetId && meta.tweetId) {
        this.indexButton(btn, meta);
      }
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
            this.getPreviewMediaKey(m) === meta.mediaKey ||
            this.getDownloadMediaKey(m) === meta.mediaKey
        );

        outcome = await this.downloader.downloadPhoto({
          kind: meta.kind,
          tweetId: meta.tweetId || "0",
          author: cachedTweet?.author || meta.author || "unknown",
          authorName: cachedTweet?.authorName,
          authorId: cachedTweet?.authorId,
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
          id: "xms-sample",
          kind: "warning",
          title: t(locale, "toastSampleFallback"),
        });
      } else {
        this.setButtonState(btn, "saved-now", 100, t(locale, "btnDownloadedNow"));
        this.ui.showToast({
          id: "xms-saved",
          kind: "success",
          title: t(locale, "toastSaved"),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setButtonState(btn, "error", 0, msg);
      this.ui.showToast({
        id: "xms-error",
        kind: "error",
        title: t(locale, "toastDownloadFailed"),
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
      title: "0/1",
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
            title: `${done}/${total}`,
          });
        }
      );

      this.setButtonState(btn, res.failed > 0 ? "warning" : "saved-now", 100);
      this.ui.showToast({
        id: toastId,
        kind: res.failed > 0 ? "warning" : "success",
        title: res.failed > 0 ? `${res.succeeded}/${res.total}` : t(locale, "toastSaved"),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setButtonState(btn, "error", 0, msg);
      this.ui.showToast({
        id: toastId,
        kind: "error",
        title: t(locale, "toastDownloadFailed"),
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
      title: `0/${ownMediaBtns.length}`,
    });

    try {
      const res = await this.downloader.downloadAllFromTweet(
        ctx.tweetId || "",
        ctx.author,
        ownPhotos,
        (done, total) => {
          this.ui.showToast({
            id: toastId,
            kind: "progress",
            title: `${done}/${total}`,
          });
        },
        { skipNetworkIfPhotosPresent: !hasVideoInDom }
      );

      saveAllBtn.dataset.state = "saved-now";
      this.ui.showToast({
        id: toastId,
        kind: res.failed > 0 ? "warning" : "success",
        title: res.failed > 0 ? `${res.succeeded}/${res.total}` : t(locale, "toastSaved"),
      });
    } catch (err) {
      saveAllBtn.dataset.state = "idle";
      this.ui.showToast({
        id: toastId,
        kind: "error",
        title: t(locale, "toastDownloadFailed"),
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

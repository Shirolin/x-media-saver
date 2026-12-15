import {
  DEFAULT_FIELD_TOGGLES,
  DEFAULT_GRAPHQL_FEATURES,
  FALLBACK_QUERY_IDS,
  PUBLIC_BEARER_TOKEN,
} from "./constants.ts";
import { CompatLayer, getCookie } from "./compat.ts";
import { NetworkInterceptor } from "./interceptor.ts";
import {
  computeSyndicationToken,
  extractTweetsFromGraphQL,
  normalizePhotoUrl,
  parseSyndicationTweet,
  TweetCache,
} from "./parser.ts";
import type { ImageFormatPreference, MediaItem, TweetRecord } from "./types.ts";

export interface DomTweetContext {
  tweetId: string | null;
  author: string | null;
  url: string | null;
  tweetElement: HTMLElement | null;
  isQuoted: boolean;
}

export function extractStatusInfoFromUrl(rawUrl: string | null | undefined): {
  author: string | null;
  tweetId: string | null;
} {
  if (!rawUrl) return { author: null, tweetId: null };
  const m = rawUrl.match(/(?:https?:\/\/(?:mobile\.)?(?:x|twitter)\.com)?\/([^/?#]+)\/status\/(\d+)/i);
  if (!m) return { author: null, tweetId: null };
  return { author: m[1] === "i" ? null : m[1], tweetId: m[2] };
}

/**
 * Extracts a stable, query-param-independent key for any X media URL.
 */
export function extractMediaKeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url, "https://pbs.twimg.com");
    const mediaMatch = u.pathname.match(/\/media\/([^/.:]+)/);
    if (mediaMatch) return mediaMatch[1];

    const thumbMatch = u.pathname.match(
      /\/(?:ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\/([^/.]+)/
    );
    if (thumbMatch) return thumbMatch[1];

    const videoMatch = u.pathname.match(
      /\/(?:ext_tw_video|amplify_video|tweet_video)\/([^/.]+)/
    );
    if (videoMatch) return videoMatch[1];

    const bannerMatch = u.pathname.match(/\/profile_banners\/(\d+\/\d+)/);
    if (bannerMatch) return `banner_${bannerMatch[1]}`;

    return u.pathname;
  } catch {
    return null;
  }
}

export function isVideoPosterUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return (
    url.includes("ext_tw_video_thumb") ||
    url.includes("amplify_video_thumb") ||
    url.includes("tweet_video_thumb")
  );
}

/**
 * Derives direct GIF MP4 URL from its tweet_video_thumb poster URL without any API request!
 * Example: https://pbs.twimg.com/tweet_video_thumb/GX12345ab.jpg -> https://video.twimg.com/tweet_video/GX12345ab.mp4
 */
export function deriveGifMp4Url(posterUrl: string | null | undefined): string | null {
  if (!posterUrl || !posterUrl.includes("tweet_video_thumb")) return null;
  try {
    const u = new URL(posterUrl);
    const m = u.pathname.match(/\/tweet_video_thumb\/([^/.]+)/);
    if (m && m[1]) {
      return `https://video.twimg.com/tweet_video/${m[1]}.mp4`;
    }
  } catch {
    // ignore
  }
  return null;
}

function formatFromPhotoUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const fmt = u.searchParams.get("format");
    if (fmt) {
      const f = fmt.toLowerCase();
      return f === "jpeg" ? "jpg" : f;
    }
    const m = u.pathname.match(/\.(jpg|jpeg|png|webp|avif)$/i);
    if (m) {
      const f = m[1].toLowerCase();
      return f === "jpeg" ? "jpg" : f;
    }
  } catch {
    // ignore invalid url
  }
  return "jpg";
}

/**
 * Builds an ordered list of photo download candidate URLs from highest quality to safe fallback.
 * Format preference only changes which CDN variants are tried first; local transcoding happens later.
 */
export function buildPhotoFallbackChain(
  rawUrl: string,
  formatPref: ImageFormatPreference = "original"
): { url: string; isSample: boolean }[] {
  const candidates: { url: string; isSample: boolean }[] = [];
  const seen = new Set<string>();
  const add = (url: string, isSample: boolean) => {
    if (!seen.has(url)) {
      seen.add(url);
      candidates.push({ url, isSample });
    }
  };

  if (!rawUrl.includes("/media/")) {
    add(rawUrl, false);
    return candidates;
  }

  const makeVariant = (size: string, format: string): string => {
    try {
      const normalized = normalizePhotoUrl(rawUrl, size, false);
      const u = new URL(normalized);
      u.searchParams.set("format", format);
      u.searchParams.set("name", size);
      return u.toString();
    } catch {
      return rawUrl;
    }
  };

  const nativeFmt = formatFromPhotoUrl(rawUrl);
  const origFmt = nativeFmt === "webp" ? "jpg" : nativeFmt;

  if (formatPref === "webp") {
    add(makeVariant("orig", "webp"), false);
    add(makeVariant("orig", "jpg"), false);
    add(makeVariant("orig", "png"), false);
    add(makeVariant("4096x4096", "webp"), false);
    add(makeVariant("large", "webp"), true);
    add(makeVariant("medium", "webp"), true);
  } else if (formatPref === "jpg") {
    add(makeVariant("orig", "jpg"), false);
    add(makeVariant("orig", "png"), false);
    add(makeVariant("4096x4096", "jpg"), false);
    add(makeVariant("large", "jpg"), true);
    add(makeVariant("medium", "jpg"), true);
  } else {
    add(makeVariant("orig", origFmt), false);
    if (origFmt !== "png") add(makeVariant("orig", "png"), false);
    if (origFmt !== "jpg") add(makeVariant("orig", "jpg"), false);
    add(makeVariant("4096x4096", origFmt), false);
    add(makeVariant("large", origFmt), true);
    add(makeVariant("medium", origFmt), true);
  }

  add(rawUrl, true);
  return candidates;
}

/**
 * Resolves the exact tweet that owns `innerElem` across BOTH:
 * - 2026 redesigned X DOM (`<article>`, `[data-slot="embedded-tweet-frame"]`, `[data-href*="/status/"]`)
 * - Legacy X DOM (`article[data-testid="tweet"]`, `a[href*="/status/"]`, `<time>`)
 * - `/media` grid items & Lightbox (`/status/ID/photo/1`)
 *
 * Crucially prevents the Issue #67 bug where main-tweet media accidentally picked a quoted tweet's link!
 */
export function resolveDomTweetContext(innerElem: HTMLElement): DomTweetContext {
  // 1. Check if inside an embedded quoted tweet frame (2026 X DOM)
  const embeddedQuote = innerElem.closest<HTMLElement>('[data-slot="embedded-tweet-frame"]');
  if (embeddedQuote) {
    const dataHref = embeddedQuote.getAttribute("data-href");
    const info = extractStatusInfoFromUrl(dataHref);
    if (info.tweetId) {
      return {
        tweetId: info.tweetId,
        author: info.author,
        url: dataHref ? new URL(dataHref, location.origin).href : null,
        tweetElement: embeddedQuote.querySelector("article") || embeddedQuote,
        isQuoted: true,
      };
    }
  }

  // 2. Direct ancestor anchor link to /status/ (e.g. photo wrapper <a> or /media grid tile)
  const directAnchor = innerElem.closest<HTMLAnchorElement>('a[href*="/status/"]');
  if (directAnchor) {
    const info = extractStatusInfoFromUrl(directAnchor.getAttribute("href") || directAnchor.href);
    if (info.tweetId) {
      const article = innerElem.closest<HTMLElement>('article, [data-testid="tweet"]');
      return {
        tweetId: info.tweetId,
        author: info.author,
        url: directAnchor.href,
        tweetElement: article,
        isQuoted: Boolean(embeddedQuote),
      };
    }
  }

  // 3. Check sibling/overlay links within the media container (e.g. Full screen <a href="/.../status/ID/video/1">)
  let probe: HTMLElement | null = innerElem.parentElement;
  for (let depth = 0; probe && depth < 8; depth++, probe = probe.parentElement) {
    // Do not cross into quoted tweet frames or out of current article
    if (probe.matches('[data-slot="embedded-tweet-frame"]')) break;
    const directLink = probe.querySelector<HTMLAnchorElement>(':scope > a[href*="/status/"]');
    if (directLink) {
      const info = extractStatusInfoFromUrl(directLink.getAttribute("href") || directLink.href);
      if (info.tweetId) {
        return {
          tweetId: info.tweetId,
          author: info.author,
          url: directLink.href,
          tweetElement: innerElem.closest<HTMLElement>('article, [data-testid="tweet"]'),
          isQuoted: false,
        };
      }
    }
    // Also check video player's own PiP / Fullscreen link inside the same media block
    if (probe.querySelector("video")) {
      const videoLink = probe.querySelector<HTMLAnchorElement>('a[href*="/status/"][href*="/video/"]');
      if (videoLink) {
        const info = extractStatusInfoFromUrl(videoLink.getAttribute("href") || videoLink.href);
        if (info.tweetId) {
          return {
            tweetId: info.tweetId,
            author: info.author,
            url: videoLink.href,
            tweetElement: innerElem.closest<HTMLElement>('article, [data-testid="tweet"]'),
            isQuoted: false,
          };
        }
      }
    }
    if (probe.tagName === "ARTICLE") break;
  }

  // 4. Nearest data-href wrapper
  const dataHrefEl = innerElem.closest<HTMLElement>('[data-href*="/status/"]');
  if (dataHrefEl) {
    const raw = dataHrefEl.getAttribute("data-href");
    const info = extractStatusInfoFromUrl(raw);
    if (info.tweetId) {
      return {
        tweetId: info.tweetId,
        author: info.author,
        url: raw ? new URL(raw, location.origin).href : null,
        tweetElement: innerElem.closest<HTMLElement>('article, [data-testid="tweet"]'),
        isQuoted: Boolean(dataHrefEl.closest("article")?.parentElement?.closest("article")),
      };
    }
  }

  // 5. Inspect enclosing article while EXCLUDING nested quoted tweets!
  const article = innerElem.closest<HTMLElement>('article, [data-testid="tweet"]');
  if (article) {
    const links = article.querySelectorAll<HTMLAnchorElement>('a[href*="/status/"]');
    let fallbackLink: HTMLAnchorElement | null = null;
    for (const a of links) {
      // Skip links belonging to a nested quoted tweet inside this article
      const ownerQuote = a.closest('[data-slot="embedded-tweet-frame"]');
      if (ownerQuote && ownerQuote !== article && article.contains(ownerQuote)) {
        continue;
      }
      const ownerArticle = a.closest("article");
      if (ownerArticle && ownerArticle !== article) {
        continue;
      }
      const href = a.getAttribute("href") || a.href;
      // Ignore analytics/photo/video/quotes sub-links when searching for canonical timestamp link
      if (a.querySelector("time") || /\/status\/\d+$/.test(href.split("?")[0])) {
        const info = extractStatusInfoFromUrl(href);
        if (info.tweetId) {
          return {
            tweetId: info.tweetId,
            author: info.author,
            url: a.href,
            tweetElement: article,
            isQuoted: false,
          };
        }
      }
      if (!fallbackLink) fallbackLink = a;
    }

    if (fallbackLink) {
      const info = extractStatusInfoFromUrl(fallbackLink.getAttribute("href") || fallbackLink.href);
      if (info.tweetId) {
        return {
          tweetId: info.tweetId,
          author: info.author,
          url: fallbackLink.href,
          tweetElement: article,
          isQuoted: false,
        };
      }
    }
  }

  // 6. Fallback to current page URL (status detail page or lightbox)
  if (typeof location !== "undefined") {
    const locInfo = extractStatusInfoFromUrl(location.href);
    if (locInfo.tweetId) {
      return {
        tweetId: locInfo.tweetId,
        author: locInfo.author,
        url: location.href,
        tweetElement: article,
        isQuoted: false,
      };
    }
  }

  return {
    tweetId: null,
    author: null,
    url: null,
    tweetElement: article,
    isQuoted: false,
  };
}

export class MediaResolver {
  private readonly compat: CompatLayer;
  private readonly cache: TweetCache;
  private readonly interceptor: NetworkInterceptor;
  private readonly inflight = new Map<string, Promise<TweetRecord | null>>();

  constructor(compat: CompatLayer, cache: TweetCache, interceptor: NetworkInterceptor) {
    this.compat = compat;
    this.cache = cache;
    this.interceptor = interceptor;
  }

  getCachedTweet(tweetId: string): TweetRecord | undefined {
    return this.cache.get(tweetId);
  }

  /**
   * Resolves full TweetRecord with media items via multi-layer waterfall:
   * 1. Passive Network Cache (O(1), zero requests!)
   * 2. GraphQL TweetResultByRestId (using live-captured queryId if available)
   * 3. Public cdn.syndication.twimg.com/tweet-result fallback (zero-auth!)
   */
  async resolveTweet(
    tweetId: string,
    options: { enableSyndicationFallback: boolean }
  ): Promise<TweetRecord | null> {
    const cached = this.cache.get(tweetId);
    if (cached && cached.medias.length > 0) {
      return cached;
    }

    const existingPromise = this.inflight.get(tweetId);
    if (existingPromise) return existingPromise;

    const work = this.fetchTweetWithWaterfall(tweetId, options.enableSyndicationFallback).finally(
      () => {
        this.inflight.delete(tweetId);
      }
    );
    this.inflight.set(tweetId, work);
    return work;
  }

  private async fetchTweetWithWaterfall(
    tweetId: string,
    enableSyndicationFallback: boolean
  ): Promise<TweetRecord | null> {
    // Layer 2: GraphQL TweetResultByRestId
    try {
      const gqlRecord = await this.fetchViaGraphQL(tweetId);
      if (gqlRecord && gqlRecord.medias.length > 0) {
        return gqlRecord;
      }
    } catch {
      // continue to fallback
    }

    // Layer 3: Public Syndication API (no cookies / no queryId needed!)
    if (enableSyndicationFallback) {
      try {
        const synRecord = await this.fetchViaSyndication(tweetId);
        if (synRecord && synRecord.medias.length > 0) {
          return synRecord;
        }
      } catch {
        // ignore
      }
    }

    return this.cache.get(tweetId) ?? null;
  }

  private async fetchViaGraphQL(tweetId: string): Promise<TweetRecord | null> {
    const learned = this.interceptor.getEndpoint("TweetResultByRestId");
    const queryId = learned?.queryId || FALLBACK_QUERY_IDS.TweetResultByRestId;
    const host =
      typeof location !== "undefined" && /(?:x|twitter)\.com$/i.test(location.hostname)
        ? location.origin
        : "https://x.com";

    let url: URL;
    if (learned?.style === "relay") {
      url = new URL(`${learned.baseUrl || "https://api.x.com/graphql"}/${queryId}/TweetResultByRestId`);
      let variables: Record<string, unknown> = {};
      if (learned.variables) {
        try {
          const parsed = JSON.parse(learned.variables);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            variables = { ...parsed };
          }
        } catch {
          // fall through to minimal variables
        }
      }
      variables.restId = tweetId;
      url.searchParams.set("variables", JSON.stringify(variables));
    } else {
      url = new URL(`${host}/i/api/graphql/${queryId}/TweetResultByRestId`);
      url.searchParams.set(
        "variables",
        JSON.stringify({
          tweetId,
          withCommunity: false,
          includePromotedContent: false,
          withVoice: false,
        })
      );
      url.searchParams.set("features", learned?.features || JSON.stringify(DEFAULT_GRAPHQL_FEATURES));
      url.searchParams.set(
        "fieldToggles",
        learned?.fieldToggles || JSON.stringify(DEFAULT_FIELD_TOGGLES)
      );
    }

    const csrfToken = getCookie("ct0") || "";
    const guestToken = getCookie("gt") || "";
    const headers: Record<string, string> = {
      authorization: this.interceptor.getCapturedAuthorization() || PUBLIC_BEARER_TOKEN,
      "x-twitter-client-language": "en",
      "x-twitter-active-user": "yes",
      "content-type": "application/json",
    };
    if (csrfToken) headers["x-csrf-token"] = csrfToken;
    if (guestToken) {
      headers["x-guest-token"] = guestToken;
    } else {
      headers["x-twitter-auth-type"] = "OAuth2Session";
    }

    const json = await this.compat.fetchJson(url.toString(), headers, false);
    const records = extractTweetsFromGraphQL(json);
    if (records.length > 0) {
      this.cache.putMany(records);
    }
    return this.cache.get(tweetId) ?? null;
  }

  private async fetchViaSyndication(tweetId: string): Promise<TweetRecord | null> {
    const token = computeSyndicationToken(tweetId);
    const url = `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(
      tweetId
    )}&lang=en&token=${encodeURIComponent(token)}`;
    const json = await this.compat.fetchJson(url, undefined, true);
    const records = parseSyndicationTweet(json);
    if (records.length > 0) {
      this.cache.putMany(records);
    }
    return this.cache.get(tweetId) ?? null;
  }

  /**
   * Matches a specific video/GIF media entry inside a TweetRecord using poster URL or index.
   */
  matchMediaInRecord(
    record: TweetRecord,
    posterUrl?: string | null,
    videoIndex = 0
  ): MediaItem | null {
    const videos = record.medias.filter(
      (m) => m.type === "video" || m.type === "animated_gif"
    );
    if (videos.length === 0) return null;

    if (posterUrl) {
      const posterKey = extractMediaKeyFromUrl(posterUrl);
      if (posterKey) {
        const byMediaId = videos.find(
          (m) => m.mediaId === posterKey || extractMediaKeyFromUrl(m.previewUrl) === posterKey
        );
        if (byMediaId) return byMediaId;
      }
      const cleanPoster = posterUrl.split("?")[0];
      const byPrefix = videos.find(
        (m) => m.previewUrl && m.previewUrl.split("?")[0] === cleanPoster
      );
      if (byPrefix) return byPrefix;
    }

    return videos[videoIndex] ?? videos[0] ?? null;
  }
}

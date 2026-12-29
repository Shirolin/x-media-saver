import type { MediaItem, MediaKind, TweetRecord, VideoQualityPreference, VideoVariant } from "./types.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */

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

export function normalizePhotoUrl(url: string, size = "orig", forceJpg = false): string {
  try {
    const u = new URL(url);
    if (!u.pathname.includes("/media/")) return url;

    // Handle legacy extension-based paths like /media/XYZ.jpg:large or /media/XYZ.png
    const extMatch = u.pathname.match(/^(.*\/media\/[^/.:]+)\.(jpg|jpeg|png|webp|avif)(?::[a-z0-9_]+)?$/i);
    if (extMatch) {
      const basePath = extMatch[1];
      let fmt = extMatch[2].toLowerCase();
      if (fmt === "jpeg") fmt = "jpg";
      if (forceJpg && fmt === "webp") fmt = "jpg";
      u.pathname = basePath;
      u.searchParams.set("format", fmt);
      u.searchParams.set("name", size);
      return u.toString();
    }

    const fmt = u.searchParams.get("format");
    if (forceJpg && fmt === "webp") {
      u.searchParams.set("format", "jpg");
    } else if (!fmt) {
      u.searchParams.set("format", "jpg");
    }
    u.searchParams.set("name", size);
    return u.toString();
  } catch {
    return url;
  }
}

export function selectVideoVariant(
  variants: VideoVariant[] | undefined,
  quality: VideoQualityPreference = "highest"
): VideoVariant | null {
  if (!variants || variants.length === 0) return null;
  const mp4s = variants
    .filter((v) => v.url && (v.contentType.includes("mp4") || v.url.includes(".mp4")))
    .sort((a, b) => b.bitrate - a.bitrate);

  if (mp4s.length === 0) return variants[0] ?? null;
  if (quality === "highest" || mp4s.length === 1) return mp4s[0];

  // Balanced: pick the highest bitrate <= 2.5 Mbps (typically 720p), or the second-highest if all higher
  const balanced = mp4s.find((v) => v.bitrate > 0 && v.bitrate <= 2_500_000);
  return balanced ?? mp4s[Math.min(1, mp4s.length - 1)];
}

function extractUserNames(userResult: any): {
  screenName: string;
  displayName: string;
  authorId: string;
} {
  if (!userResult || typeof userResult !== "object") {
    return { screenName: "unknown", displayName: "unknown", authorId: "unknown" };
  }
  // X 2025/2026 GraphQL schema moved screen_name/name into user.core while older endpoints keep user.legacy
  const screenName =
    userResult?.core?.screen_name ||
    userResult?.legacy?.screen_name ||
    userResult?.screen_name ||
    "unknown";
  const displayName =
    userResult?.core?.name ||
    userResult?.legacy?.name ||
    userResult?.name ||
    screenName;
  // Keep the numeric account ID as a string so 64-bit IDs never lose precision.
  const rawId =
    userResult?.rest_id ||
    userResult?.core?.rest_id ||
    userResult?.legacy?.id_str ||
    userResult?.core?.id_str ||
    userResult?.id_str;
  const authorId = rawId ? String(rawId) : "unknown";
  return { screenName: String(screenName), displayName: String(displayName), authorId };
}

function parseMediaEntities(sourceMedias: any[]): MediaItem[] {
  const result: MediaItem[] = [];
  const typeCounters: Record<string, number> = {};

  for (let i = 0; i < sourceMedias.length; i++) {
    const raw = sourceMedias[i];
    if (!raw || typeof raw !== "object") continue;

    const rawType = String(raw.type || "photo");
    const kind: MediaKind =
      rawType === "video" || rawType === "animated_gif" ? rawType : "photo";
    const groupKey = kind === "animated_gif" ? "video" : kind;
    const typeIndex = typeCounters[groupKey] ?? 0;
    typeCounters[groupKey] = typeIndex + 1;

    const previewUrl = String(raw.media_url_https || raw.media_url || "");
    const mediaId = String(raw.id_str || raw.id || `m_${i}`);
    const mediaKey = raw.media_key ? String(raw.media_key) : undefined;
    const width = Number(raw.original_info?.width || raw.sizes?.large?.w || 0) || undefined;
    const height = Number(raw.original_info?.height || raw.sizes?.large?.h || 0) || undefined;

    let downloadUrl = "";
    let variants: VideoVariant[] | undefined;

    if (raw.video_info && Array.isArray(raw.video_info.variants)) {
      variants = raw.video_info.variants
        .filter((v: any) => v && typeof v.url === "string")
        .map((v: any) => ({
          url: String(v.url),
          bitrate: Number(v.bitrate ?? 0),
          contentType: String(v.content_type || ""),
        }));
      const best = selectVideoVariant(variants, "highest");
      downloadUrl = best?.url || "";
    } else if (previewUrl) {
      downloadUrl = normalizePhotoUrl(previewUrl, "orig");
    }

    if (!downloadUrl && !previewUrl) continue;

    const finalDownloadUrl = downloadUrl || previewUrl;
    const previewMediaKey = previewUrl ? extractMediaKeyFromUrl(previewUrl) : null;
    const downloadMediaKey =
      finalDownloadUrl === previewUrl
        ? previewMediaKey
        : finalDownloadUrl
          ? extractMediaKeyFromUrl(finalDownloadUrl)
          : null;

    result.push({
      mediaId,
      mediaKey,
      previewMediaKey,
      downloadMediaKey,
      type: kind,
      index: i + 1,
      typeIndex,
      previewUrl,
      downloadUrl: finalDownloadUrl,
      variants,
      width,
      height,
      expandedUrl: raw.expanded_url ? String(raw.expanded_url) : undefined,
    });
  }

  return result;
}

function extractUnifiedCardMedias(tweetResult: any): any[] {
  try {
    const bindings = tweetResult?.card?.legacy?.binding_values;
    if (!Array.isArray(bindings)) return [];
    const uc = bindings.find((b: any) => b?.key === "unified_card");
    const rawStr = uc?.value?.string_value;
    if (!rawStr) return [];
    const parsed = JSON.parse(rawStr);
    if (parsed?.media_entities && typeof parsed.media_entities === "object") {
      return Object.values(parsed.media_entities);
    }
  } catch {
    // ignore malformed card
  }
  return [];
}

function unwrapTweetNode(node: any): any | null {
  if (!node || typeof node !== "object") return null;
  // User entities also carry rest_id/id_str; never mistake an author for a tweet.
  if (node.__typename === "User" || (node.legacy && node.legacy.screen_name !== undefined)) {
    return null;
  }
  if (node.__typename === "TweetWithVisibilityResults" && node.tweet) {
    return unwrapTweetNode(node.tweet) ?? node.tweet;
  }
  if (node.tweet && typeof node.tweet === "object" && (node.tweet.legacy || node.tweet.rest_id || node.tweet.details)) {
    return unwrapTweetNode(node.tweet) ?? node.tweet;
  }
  const looksLikeTweet =
    node.__typename === "Tweet" ||
    node.__isTweetResult === "Tweet" ||
    Boolean(node.legacy) ||
    Boolean(node.details);
  if (looksLikeTweet && (node.rest_id || node.legacy?.id_str || node.details?.id_str)) {
    return node;
  }
  return null;
}

function hasUsableLegacyMedia(rawMedias: unknown): rawMedias is any[] {
  return (
    Array.isArray(rawMedias) &&
    rawMedias.some((m) => m && typeof m === "object" && (m.media_url_https || m.media_url || m.video_info))
  );
}

export function extractTweetRecord(rawNode: any): TweetRecord | null {
  const node = unwrapTweetNode(rawNode);
  if (!node) return null;

  const legacy = node.legacy;
  const details = node.details && typeof node.details === "object" ? node.details : undefined;
  const tweetId = String(node.rest_id || legacy?.id_str || details?.id_str || "");
  if (!tweetId || !/^\d+$/.test(tweetId)) return null;

  const userRes = node.core?.user_results?.result;
  const { screenName, displayName, authorId } = extractUserNames(userRes);

  // X 2026 x-web GraphQL puts media in top-level media_entities2; legacy.entities.media
  // may still exist as a stub containing only expanded_url.
  let rawMedias: any[] = [];
  if (Array.isArray(node.media_entities2) && node.media_entities2.length > 0) {
    rawMedias = node.media_entities2;
  } else if (Array.isArray(node.media_entities) && node.media_entities.length > 0) {
    rawMedias = node.media_entities;
  } else if (hasUsableLegacyMedia(legacy?.extended_entities?.media)) {
    rawMedias = legacy.extended_entities.media;
  } else if (hasUsableLegacyMedia(legacy?.entities?.media)) {
    rawMedias = legacy.entities.media;
  } else {
    rawMedias = extractUnifiedCardMedias(node);
  }

  const medias = parseMediaEntities(rawMedias);
  const quotedRaw = node.quoted_status_result?.result ?? node.quoted_tweet_results?.result ?? node.quoted_tweet_results;
  const quotedNode = unwrapTweetNode(quotedRaw);
  const quotedTweetId = quotedNode ? String(quotedNode.rest_id || quotedNode.legacy?.id_str || quotedNode.details?.id_str || "") : undefined;

  let createdAt: string | undefined;
  if (legacy?.created_at) {
    createdAt = String(legacy.created_at);
  } else if (details?.created_at_ms != null && Number.isFinite(Number(details.created_at_ms))) {
    createdAt = new Date(Number(details.created_at_ms)).toISOString();
  } else if (details?.created_at) {
    createdAt = String(details.created_at);
  }

  return {
    tweetId,
    author: screenName,
    authorName: displayName,
    authorId,
    createdAt,
    fullText: legacy?.full_text ? String(legacy.full_text) : details?.full_text ? String(details.full_text) : undefined,
    medias,
    quotedTweetId: quotedTweetId || undefined,
    cachedAt: Date.now(),
  };
}

const SKIP_WALK_KEYS: Record<string, 1> = Object.assign(Object.create(null), {
  clientEventInfo: 1,
  feedbackInfo: 1,
  responseObjects: 1,
  socialContext: 1,
  promotedMetadata: 1,
  scribeConfig: 1,
  user_results: 1,
  core: 1,
  entities: 1,
  extended_entities: 1,
  media_entities: 1,
  media_entities2: 1,
  video_info: 1,
  original_info: 1,
  sizes: 1,
  features: 1,
  ext_media_color: 1,
  card: 1,
  views: 1,
  edit_control: 1,
  note_tweet: 1,
  birdwatch_pivot: 1,
  unmention_data: 1,
  quick_promote_eligibility: 1,
  super_follows_reply_user_result: 1,
  community_results: 1,
  author_community_relationship: 1,
  professional: 1,
  affiliates_highlighted_label: 1,
  verification_info: 1,
  highlights_info: 1,
  tipjar_settings: 1,
});

/**
 * Recursively walks ANY X GraphQL JSON payload (HomeTimeline, UserMedia, TweetDetail,
 * TweetResultByRestId, SearchTimeline, Bookmarks, etc.) and extracts every tweet record,
 * including nested quoted tweets and retweets.
 */
export function extractTweetsFromGraphQL(payload: unknown): TweetRecord[] {
  const found = new Map<string, TweetRecord>();
  const visited = new WeakSet<object>();

  function walk(obj: any, depth: number): void {
    if (!obj || typeof obj !== "object" || depth > 28) return;
    if (visited.has(obj)) return;
    visited.add(obj);

    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        const item = obj[i];
        if (item && typeof item === "object") {
          walk(item, depth + 1);
        }
      }
      return;
    }

    // Skip User nodes and their legacy metadata blocks entirely.
    if (
      obj.__typename === "User" ||
      (obj.legacy !== undefined && obj.legacy !== null && obj.legacy.screen_name !== undefined)
    ) {
      return;
    }

    if (
      obj.rest_id !== undefined ||
      obj.tweet !== undefined ||
      obj.legacy !== undefined ||
      obj.details !== undefined
    ) {
      const record = extractTweetRecord(obj);
      if (record) {
        const existing = found.get(record.tweetId);
        // Prefer the richer record (with more media items or resolved author)
        if (
          !existing ||
          record.medias.length > existing.medias.length ||
          (existing.author === "unknown" && record.author !== "unknown") ||
          (existing.authorId === "unknown" && record.authorId !== "unknown")
        ) {
          found.set(record.tweetId, record);
        }
      }
    }

    for (const key in obj) {
      if (SKIP_WALK_KEYS[key] === 1) continue;
      const val = obj[key];
      if (val && typeof val === "object") {
        walk(val, depth + 1);
      }
    }
  }

  walk(payload, 0);
  return Array.from(found.values());
}

/**
 * Parses public cdn.syndication.twimg.com/tweet-result JSON response (no auth required!).
 */
export function parseSyndicationTweet(payload: any): TweetRecord[] {
  const records: TweetRecord[] = [];
  if (!payload || typeof payload !== "object") return records;

  function parseOne(t: any): TweetRecord | null {
    if (!t || typeof t !== "object") return null;
    const tweetId = String(t.id_str || t.id || "");
    if (!tweetId) return null;

    const author = String(t.user?.screen_name || "unknown");
    const authorName = String(t.user?.name || author);
    const authorId = String(
      t.user?.id_str || (typeof t.user?.id === "string" ? t.user.id : "") || "unknown"
    );
    const rawMedias = Array.isArray(t.mediaDetails)
      ? t.mediaDetails
      : Array.isArray(t.photos)
        ? t.photos.map((p: any, i: number) => ({
            id_str: String(p.id || i),
            type: "photo",
            media_url_https: p.url,
            original_info: { width: p.width, height: p.height },
          }))
        : [];

    const medias = parseMediaEntities(rawMedias);
    return {
      tweetId,
      author,
      authorName,
      authorId,
      createdAt: t.created_at ? String(t.created_at) : undefined,
      fullText: t.text ? String(t.text) : undefined,
      medias,
      quotedTweetId: t.quoted_tweet?.id_str ? String(t.quoted_tweet.id_str) : undefined,
      cachedAt: Date.now(),
    };
  }

  const main = parseOne(payload);
  if (main) records.push(main);
  if (payload.quoted_tweet) {
    const q = parseOne(payload.quoted_tweet);
    if (q) records.push(q);
  }
  return records;
}

/**
 * Bounded LRU cache for captured tweet records (prevents unbounded memory growth during long scroll).
 */
export class TweetCache {
  private readonly maxSize: number;
  private readonly map = new Map<string, TweetRecord>();

  constructor(maxSize = 2000) {
    this.maxSize = maxSize;
  }

  put(record: TweetRecord): void {
    const existing = this.map.get(record.tweetId);
    if (existing) {
      // Keep richer media list if new one has none
      const merged: TweetRecord = {
        ...existing,
        ...record,
        author: record.author !== "unknown" ? record.author : existing.author,
        authorId: record.authorId !== "unknown" ? record.authorId : existing.authorId,
        medias: record.medias.length >= existing.medias.length ? record.medias : existing.medias,
      };
      this.map.delete(record.tweetId);
      this.map.set(record.tweetId, merged);
      return;
    }

    if (this.map.size >= this.maxSize) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(record.tweetId, record);
  }

  putMany(records: TweetRecord[]): number {
    for (let i = 0; i < records.length; i++) {
      this.put(records[i]);
    }
    return records.length;
  }

  peek(tweetId: string): TweetRecord | undefined {
    return this.map.get(tweetId);
  }

  get(tweetId: string): TweetRecord | undefined {
    const hit = this.map.get(tweetId);
    if (!hit) return undefined;
    // Refresh LRU order
    this.map.delete(tweetId);
    this.map.set(tweetId, hit);
    return hit;
  }

  get size(): number {
    return this.map.size;
  }
}

/**
 * Computes the deterministic syndication token used by X's public embed endpoint.
 */
export function computeSyndicationToken(tweetId: string): string {
  const num = Number(tweetId);
  if (!Number.isFinite(num)) return "0";
  return ((num / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

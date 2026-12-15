import { CompatLayer } from "./compat.ts";
import { isMediaKindEnabled } from "./constants.ts";
import {
  extensionFromMimeOrUrl,
  extractMediaNameFromUrl,
  renderFilename,
} from "./filename.ts";
import {
  needsImageTranscode,
  sniffImageExtFromBlob,
  transcodeImageBlob,
} from "./image-transcode.ts";
import { HistoryManager } from "./history.ts";
import {
  buildPhotoFallbackChain,
  deriveGifMp4Url,
  extractMediaKeyFromUrl,
  MediaResolver,
} from "./media-resolver.ts";
import { selectVideoVariant } from "./parser.ts";
import type {
  MediaItem,
  MediaKind,
  ProgressEvent,
  TweetRecord,
  UserSettings,
} from "./types.ts";

export interface DownloadRequest {
  kind: MediaKind | "banner";
  tweetId: string;
  author: string;
  authorName?: string;
  authorId?: string;
  url: string;
  mediaId?: string;
  index?: number;
  typeIndex?: number;
  createdAt?: string;
  width?: number;
  height?: number;
  onProgress?: (p: ProgressEvent) => void;
}

export interface DownloadOutcome {
  filename: string;
  finalUrl: string;
  isSample: boolean;
  bytes: number;
}

export class ConcurrentQueue {
  private maxConcurrency: number;
  private activeCount = 0;
  private readonly pending: Array<() => void> = [];
  private listeners = new Set<(active: number, queued: number) => void>();

  constructor(maxConcurrency = 3) {
    this.maxConcurrency = Math.max(1, Math.min(6, maxConcurrency));
  }

  setMaxConcurrency(n: number): void {
    this.maxConcurrency = Math.max(1, Math.min(6, Math.round(n)));
    this.drain();
  }

  onChange(cb: (active: number, queued: number) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    for (const cb of this.listeners) {
      try {
        cb(this.activeCount, this.pending.length);
      } catch {
        // ignore
      }
    }
  }

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const run = () => {
        this.activeCount++;
        this.notify();
        task()
          .then(resolve, reject)
          .finally(() => {
            this.activeCount--;
            this.notify();
            this.drain();
          });
      };

      if (this.activeCount < this.maxConcurrency) {
        run();
      } else {
        this.pending.push(run);
        this.notify();
      }
    });
  }

  private drain(): void {
    while (this.activeCount < this.maxConcurrency && this.pending.length > 0) {
      const next = this.pending.shift();
      if (next) next();
    }
  }

  get active(): number {
    return this.activeCount;
  }

  get queued(): number {
    return this.pending.length;
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export class DownloadService {
  readonly queue: ConcurrentQueue;
  private readonly compat: CompatLayer;
  private readonly history: HistoryManager;
  private readonly resolver: MediaResolver;
  private getSettings: () => UserSettings;

  constructor(
    compat: CompatLayer,
    history: HistoryManager,
    resolver: MediaResolver,
    getSettings: () => UserSettings
  ) {
    this.compat = compat;
    this.history = history;
    this.resolver = resolver;
    this.getSettings = getSettings;
    this.queue = new ConcurrentQueue(getSettings().maxConcurrency);
  }

  private async fetchWithRetry(
    url: string,
    onProgress?: (p: ProgressEvent) => void,
    retries = 2
  ) {
    const engine = this.getSettings().downloadEngine;
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await this.compat.fetchBinary(url, engine, onProgress);
        if (!res.blob || res.blob.size === 0) {
          throw new Error(`Empty response body for ${url}`);
        }
        return res;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        // Do not retry 404/403/410
        if (/HTTP 4(03|04|10)\b/.test(msg) || attempt === retries) {
          throw err;
        }
        await sleep(350 * (attempt + 1));
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  async downloadPhoto(req: DownloadRequest): Promise<DownloadOutcome> {
    return this.queue.enqueue(async () => {
      const settings = this.getSettings();
      const candidates = buildPhotoFallbackChain(req.url, settings.imageFormat);
      const wantsTranscode = settings.imageFormat === "jpg" || settings.imageFormat === "webp";
      let lastError: unknown = null;

      for (const candidate of candidates) {
        try {
          if (
            settings.downloadEngine === "gm_download" &&
            this.compat.hasGmDownload &&
            !wantsTranscode
          ) {
            const mediaName = extractMediaNameFromUrl(candidate.url);
            const ext = extensionFromMimeOrUrl(null, candidate.url);
            const filename = renderFilename(settings.filenameTemplate, {
              site: "x",
              author: req.author,
              authorName: req.authorName,
              authorId: req.authorId,
              tweetId: req.tweetId,
              mediaId: req.mediaId || mediaName,
              mediaName,
              index: req.index ?? 1,
              type: req.kind,
              date: req.createdAt || new Date(),
              timezone: settings.dateTimezone,
              width: req.width,
              height: req.height,
              isSample: candidate.isSample,
              ext,
            });
            await this.compat.saveViaGmDownload(
              candidate.url,
              filename,
              settings.gmDownloadSaveAs,
              req.onProgress
            );
            const key = extractMediaKeyFromUrl(candidate.url) || mediaName;
            if (!candidate.isSample) {
              this.history.markImage(key, req.tweetId);
            }
            return {
              filename,
              finalUrl: candidate.url,
              isSample: candidate.isSample,
              bytes: 0,
            };
          }

          const result = await this.fetchWithRetry(candidate.url, req.onProgress, 1);
          const mediaName = extractMediaNameFromUrl(candidate.url);
          const sniffed = await sniffImageExtFromBlob(result.blob);
          let blob = result.blob;
          let ext =
            sniffed !== "bin" ? sniffed : extensionFromMimeOrUrl(result.contentType, candidate.url);

          if (
            (settings.imageFormat === "jpg" || settings.imageFormat === "webp") &&
            needsImageTranscode(ext, settings.imageFormat)
          ) {
            try {
              const converted = await transcodeImageBlob(blob, settings.imageFormat);
              blob = converted.blob;
              ext = converted.ext;
            } catch {
              // Keep the original bytes if the browser cannot encode the target format.
            }
          }

          const filename = renderFilename(settings.filenameTemplate, {
            site: "x",
            author: req.author,
            authorName: req.authorName,
            authorId: req.authorId,
            tweetId: req.tweetId,
            mediaId: req.mediaId || mediaName,
            mediaName,
            index: req.index ?? 1,
            type: req.kind,
            date: result.lastModified || req.createdAt || new Date(),
            timezone: settings.dateTimezone,
            width: req.width,
            height: req.height,
            isSample: candidate.isSample,
            ext,
          });

          this.compat.saveBlobToDisk(blob, filename, candidate.url);
          const key = extractMediaKeyFromUrl(candidate.url) || mediaName;
          if (!candidate.isSample) {
            this.history.markImage(key, req.tweetId);
          }

          return {
            filename,
            finalUrl: candidate.url,
            isSample: candidate.isSample,
            bytes: blob.size,
          };
        } catch (err) {
          lastError = err;
        }
      }

      throw lastError instanceof Error
        ? lastError
        : new Error("All photo fallback URLs failed");
    });
  }

  async resolveAndDownloadVideo(params: {
    tweetId: string;
    authorHint?: string | null;
    posterUrl?: string | null;
    directVideoUrl?: string | null;
    videoIndex?: number;
    onProgress?: (p: ProgressEvent) => void;
  }): Promise<DownloadOutcome> {
    const settings = this.getSettings();
    let mediaUrl: string | null = null;
    let author = params.authorHint || "unknown";
    let authorName: string | undefined;
    let authorId: string | undefined;
    let mediaKind: MediaKind = "video";
    let mediaId: string | undefined;
    let index = (params.videoIndex ?? 0) + 1;
    let createdAt: string | undefined;
    let resolvedTweetId = params.tweetId;

    // Fast path 1: Animated GIF poster URL directly yields MP4 URL with zero API call!
    const gifMp4 = deriveGifMp4Url(params.posterUrl);
    if (gifMp4) {
      mediaUrl = gifMp4;
      mediaKind = "animated_gif";
    }

    // Fast path 2: Resolve via passive cache -> GraphQL -> Syndication
    if (!mediaUrl && params.tweetId) {
      const record = await this.resolver.resolveTweet(params.tweetId, {
        enableSyndicationFallback: settings.enableSyndicationFallback,
      });
      if (record) {
        const matched = this.resolver.matchMediaInRecord(
          record,
          params.posterUrl,
          params.videoIndex ?? 0
        );
        if (matched) {
          const chosenVariant = selectVideoVariant(matched.variants, settings.videoQuality);
          mediaUrl = chosenVariant?.url || matched.downloadUrl;
          author = record.author !== "unknown" ? record.author : author;
          authorName = record.authorName;
          authorId = record.authorId;
          mediaKind = matched.type;
          mediaId = matched.mediaId;
          index = matched.index;
          createdAt = record.createdAt;
          resolvedTweetId = record.tweetId;
        }
      }
    }

    // Fallback 3: Direct non-blob <video src="https://...">
    if (!mediaUrl && params.directVideoUrl && /^https?:\/\//i.test(params.directVideoUrl)) {
      mediaUrl = params.directVideoUrl;
    }

    if (!mediaUrl) {
      throw new Error(
        "Unable to resolve video stream URL (tweet may be protected, deleted, or not yet loaded)."
      );
    }

    return this.downloadVideoDirect({
      kind: mediaKind,
      tweetId: resolvedTweetId,
      author,
      authorName,
      authorId,
      url: mediaUrl,
      mediaId,
      index,
      typeIndex: params.videoIndex ?? 0,
      createdAt,
      onProgress: params.onProgress,
    });
  }

  async downloadVideoDirect(req: DownloadRequest): Promise<DownloadOutcome> {
    return this.queue.enqueue(async () => {
      const settings = this.getSettings();
      const mediaName = extractMediaNameFromUrl(req.url);
      const historyKey =
        req.typeIndex && req.typeIndex > 0 ? `${req.tweetId}-${req.typeIndex}` : req.tweetId;

      if (settings.downloadEngine === "gm_download" && this.compat.hasGmDownload) {
        const ext = extensionFromMimeOrUrl("video/mp4", req.url);
        const filename = renderFilename(settings.filenameTemplate, {
          site: "x",
          author: req.author,
          authorName: req.authorName,
          authorId: req.authorId,
          tweetId: req.tweetId,
          mediaId: req.mediaId || mediaName,
          mediaName,
          index: req.index ?? 1,
          type: req.kind,
          date: req.createdAt || new Date(),
          timezone: settings.dateTimezone,
          ext,
        });
        await this.compat.saveViaGmDownload(
          req.url,
          filename,
          settings.gmDownloadSaveAs,
          req.onProgress
        );
        this.history.markVideo(historyKey, req.tweetId);
        return { filename, finalUrl: req.url, isSample: false, bytes: 0 };
      }

      const result = await this.fetchWithRetry(req.url, req.onProgress, 2);
      const ext = extensionFromMimeOrUrl(result.contentType || "video/mp4", req.url);
      const filename = renderFilename(settings.filenameTemplate, {
        site: "x",
        author: req.author,
        authorName: req.authorName,
        authorId: req.authorId,
        tweetId: req.tweetId,
        mediaId: req.mediaId || mediaName,
        mediaName,
        index: req.index ?? 1,
        type: req.kind,
        date: result.lastModified || req.createdAt || new Date(),
        timezone: settings.dateTimezone,
        ext,
      });

      this.compat.saveBlobToDisk(result.blob, filename, req.url);
      this.history.markVideo(historyKey, req.tweetId);

      return {
        filename,
        finalUrl: req.url,
        isSample: false,
        bytes: result.blob.size,
      };
    });
  }

  async resolveDirectUrl(params: {
    kind: MediaKind | "banner";
    tweetId: string | null;
    url: string;
    videoIndex?: number;
  }): Promise<string> {
    const settings = this.getSettings();
    if (params.kind === "photo" || params.kind === "banner") {
      const chain = buildPhotoFallbackChain(params.url, settings.imageFormat);
      return chain[0]?.url || params.url;
    }

    const gifMp4 = deriveGifMp4Url(params.url);
    if (gifMp4) return gifMp4;

    if (params.tweetId) {
      const record = await this.resolver.resolveTweet(params.tweetId, {
        enableSyndicationFallback: settings.enableSyndicationFallback,
      });
      if (record) {
        const matched = this.resolver.matchMediaInRecord(
          record,
          params.url,
          params.videoIndex ?? 0
        );
        if (matched) {
          const best = selectVideoVariant(matched.variants, settings.videoQuality);
          return best?.url || matched.downloadUrl;
        }
      }
    }
    return params.url;
  }

  async downloadAllFromTweet(
    tweetId: string,
    authorHint?: string | null,
    domFallbackPhotos?: string[],
    onItemDone?: (completed: number, total: number) => void,
    options?: { skipNetworkIfPhotosPresent?: boolean }
  ): Promise<{ succeeded: number; failed: number; total: number }> {
    const settings = this.getSettings();
    let record: TweetRecord | null = null;
    if (tweetId) {
      if (options?.skipNetworkIfPhotosPresent && domFallbackPhotos && domFallbackPhotos.length > 0) {
        record = this.resolver.getCachedTweet(tweetId) ?? null;
      } else {
        record = await this.resolver.resolveTweet(tweetId, {
          enableSyndicationFallback: settings.enableSyndicationFallback,
        });
      }
    }

    const items: Array<() => Promise<DownloadOutcome>> = [];

    if (record && record.medias.length > 0) {
      for (const item of record.medias) {
        if (!isMediaKindEnabled(settings, item.type)) continue;
        items.push(() => this.downloadMediaItem(record!, item));
      }
    } else if (domFallbackPhotos && domFallbackPhotos.length > 0) {
      domFallbackPhotos.forEach((photoUrl, idx) => {
        items.push(() =>
          this.downloadPhoto({
            kind: "photo",
            tweetId: tweetId || "0",
            author: authorHint || "unknown",
            url: photoUrl,
            index: idx + 1,
          })
        );
      });
    }

    if (items.length === 0) {
      throw new Error("No downloadable media found for this post.");
    }

    let completed = 0;
    let succeeded = 0;
    let failed = 0;

    await Promise.all(
      items.map((fn) =>
        fn()
          .then(() => {
            succeeded++;
          })
          .catch(() => {
            failed++;
          })
          .finally(() => {
            completed++;
            onItemDone?.(completed, items.length);
          })
      )
    );

    return { succeeded, failed, total: items.length };
  }

  private downloadMediaItem(record: TweetRecord, item: MediaItem): Promise<DownloadOutcome> {
    const settings = this.getSettings();
    if (item.type === "photo") {
      return this.downloadPhoto({
        kind: "photo",
        tweetId: record.tweetId,
        author: record.author,
        authorName: record.authorName,
        authorId: record.authorId,
        url: item.downloadUrl || item.previewUrl,
        mediaId: item.mediaId,
        index: item.index,
        createdAt: record.createdAt,
        width: item.width,
        height: item.height,
      });
    }

    const variant = selectVideoVariant(item.variants, settings.videoQuality);
    return this.downloadVideoDirect({
      kind: item.type,
      tweetId: record.tweetId,
      author: record.author,
      authorName: record.authorName,
      authorId: record.authorId,
      url: variant?.url || item.downloadUrl,
      mediaId: item.mediaId,
      index: item.index,
      typeIndex: item.typeIndex,
      createdAt: record.createdAt,
      width: item.width,
      height: item.height,
    });
  }
}

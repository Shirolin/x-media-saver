import { ALTTIRI_LS_KEYS, STORAGE_KEYS } from "./constants.ts";
import type { HistoryMode, HistoryPayload, HistoryStats } from "./types.ts";

export interface HistoryStorageAdapter {
  getValue<T>(key: string, fallback: T): Promise<T>;
  setValue<T>(key: string, value: T): Promise<void>;
}

interface StoredHistory {
  images: string[];
  videos: string[];
  tweets: string[];
}

export class HistoryManager {
  private images = new Set<string>();
  private videos = new Set<string>();
  private tweets = new Set<string>();
  private dirty = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private initialized = false;
  private readonly storage: HistoryStorageAdapter;

  constructor(storage: HistoryStorageAdapter) {
    this.storage = storage;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    const saved = await this.storage.getValue<StoredHistory>(STORAGE_KEYS.history, {
      images: [],
      videos: [],
      tweets: [],
    });

    if (Array.isArray(saved.images)) saved.images.forEach((x) => this.images.add(String(x)));
    if (Array.isArray(saved.videos)) saved.videos.forEach((x) => this.videos.add(String(x)));
    if (Array.isArray(saved.tweets)) saved.tweets.forEach((x) => this.tweets.add(String(x)));

    await this.migrateFromAlttiriIfPresent();

    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => void this.flushNow());
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          void this.flushNow();
        }
      });
    }
  }

  private async migrateFromAlttiriIfPresent(): Promise<void> {
    if (typeof localStorage === "undefined") return;
    const alreadyMigrated = await this.storage.getValue<boolean>(
      STORAGE_KEYS.migratedAlttiri,
      false
    );
    if (alreadyMigrated) return;

    let importedAny = false;
    try {
      const rawImages = localStorage.getItem(ALTTIRI_LS_KEYS.downloadedImageNames);
      if (rawImages) {
        const arr = JSON.parse(rawImages);
        if (Array.isArray(arr)) {
          for (const item of arr) {
            this.images.add(String(item));
            importedAny = true;
          }
        }
      }
      const rawTweetIds = localStorage.getItem(ALTTIRI_LS_KEYS.downloadedImageTweetIds);
      if (rawTweetIds) {
        const arr = JSON.parse(rawTweetIds);
        if (Array.isArray(arr)) {
          for (const item of arr) {
            this.tweets.add(String(item));
            importedAny = true;
          }
        }
      }
      const rawVideos = localStorage.getItem(ALTTIRI_LS_KEYS.downloadedVideoTweetIds);
      if (rawVideos) {
        const arr = JSON.parse(rawVideos);
        if (Array.isArray(arr)) {
          for (const item of arr) {
            this.videos.add(String(item));
            importedAny = true;
          }
        }
      }
    } catch {
      // ignore malformed legacy data
    }

    if (importedAny) {
      await this.flushNow();
    }
    await this.storage.setValue(STORAGE_KEYS.migratedAlttiri, true);
  }

  // O(1) lookup — never touches localStorage synchronously!
  hasImage(mediaKey: string, tweetId: string | undefined, mode: HistoryMode): boolean {
    if (mode === "tweet" && tweetId) {
      return this.tweets.has(tweetId) || this.images.has(mediaKey);
    }
    return this.images.has(mediaKey);
  }

  hasVideo(videoKey: string, tweetId: string | undefined, mode: HistoryMode): boolean {
    if (mode === "tweet" && tweetId) {
      return this.tweets.has(tweetId) || this.videos.has(videoKey) || this.videos.has(tweetId);
    }
    return this.videos.has(videoKey) || (tweetId ? this.videos.has(tweetId) : false);
  }

  markImage(mediaKey: string, tweetId?: string): void {
    let changed = false;
    if (mediaKey && !this.images.has(mediaKey)) {
      this.images.add(mediaKey);
      changed = true;
    }
    if (tweetId && !this.tweets.has(tweetId)) {
      this.tweets.add(tweetId);
      changed = true;
    }
    if (changed) this.scheduleFlush();
  }

  markVideo(videoKey: string, tweetId?: string): void {
    let changed = false;
    if (videoKey && !this.videos.has(videoKey)) {
      this.videos.add(videoKey);
      changed = true;
    }
    if (tweetId && !this.tweets.has(tweetId)) {
      this.tweets.add(tweetId);
      changed = true;
    }
    if (changed) this.scheduleFlush();
  }

  getStats(): HistoryStats {
    return {
      images: this.images.size,
      videos: this.videos.size,
      tweets: this.tweets.size,
      total: this.images.size + this.videos.size,
    };
  }

  exportPayload(): HistoryPayload {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      images: Array.from(this.images),
      videos: Array.from(this.videos),
      tweets: Array.from(this.tweets),
    };
  }

  /**
   * Parses BOTH X Media Saver JSON exports and AlttiRi Twitter Click'n'Save JSON exports.
   */
  parseImportObject(raw: unknown): StoredHistory {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Expected a JSON object");
    }
    const obj = raw as Record<string, unknown>;

    // Native XMS format
    if (Array.isArray(obj.images) || Array.isArray(obj.videos) || Array.isArray(obj.tweets)) {
      return {
        images: Array.isArray(obj.images) ? obj.images.map(String) : [],
        videos: Array.isArray(obj.videos) ? obj.videos.map(String) : [],
        tweets: Array.isArray(obj.tweets) ? obj.tweets.map(String) : [],
      };
    }

    // Legacy AlttiRi Twitter Click'n'Save format
    const hasAlttiriKeys = Object.keys(obj).some((k) =>
      k.startsWith("ujs-twitter-click-n-save")
    );
    if (hasAlttiriKeys) {
      const imgs = obj[ALTTIRI_LS_KEYS.downloadedImageNames];
      const imgTweets = obj[ALTTIRI_LS_KEYS.downloadedImageTweetIds];
      const vids = obj[ALTTIRI_LS_KEYS.downloadedVideoTweetIds];
      return {
        images: Array.isArray(imgs) ? imgs.map(String) : [],
        videos: Array.isArray(vids) ? vids.map(String) : [],
        tweets: Array.isArray(imgTweets) ? imgTweets.map(String) : [],
      };
    }

    throw new Error("Unrecognized history JSON schema");
  }

  async replaceFromJson(raw: unknown): Promise<HistoryStats> {
    const parsed = this.parseImportObject(raw);
    this.images = new Set(parsed.images);
    this.videos = new Set(parsed.videos);
    this.tweets = new Set(parsed.tweets);
    await this.flushNow();
    return this.getStats();
  }

  async mergeFromJson(raw: unknown): Promise<HistoryStats> {
    const parsed = this.parseImportObject(raw);
    parsed.images.forEach((x) => this.images.add(x));
    parsed.videos.forEach((x) => this.videos.add(x));
    parsed.tweets.forEach((x) => this.tweets.add(x));
    await this.flushNow();
    return this.getStats();
  }

  async clear(): Promise<void> {
    this.images.clear();
    this.videos.clear();
    this.tweets.clear();
    await this.flushNow();
  }

  private scheduleFlush(): void {
    this.dirty = true;
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushNow();
    }, 350);
  }

  async flushNow(): Promise<void> {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.dirty = false;
    await this.storage.setValue<StoredHistory>(STORAGE_KEYS.history, {
      images: Array.from(this.images),
      videos: Array.from(this.videos),
      tweets: Array.from(this.tweets),
    });
  }
}

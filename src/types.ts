export type MediaKind = "photo" | "video" | "animated_gif";
export type ThemePreference = "auto" | "light" | "dim" | "dark";
export type ResolvedTheme = "light" | "dim" | "dark";
export type LocaleCode = "auto" | "zh-CN" | "zh-TW" | "en" | "ja" | "ko";
export type ResolvedLocale = "zh-CN" | "zh-TW" | "en" | "ja" | "ko";
export type ButtonCorner = "top-right" | "top-left" | "bottom-right" | "bottom-left";
export type ButtonVisibility = "hover" | "always" | "auto";
export type ButtonSize = "compact" | "standard";
export type DownloadEngine = "auto" | "gm_xhr" | "fetch" | "gm_download";
export type ImageFormatPreference = "original" | "jpg" | "webp";
export type VideoQualityPreference = "highest" | "balanced";
export type HistoryMode = "media" | "tweet";
export type DateTimezone = "utc" | "local";
export type LightboxShortcut = "s" | "alt+shift+s" | "ctrl+shift+s" | "off";

export interface VideoVariant {
  url: string;
  bitrate: number;
  contentType: string;
}

export interface MediaItem {
  mediaId: string;
  mediaKey?: string;
  previewMediaKey?: string | null;
  downloadMediaKey?: string | null;
  type: MediaKind;
  index: number; // 1-based index within the tweet
  typeIndex: number; // 0-based index among same media type
  previewUrl: string;
  downloadUrl: string;
  variants?: VideoVariant[];
  width?: number;
  height?: number;
  expandedUrl?: string;
}

export interface TweetRecord {
  tweetId: string;
  author: string;
  authorName: string;
  authorId?: string;
  createdAt?: string;
  fullText?: string;
  medias: MediaItem[];
  quotedTweetId?: string;
  cachedAt: number;
}

export interface UserSettings {
  // Appearance & UI
  theme: ThemePreference;
  locale: LocaleCode;
  buttonCorner: ButtonCorner;
  buttonOffsetX: number;
  buttonOffsetY: number;
  buttonVisibility: ButtonVisibility;
  buttonSize: ButtonSize;
  enablePhotos: boolean;
  enableVideos: boolean;
  enableGifs: boolean;
  showSaveAllBar: boolean;
  showFloatingTrigger: boolean;
  showMediaTypeBadge: boolean;
  shiftClickCopiesUrl: boolean;
  rightClickCopiesUrl: boolean;
  lightboxShortcut: LightboxShortcut;

  // Naming
  filenameTemplate: string;
  dateTimezone: DateTimezone;
  imageFormat: ImageFormatPreference;

  // Download & Compatibility
  downloadEngine: DownloadEngine;
  gmDownloadSaveAs: boolean;
  maxConcurrency: number;
  videoQuality: VideoQualityPreference;
  enableSyndicationFallback: boolean;
  historyMode: HistoryMode;

  // Optional X enhancements (live-toggleable)
  directLinks: boolean;
  expandCarouselGrid: boolean;
  highlightVisitedLinks: boolean;
  cleanPageTitle: boolean;
}

export interface HistoryPayload {
  version: number;
  exportedAt: string;
  images: string[];
  videos: string[];
  tweets: string[];
}

export interface HistoryStats {
  images: number;
  videos: number;
  tweets: number;
  total: number;
}

export interface RuntimeDiagnostics {
  version: string;
  manager: string;
  storageBackend: "gm" | "idb" | "localStorage";
  hasGmXhr: boolean;
  hasGmDownload: boolean;
  hasClipboard: boolean;
  interceptorActive: boolean;
  interceptedResponses: number;
  cachedTweets: number;
  capturedQueryIds: string[];
  resolvedTheme: ResolvedTheme;
}

export interface ProgressEvent {
  loaded: number;
  total: number;
  percent: number; // 0-100
}

export interface FetchBinaryResult {
  blob: Blob;
  status: number;
  contentType: string;
  lastModified: string | null;
  finalUrl: string;
}

export type ButtonState =
  | "idle"
  | "queued"
  | "downloading"
  | "saved-now"
  | "saved-before"
  | "warning"
  | "error";

export interface ToastMessage {
  id: string;
  kind: "info" | "success" | "warning" | "error" | "progress";
  title: string;
  detail?: string;
  progress?: number;
  retry?: () => void;
  actionLabel?: string;
  durationMs?: number;
  inModal?: boolean;
}

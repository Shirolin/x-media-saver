import type { LightboxShortcut, MediaKind, UserSettings } from "./types.ts";

declare const __XMS_VERSION__: string | undefined;

export const APP_VERSION = typeof __XMS_VERSION__ !== "undefined" ? __XMS_VERSION__ : "1.0.0";

export const STORAGE_KEYS = {
  settings: "xms_settings_v1",
  history: "xms_history_v1",
  migratedAlttiri: "xms_migrated_alttiri_v1",
} as const;

export const ALTTIRI_LS_KEYS = {
  downloadedImageNames: "ujs-twitter-click-n-save-downloaded-image-names",
  downloadedImageTweetIds: "ujs-twitter-click-n-save-downloaded-image-tweet-ids",
  downloadedVideoTweetIds: "ujs-twitter-click-n-save-downloaded-video-tweet-ids",
} as const;

export const FILENAME_PRESETS = [
  {
    id: "xms-ordered",
    labelKey: "presetOrdered",
    template: "[x] {author}—{date}—{tweetId}—{index}_{mediaName}.{ext}",
  },
  {
    id: "author-display-at",
    labelKey: "presetDisplayAuthor",
    template: "twitter_{authorName}(@{author})_{date}-{time}-{tweetId}_{index}.{ext}",
  },
  {
    id: "author-numeric-id",
    labelKey: "presetAuthorId",
    template: "twitter_{authorName}_id{authorId}_{dateCompact}_{tweetId}_{index}.{ext}",
  },
  {
    id: "alttiri-classic",
    labelKey: "presetClassic",
    template: "[twitter]{sample} {author}—{date}—{tweetId}—{mediaName}.{ext}",
  },
  {
    id: "compact",
    labelKey: "presetCompact",
    template: "{author}_{tweetId}_{index}.{ext}",
  },
  {
    id: "date-first",
    labelKey: "presetDateFirst",
    template: "{dateCompact}_{author}_{tweetId}_{index}_{mediaName}.{ext}",
  },
] as const;

export const TEMPLATE_TOKEN_DEFS = [
  { token: "{site}", labelKey: "tokenSite" },
  { token: "{authorName}", labelKey: "tokenAuthorName" },
  { token: "{author}", labelKey: "tokenAuthor" },
  { token: "{authorId}", labelKey: "tokenAuthorId" },
  { token: "{tweetId}", labelKey: "tokenTweetId" },
  { token: "{date}", labelKey: "tokenDate" },
  { token: "{dateCompact}", labelKey: "tokenDateCompact" },
  { token: "{time}", labelKey: "tokenTime" },
  { token: "{index}", labelKey: "tokenIndex" },
  { token: "{mediaName}", labelKey: "tokenMediaName" },
  { token: "{mediaId}", labelKey: "tokenMediaId" },
  { token: "{type}", labelKey: "tokenType" },
  { token: "{sample}", labelKey: "tokenSample" },
  { token: "{ext}", labelKey: "tokenExt" },
] as const;

export const BUTTON_OFFSET_MIN = 0;
export const BUTTON_OFFSET_MAX = 96;

export function clampButtonOffset(n: unknown, fallback = 10): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(BUTTON_OFFSET_MIN, Math.min(BUTTON_OFFSET_MAX, Math.round(v)));
}

export function isMediaKindEnabled(
  settings: Pick<UserSettings, "enablePhotos" | "enableVideos" | "enableGifs">,
  kind: MediaKind | "banner" | "multi"
): boolean {
  if (kind === "photo" || kind === "banner") return settings.enablePhotos;
  if (kind === "video") return settings.enableVideos;
  if (kind === "animated_gif") return settings.enableGifs;
  return settings.enablePhotos || settings.enableVideos || settings.enableGifs;
}

export const LIGHTBOX_SHORTCUT_VALUES: readonly LightboxShortcut[] = [
  "s",
  "alt+shift+s",
  "ctrl+shift+s",
  "off",
] as const;

export function normalizeLightboxShortcut(
  value: unknown,
  fallback: LightboxShortcut = "s"
): LightboxShortcut {
  if (typeof value === "string" && (LIGHTBOX_SHORTCUT_VALUES as readonly string[]).includes(value)) {
    return value as LightboxShortcut;
  }
  return fallback;
}

export const DEFAULT_SETTINGS: UserSettings = {
  theme: "auto",
  locale: "auto",
  buttonCorner: "top-right",
  buttonOffsetX: 10,
  buttonOffsetY: 10,
  buttonVisibility: "always",
  buttonSize: "standard",
  enablePhotos: true,
  enableVideos: true,
  enableGifs: true,
  showSaveAllBar: true,
  showFloatingTrigger: true,
  showMediaTypeBadge: true,
  shiftClickCopiesUrl: true,
  rightClickCopiesUrl: false,
  lightboxShortcut: "s",

  filenameTemplate: FILENAME_PRESETS[0].template,
  dateTimezone: "utc",
  imageFormat: "original",

  downloadEngine: "auto",
  gmDownloadSaveAs: false,
  maxConcurrency: 3,
  videoQuality: "highest",
  enableSyndicationFallback: true,
  historyMode: "media",

  directLinks: true,
  expandCarouselGrid: false,
  highlightVisitedLinks: false,
  cleanPageTitle: false,
};

// Public web client bearer token used by X web app
export const PUBLIC_BEARER_TOKEN =
  "Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

// Known fallback GraphQL query IDs (automatically overridden when live traffic is intercepted)
export const FALLBACK_QUERY_IDS = {
  TweetResultByRestId: "zAz9764BcLZOJ0JU2wrd1A",
  TweetDetail: "_8aYOgEDz35BrBcBal1-_w",
} as const;

export const DEFAULT_GRAPHQL_FEATURES = {
  creator_subscriptions_tweet_preview_api_enabled: true,
  premium_content_api_read_enabled: false,
  communities_web_enable_tweet_community_results_fetch: true,
  c9s_tweet_anatomy_moderator_badge_enabled: true,
  responsive_web_grok_analyze_button_fetch_trends_enabled: false,
  responsive_web_grok_analyze_post_followups_enabled: false,
  responsive_web_jetfuel_frame: false,
  responsive_web_grok_share_attachment_enabled: true,
  articles_preview_enabled: true,
  responsive_web_edit_tweet_api_enabled: true,
  graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
  view_counts_everywhere_api_enabled: true,
  longform_notetweets_consumption_enabled: true,
  responsive_web_twitter_article_tweet_consumption_enabled: true,
  tweet_awards_web_tipping_enabled: false,
  responsive_web_grok_show_grok_translated_post: false,
  responsive_web_grok_analysis_button_from_backend: false,
  creator_subscriptions_quote_tweet_preview_enabled: false,
  freedom_of_speech_not_reach_fetch_enabled: true,
  standardized_nudges_misinfo: true,
  tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
  longform_notetweets_rich_text_read_enabled: true,
  longform_notetweets_inline_media_enabled: true,
  profile_label_improvements_pcf_label_in_post_enabled: true,
  rweb_tipjar_consumption_enabled: true,
  verified_phone_label_enabled: false,
  responsive_web_grok_image_annotation_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  responsive_web_graphql_timeline_navigation_enabled: true,
  responsive_web_enhance_cards_enabled: false,
};

export const DEFAULT_FIELD_TOGGLES = {
  withArticleRichContentState: true,
  withArticlePlainText: false,
  withGrokAnalyze: false,
  withDisallowedReplyControls: false,
};

// Crisp inline SVG icon paths (24x24 viewBox, stroke-based, zero external assets)
export const ICONS = {
  download:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19h14"/></svg>',
  downloadBar:
    '<svg fill="currentColor" viewBox="0 0 24 24" display="flex" role="img" width="1em" height="1em" aria-hidden="true"><path d="M13 11.17V4h-2v7.17L8.41 8.59 7 10l5 5 5-5-1.41-1.41z"/><path d="M5 18v2h14v-2z"/></svg>',
  check:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  historyCheck:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a9 9 0 1 0-9-9"/><path d="M3 12v4h4"/><path d="m9 12 2 2 4-4"/></svg>',
  warning:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>',
  error:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 9-6 6"/><path d="m9 9 6 6"/><circle cx="12" cy="12" r="9"/></svg>',
  layers:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 8 4.5-8 4.5-8-4.5Z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 16.5 8 4.5 8-4.5"/></svg>',
  settings:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
  copy:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  info:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/></svg>',
  image:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>',
  video:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="2.5"/><path d="m22 8-6 4 6 4V8Z"/></svg>',
} as const;

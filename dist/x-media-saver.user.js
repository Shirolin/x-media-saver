// ==UserScript==
// @name         X Media Saver
// @name:zh-CN   X (Twitter) 图片视频一键下载保存
// @name:zh-TW   X (Twitter) 圖片影片一鍵下載儲存
// @name:ja      X (Twitter) 画像・動画ダウンローダー
// @name:ko      X (Twitter) 이미지·동영상 다운로더
// @namespace    https://github.com/Shirolin/x-media-saver
// @version      1.2.0
// @description  Download Twitter / X images, videos, GIFs, and galleries in one click. Original or local JPG/WebP, highest-bitrate MP4, batch Save All.
// @description:zh-CN 一键下载 Twitter / X（推特）图片、视频、GIF 和组图。原图或本机转 JPG/WebP，最高码率 MP4，支持批量保存。
// @description:zh-TW 一鍵下載 Twitter / X（推特）圖片、影片、GIF 與組圖。原圖或本機轉 JPG/WebP，最高位元率 MP4，支援批次儲存。
// @description:ja    Twitter / X の画像・動画・GIF・ギャラリーをワンクリック保存。原寸または JPG/WebP、最高ビットレート MP4、一括保存。
// @description:ko    Twitter / X 이미지, 동영상, GIF, 갤러리를 원클릭 저장. 원본 또는 로컬 JPG/WebP, 최고 비트레이트 MP4, 일괄 저장.
// @author       Shirolin
// @license      MIT
// @homepageURL  https://github.com/Shirolin/x-media-saver
// @supportURL   https://github.com/Shirolin/x-media-saver/issues
// @icon         https://raw.githubusercontent.com/Shirolin/x-media-saver/main/docs/images/icon.png
// @match        https://x.com/*
// @match        https://twitter.com/*
// @match        https://mobile.x.com/*
// @match        https://mobile.twitter.com/*
// @compatible   chrome
// @compatible   firefox
// @compatible   edge
// @compatible   safari
// @compatible   opera
// @compatible   brave
// @connect      pbs.twimg.com
// @connect      video.twimg.com
// @connect      abs.twimg.com
// @connect      amp.twimg.com
// @connect      cdn.syndication.twimg.com
// @connect      x.com
// @connect      twitter.com
// @connect      *
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// @grant        GM_download
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM.xmlHttpRequest
// @grant        GM.download
// @grant        GM.registerMenuCommand
// @grant        GM.setClipboard
// @grant        GM_addElement
// @grant        GM.addElement
// @grant        unsafeWindow
// @run-at       document-start
// @noframes
// ==/UserScript==

// Bundled from src/*.ts. Not minified (Greasy Fork code rules).
// Source and issues: https://github.com/Shirolin/x-media-saver

(() => {
  // src/compat.ts
  var IDB_NAME = "x_media_saver_db";
  var IDB_STORE = "kv";
  function openIdb() {
    if (typeof indexedDB === "undefined")
      return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  var cachedIdbPromise = null;
  function getIdb() {
    if (!cachedIdbPromise)
      cachedIdbPromise = openIdb();
    return cachedIdbPromise;
  }

  class CompatLayer {
    managerName;
    hasGmStorage;
    hasGmXhr;
    hasGmDownload;
    hasGmClipboard;
    isFirefox;
    hasWrappedFetch;
    storageBackend = "localStorage";
    constructor() {
      this.managerName = this.detectManager();
      this.hasGmStorage = typeof GM !== "undefined" && typeof GM?.getValue === "function" && typeof GM?.setValue === "function" || typeof GM_getValue === "function" && typeof GM_setValue === "function";
      this.hasGmXhr = typeof GM !== "undefined" && typeof GM?.xmlHttpRequest === "function" || typeof GM_xmlhttpRequest === "function";
      this.hasGmDownload = typeof GM !== "undefined" && typeof GM?.download === "function" || typeof GM_download === "function";
      this.hasGmClipboard = typeof GM !== "undefined" && typeof GM?.setClipboard === "function" || typeof GM_setClipboard === "function";
      this.isFirefox = typeof navigator !== "undefined" && /firefox/i.test(navigator.userAgent || "");
      this.hasWrappedFetch = typeof wrappedJSObject === "object" && wrappedJSObject !== null && typeof wrappedJSObject.fetch === "function";
      if (this.hasGmStorage) {
        this.storageBackend = "gm";
      } else if (typeof indexedDB !== "undefined") {
        this.storageBackend = "idb";
      } else {
        this.storageBackend = "localStorage";
      }
    }
    detectManager() {
      try {
        const info = typeof GM !== "undefined" && GM?.info || (typeof GM_info !== "undefined" ? GM_info : null);
        if (info?.scriptHandler) {
          return info.version ? `${info.scriptHandler} ${info.version}` : String(info.scriptHandler);
        }
      } catch {}
      return "Standalone / Web";
    }
    getPageWindow() {
      try {
        if (typeof unsafeWindow !== "undefined" && unsafeWindow) {
          return unsafeWindow;
        }
      } catch {}
      return window;
    }
    async getValue(key, fallback) {
      if (this.hasGmStorage) {
        try {
          const raw = typeof GM !== "undefined" && typeof GM?.getValue === "function" ? await GM.getValue(key, undefined) : GM_getValue(key, undefined);
          if (raw === undefined || raw === null)
            return fallback;
          return typeof raw === "string" ? JSON.parse(raw) : raw;
        } catch {}
      }
      if (this.storageBackend === "idb") {
        try {
          const db = await getIdb();
          if (db) {
            const val = await new Promise((resolve) => {
              const tx = db.transaction(IDB_STORE, "readonly");
              const req = tx.objectStore(IDB_STORE).get(key);
              req.onsuccess = () => resolve(req.result);
              req.onerror = () => resolve(undefined);
            });
            if (val !== undefined)
              return val;
          }
        } catch {}
      }
      try {
        const raw = localStorage.getItem(key);
        if (raw !== null)
          return JSON.parse(raw);
      } catch {}
      return fallback;
    }
    async setValue(key, value) {
      if (this.hasGmStorage) {
        try {
          const serialized = JSON.stringify(value);
          if (typeof GM !== "undefined" && typeof GM?.setValue === "function") {
            await GM.setValue(key, serialized);
          } else {
            GM_setValue(key, serialized);
          }
          return;
        } catch {}
      }
      if (this.storageBackend === "idb") {
        try {
          const db = await getIdb();
          if (db) {
            await new Promise((resolve, reject) => {
              const tx = db.transaction(IDB_STORE, "readwrite");
              tx.objectStore(IDB_STORE).put(value, key);
              tx.oncomplete = () => resolve();
              tx.onerror = () => reject(tx.error);
            });
            return;
          }
        } catch {}
      }
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {}
    }
    async deleteValue(key) {
      if (this.hasGmStorage) {
        try {
          if (typeof GM !== "undefined" && typeof GM?.deleteValue === "function") {
            await GM.deleteValue(key);
          } else if (typeof GM_deleteValue === "function") {
            GM_deleteValue(key);
          }
        } catch {}
      }
      try {
        const db = await getIdb();
        if (db) {
          await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, "readwrite");
            tx.objectStore(IDB_STORE).delete(key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          });
        }
      } catch {}
      try {
        localStorage.removeItem(key);
      } catch {}
    }
    registerMenuCommand(label, callback) {
      try {
        if (typeof GM !== "undefined" && typeof GM?.registerMenuCommand === "function") {
          GM.registerMenuCommand(label, callback);
        } else if (typeof GM_registerMenuCommand === "function") {
          GM_registerMenuCommand(label, callback);
        }
      } catch {}
    }
    async copyText(text) {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch {}
      }
      if (this.hasGmClipboard) {
        try {
          if (typeof GM !== "undefined" && typeof GM?.setClipboard === "function") {
            await GM.setClipboard(text, "text");
          } else {
            GM_setClipboard(text, "text");
          }
          return true;
        } catch {}
      }
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.cssText = "position:fixed;top:-9999px;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }
    getSafeFetch() {
      if (this.hasWrappedFetch && typeof cloneInto === "function") {
        return (resource, init) => {
          const plainInit = { ...init || {} };
          if (plainInit.headers instanceof Headers) {
            plainInit.headers = Object.fromEntries(plainInit.headers.entries());
          }
          return wrappedJSObject.fetch(cloneInto(String(resource), document), cloneInto(plainInit, document));
        };
      }
      return globalThis.fetch.bind(globalThis);
    }
    parseResponseHeaders(rawHeaders) {
      const out = {};
      if (!rawHeaders)
        return out;
      for (const line of rawHeaders.split(/\r?\n/)) {
        const idx = line.indexOf(":");
        if (idx > 0) {
          const k = line.slice(0, idx).trim().toLowerCase();
          const v = line.slice(idx + 1).trim();
          out[k] = v;
        }
      }
      return out;
    }
    gmRequestBinary(url, headers, onProgress) {
      const xhrFn = typeof GM !== "undefined" && typeof GM?.xmlHttpRequest === "function" ? GM.xmlHttpRequest.bind(GM) : GM_xmlhttpRequest;
      return new Promise((resolve, reject) => {
        try {
          xhrFn({
            method: "GET",
            url,
            headers,
            responseType: "blob",
            timeout: 60000,
            onprogress: (ev) => {
              if (!onProgress)
                return;
              const loaded = ev.loaded ?? 0;
              const total = ev.lengthComputable && ev.total ? ev.total : 0;
              const percent = total > 0 ? Math.min(99, Math.round(loaded / total * 100)) : 0;
              onProgress({ loaded, total, percent });
            },
            onload: (res) => {
              const status = Number(res.status ?? 0);
              if (status < 200 || status >= 300) {
                reject(new Error(`HTTP ${status} for ${url}`));
                return;
              }
              const parsedHeaders = this.parseResponseHeaders(res.responseHeaders);
              const contentType = parsedHeaders["content-type"] || res.response?.type || "";
              const lastModified = parsedHeaders["last-modified"] || null;
              const blob = res.response instanceof Blob ? res.response : new Blob([res.response], { type: contentType || "application/octet-stream" });
              resolve({
                blob,
                status,
                contentType,
                lastModified,
                finalUrl: res.finalUrl || url
              });
            },
            onerror: () => reject(new Error(`GM XHR network error for ${url}`)),
            ontimeout: () => reject(new Error(`GM XHR timeout for ${url}`)),
            onabort: () => reject(new Error(`GM XHR aborted for ${url}`))
          });
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    }
    async nativeFetchBinary(url, headers, onProgress) {
      const fetchFn = this.getSafeFetch();
      const res = await fetchFn(url, headers ? { headers } : undefined);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      const contentType = res.headers.get("content-type") || "";
      const lastModified = res.headers.get("last-modified");
      const total = Number(res.headers.get("content-length") || "0") || 0;
      if (onProgress && res.body && typeof res.body.getReader === "function") {
        const reader = res.body.getReader();
        const chunks = [];
        let loaded = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done)
            break;
          if (value) {
            chunks.push(value);
            loaded += value.byteLength;
            const percent = total > 0 ? Math.min(99, Math.round(loaded / total * 100)) : 0;
            onProgress({ loaded, total, percent });
          }
        }
        const blob2 = new Blob(chunks, {
          type: contentType.split(";")[0] || "application/octet-stream"
        });
        return {
          blob: blob2,
          status: res.status,
          contentType,
          lastModified,
          finalUrl: res.url || url
        };
      }
      const blob = await res.blob();
      return {
        blob,
        status: res.status,
        contentType,
        lastModified,
        finalUrl: res.url || url
      };
    }
    async fetchBinary(url, engine, onProgress) {
      const preferGm = (engine === "auto" || engine === "gm_xhr") && this.hasGmXhr;
      if (preferGm) {
        try {
          return await this.gmRequestBinary(url, undefined, onProgress);
        } catch (err) {
          if (engine === "gm_xhr")
            throw err;
        }
      }
      return this.nativeFetchBinary(url, undefined, onProgress);
    }
    async fetchJson(url, headers, preferGm = false) {
      if (preferGm && this.hasGmXhr) {
        const xhrFn = typeof GM !== "undefined" && typeof GM?.xmlHttpRequest === "function" ? GM.xmlHttpRequest.bind(GM) : GM_xmlhttpRequest;
        return new Promise((resolve, reject) => {
          xhrFn({
            method: "GET",
            url,
            headers,
            timeout: 20000,
            onload: (res2) => {
              const status = Number(res2.status ?? 0);
              if (status < 200 || status >= 300) {
                reject(new Error(`HTTP ${status}`));
                return;
              }
              try {
                resolve(JSON.parse(res2.responseText));
              } catch (e) {
                reject(e);
              }
            },
            onerror: () => reject(new Error("GM XHR JSON network error")),
            ontimeout: () => reject(new Error("GM XHR JSON timeout"))
          });
        });
      }
      const fetchFn = this.getSafeFetch();
      const res = await fetchFn(url, {
        headers,
        credentials: url.startsWith(location.origin) ? "include" : "omit"
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    }
    saveBlobToDisk(blob, filename, sourceUrl) {
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = sourceUrl ? `${blobUrl}#${sourceUrl}` : blobUrl;
      a.download = filename;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
    }
    async saveViaGmDownload(url, filename, saveAs, onProgress) {
      if (!this.hasGmDownload) {
        throw new Error("GM_download unavailable");
      }
      const dlFn = typeof GM !== "undefined" && typeof GM?.download === "function" ? GM.download.bind(GM) : GM_download;
      return new Promise((resolve, reject) => {
        try {
          const ret = dlFn({
            url,
            name: filename,
            saveAs,
            onprogress: (ev) => {
              if (!onProgress)
                return;
              const loaded = ev.loaded ?? 0;
              const total = ev.lengthComputable && ev.total ? ev.total : 0;
              const percent = total > 0 ? Math.min(99, Math.round(loaded / total * 100)) : 0;
              onProgress({ loaded, total, percent });
            },
            onload: () => resolve(),
            onerror: (err) => reject(new Error(err?.error || err?.details || "GM_download failed")),
            ontimeout: () => reject(new Error("GM_download timeout"))
          });
          if (ret && typeof ret.then === "function") {
            ret.then(() => resolve(), reject);
          }
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    }
  }
  function getCookie(name) {
    if (typeof document === "undefined" || !document.cookie)
      return null;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
    return m ? decodeURIComponent(m[1]) : null;
  }

  // src/constants.ts
  var APP_VERSION = "1.2.0";
  var STORAGE_KEYS = {
    settings: "xms_settings_v1",
    history: "xms_history_v1",
    migratedAlttiri: "xms_migrated_alttiri_v1"
  };
  var ALTTIRI_LS_KEYS = {
    downloadedImageNames: "ujs-twitter-click-n-save-downloaded-image-names",
    downloadedImageTweetIds: "ujs-twitter-click-n-save-downloaded-image-tweet-ids",
    downloadedVideoTweetIds: "ujs-twitter-click-n-save-downloaded-video-tweet-ids"
  };
  var FILENAME_PRESETS = [
    {
      id: "xms-ordered",
      labelKey: "presetOrdered",
      template: "[x] {author}—{date}—{tweetId}—{index}_{mediaName}.{ext}"
    },
    {
      id: "author-display-at",
      labelKey: "presetDisplayAuthor",
      template: "twitter_{authorName}(@{author})_{date}-{time}-{tweetId}_{index}.{ext}"
    },
    {
      id: "author-numeric-id",
      labelKey: "presetAuthorId",
      template: "twitter_{authorName}_id{authorId}_{dateCompact}_{tweetId}_{index}.{ext}"
    },
    {
      id: "alttiri-classic",
      labelKey: "presetClassic",
      template: "[twitter]{sample} {author}—{date}—{tweetId}—{mediaName}.{ext}"
    },
    {
      id: "compact",
      labelKey: "presetCompact",
      template: "{author}_{tweetId}_{index}.{ext}"
    },
    {
      id: "date-first",
      labelKey: "presetDateFirst",
      template: "{dateCompact}_{author}_{tweetId}_{index}_{mediaName}.{ext}"
    }
  ];
  var TEMPLATE_TOKEN_DEFS = [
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
    { token: "{ext}", labelKey: "tokenExt" }
  ];
  var BUTTON_OFFSET_MIN = 0;
  var BUTTON_OFFSET_MAX = 96;
  function clampButtonOffset(n, fallback = 10) {
    const v = Number(n);
    if (!Number.isFinite(v))
      return fallback;
    return Math.max(BUTTON_OFFSET_MIN, Math.min(BUTTON_OFFSET_MAX, Math.round(v)));
  }
  function isMediaKindEnabled(settings, kind) {
    if (kind === "photo" || kind === "banner")
      return settings.enablePhotos;
    if (kind === "video")
      return settings.enableVideos;
    if (kind === "animated_gif")
      return settings.enableGifs;
    return settings.enablePhotos || settings.enableVideos || settings.enableGifs;
  }
  var LIGHTBOX_SHORTCUT_VALUES = [
    "s",
    "alt+shift+s",
    "ctrl+shift+s",
    "off"
  ];
  function normalizeLightboxShortcut(value, fallback = "s") {
    if (typeof value === "string" && LIGHTBOX_SHORTCUT_VALUES.includes(value)) {
      return value;
    }
    return fallback;
  }
  var DEFAULT_SETTINGS = {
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
    cleanPageTitle: false
  };
  var PUBLIC_BEARER_TOKEN = "Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";
  var FALLBACK_QUERY_IDS = {
    TweetResultByRestId: "zAz9764BcLZOJ0JU2wrd1A",
    TweetDetail: "_8aYOgEDz35BrBcBal1-_w"
  };
  var DEFAULT_GRAPHQL_FEATURES = {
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
    responsive_web_enhance_cards_enabled: false
  };
  var DEFAULT_FIELD_TOGGLES = {
    withArticleRichContentState: true,
    withArticlePlainText: false,
    withGrokAnalyze: false,
    withDisallowedReplyControls: false
  };
  var ICONS = {
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19h14"/></svg>',
    downloadBar: '<svg fill="currentColor" viewBox="0 0 24 24" display="flex" role="img" width="1em" height="1em" aria-hidden="true"><path d="M13 11.17V4h-2v7.17L8.41 8.59 7 10l5 5 5-5-1.41-1.41z"/><path d="M5 18v2h14v-2z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    historyCheck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a9 9 0 1 0-9-9"/><path d="M3 12v4h4"/><path d="m9 12 2 2 4-4"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 9-6 6"/><path d="m9 9 6 6"/><circle cx="12" cy="12" r="9"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 8 4.5-8 4.5-8-4.5Z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 16.5 8 4.5 8-4.5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="2.5"/><path d="m22 8-6 4 6 4V8Z"/></svg>'
  };

  // src/i18n.ts
  var zhCN = {
    appName: "X Media Saver",
    menuOpenSettings: "打开设置",
    settingsTitle: "设置",
    settingsSubtitle: "修改即时生效",
    close: "关闭",
    resetDefaults: "恢复默认",
    resetConfirm: "再点一次，恢复全部设置",
    resetDone: "已恢复默认设置",
    undo: "撤销",
    tabGeneral: "外观",
    tabFilename: "文件名",
    tabDownload: "保存",
    tabHistory: "记录",
    appearanceMore: "更多外观",
    advancedHeading: "高级选项",
    shortcutsHeading: "快捷键",
    shortcutSettings: "打开设置",
    shortcutLightbox: "灯箱里保存当前这张",
    shortcutShiftClick: "复制直链",
    shortcutClick: "点击",
    shortcutShiftKeyOrClick: "点击 / Enter",
    lightboxShortcut: "灯箱快捷保存键",
    shortcutOptionS: "S（单键，仅灯箱）",
    shortcutOptionAltShiftS: "Alt+Shift+S",
    shortcutOptionCtrlShiftS: "Ctrl+Shift+S",
    shortcutOptionOff: "关闭",
    shortcutOffBadge: "已关闭",
    fabActiveDownloads: "打开设置（{count} 个下载任务进行中）",
    dismissNotification: "关闭通知",
    shortcutFabHidden: "悬浮设置按钮已关闭。按 Alt+S 可再打开。",
    showFabAgain: "重新显示设置按钮",
    importReplaceConfirm: "再点一次确认覆盖",
    diagFallbackReady: "兜底已就绪",
    enhancementsHint: "改的是页面外观，不是下载。",
    btnSaveAllCount: "保存这 {count} 项",
    tokenSite: "站点",
    tokenAuthorName: "显示名",
    tokenAuthor: "@用户名",
    tokenAuthorId: "数字账号 ID",
    tokenDate: "日期",
    tokenDateCompact: "紧凑日期",
    tokenTime: "时间",
    tokenTweetId: "帖子 ID",
    tokenIndex: "序号",
    tokenMediaName: "媒体名",
    tokenMediaId: "媒体 ID",
    tokenType: "类型",
    tokenSample: "样张",
    tokenExt: "扩展名",
    theme: "界面主题",
    themeAuto: "跟随 X 主题",
    themeLight: "浅色",
    themeDim: "暗蓝 (Dim)",
    themeDark: "纯黑 (Dark)",
    language: "界面语言",
    langAuto: "自动检测",
    buttonCorner: "下载按钮位置",
    buttonCornerHint: "点预览图的角落，或加大边距，避免和其他脚本重叠。",
    cornerTopRight: "右上角",
    cornerTopLeft: "左上角",
    cornerBottomRight: "右下角",
    cornerBottomLeft: "左下角",
    buttonOffsetX: "水平边距",
    buttonOffsetY: "垂直边距",
    buttonVisibility: "按钮什么时候出现",
    visAuto: "按设备自动（电脑悬停，手机一直显示）",
    visHover: "悬停才出现",
    visAlways: "一直半透明，悬停更实",
    buttonSize: "按钮尺寸",
    sizeStandard: "标准 (34px)",
    sizeCompact: "紧凑 (28px)",
    mediaTypesHeading: "要下载的媒体",
    mediaTypesHint: "关掉的类型不会出现下载按钮。",
    enablePhotos: "图片",
    enableVideos: "视频",
    enableGifs: "GIF",
    showSaveAllBar: "多图推文显示「保存全部」",
    showFloatingTrigger: "右下角显示设置按钮",
    showMediaTypeBadge: "按钮上显示 GIF / MP4 / 数量",
    shiftClickCopiesUrl: "Shift+点击复制直链",
    rightClickCopiesUrl: "右键下载按钮复制直链（会盖住浏览器菜单）",
    presets: "推荐预设",
    presetOrdered: "有序增强（推荐）",
    presetDisplayAuthor: "显示名(@用户名)+时间+帖子ID",
    presetAuthorId: "数字账号 ID 示例",
    presetClassic: "Click'n'Save 经典",
    presetCompact: "极简紧凑",
    presetDateFirst: "日期优先",
    templateLabel: "自定义文件名模板",
    templateHint: "点变量插入到光标处，不会整段替换。",
    previewLabel: "实时文件名预览",
    dateTimezone: "日期时区",
    tzUtc: "UTC 标准时间（跨时区一致）",
    tzLocal: "本地时间",
    imageFormat: "图片保存格式",
    imageFormatHint: "JPG / WebP 会在本机转码。",
    fmtOriginal: "保持原始格式（不转码）",
    fmtJpg: "统一转为 JPG",
    fmtWebp: "统一转为 WebP",
    downloadEngine: "下载通道",
    engineAuto: "自动（推荐）",
    engineGmXhr: "仅 GM_xmlhttpRequest（绕过 Firefox 严格拦截）",
    engineFetch: "原生 Fetch 流式下载",
    engineGmDownload: "GM_download（调用浏览器原生下载器）",
    gmDownloadSaveAs: "使用 GM_download 时弹出「另存为」路径框",
    maxConcurrency: "最大并发下载数",
    videoQuality: "视频画质偏好",
    vidHighest: "最高码率 MP4",
    vidBalanced: "均衡码率 (≤720p 优先)",
    enableSyndicationFallback: "GraphQL 失败时用公开备用接口",
    historyMode: "已下载去重粒度",
    histByMedia: "按单个媒体（推荐）",
    histByTweet: "按整条推文",
    enhancementsHeading: "页面增强（可选）",
    directLinks: "还原推文中的 t.co 短链为直链",
    expandCarouselGrid: "将多图横向轮播展开为 2 列网格",
    highlightVisitedLinks: "高亮已访问的外部链接",
    cleanPageTitle: "优化推文详情页浏览器标题",
    statImages: "已保存图片",
    statVideos: "已保存视频/GIF",
    statCachedTweets: "本页缓存（调试）",
    statStorage: "当前存储引擎",
    historyActions: "历史记录管理",
    exportHistory: "导出 JSON",
    importHistory: "覆盖导入",
    mergeHistory: "合并导入",
    clearHistory: "清空历史",
    clearHistoryConfirm: "再次点击确认清空",
    historyCompatibleHint: "支持导入本脚本与原版 Twitter Click'n'Save 导出的 JSON 记录。",
    diagnosticsHeading: "排查信息（可忽略）",
    diagManager: "脚本管理器",
    diagInterceptor: "被动网络捕获",
    diagQueryIds: "已自动学习接口",
    diagCapabilities: "可用能力",
    diagActive: "运行中",
    diagInactive: "未启用",
    diagVersion: "脚本版本",
    btnDownloadImage: "保存原图",
    btnDownloadVideo: "保存视频",
    btnDownloadGif: "保存 GIF",
    btnDownloadAll: "保存该推文全部媒体",
    btnDownloadedBefore: "曾经保存过，点击重新下载",
    btnDownloadedNow: "刚刚已保存",
    btnQueued: "排队下载中",
    btnDownloading: "正在下载",
    btnDownloadWarning: "已降级保存",
    btnDownloadError: "下载失败，点击重试",
    toastCopied: "已复制",
    toastCopyFailed: "复制直链失败",
    toastSaved: "已保存",
    toastBatchStart: "开始批量保存",
    toastBatchDone: "批量保存完成",
    toastSampleFallback: "原图不可用，已自动降级为可用最高清晰度",
    toastDownloadFailed: "下载失败",
    toastHistoryExported: "已导出下载历史",
    toastHistoryImported: "已导入下载历史",
    toastHistoryMerged: "已合并下载历史",
    toastHistoryCleared: "已清空下载历史",
    toastInvalidFile: "文件格式无效，请选择正确的 JSON 备份文件",
    retry: "重试"
  };
  var en = {
    appName: "X Media Saver",
    menuOpenSettings: "Open settings",
    settingsTitle: "Settings",
    settingsSubtitle: "Changes apply immediately",
    close: "Close",
    resetDefaults: "Reset defaults",
    resetConfirm: "Click again to reset all settings",
    resetDone: "Settings restored to defaults",
    undo: "Undo",
    tabGeneral: "Look",
    tabFilename: "Filename",
    tabDownload: "Save",
    tabHistory: "History",
    appearanceMore: "More appearance",
    advancedHeading: "Advanced",
    shortcutsHeading: "Shortcuts",
    shortcutSettings: "Open settings",
    shortcutLightbox: "Save the current lightbox item",
    shortcutShiftClick: "Copy direct URL",
    shortcutClick: "Click",
    shortcutShiftKeyOrClick: "Click / Enter",
    lightboxShortcut: "Lightbox save shortcut",
    shortcutOptionS: "S (single key, lightbox only)",
    shortcutOptionAltShiftS: "Alt+Shift+S",
    shortcutOptionCtrlShiftS: "Ctrl+Shift+S",
    shortcutOptionOff: "Off",
    shortcutOffBadge: "Off",
    fabActiveDownloads: "Open settings ({count} active downloads)",
    dismissNotification: "Dismiss notification",
    shortcutFabHidden: "Floating settings button is off. Press Alt+S to open settings.",
    showFabAgain: "Show the settings button again",
    importReplaceConfirm: "Click again to replace",
    diagFallbackReady: "Fallback ready",
    enhancementsHint: "These change the page, not the download.",
    btnSaveAllCount: "Save these {count}",
    tokenSite: "Site",
    tokenAuthorName: "Display name",
    tokenAuthor: "@username",
    tokenAuthorId: "Numeric account ID",
    tokenDate: "Date",
    tokenDateCompact: "Compact date",
    tokenTime: "Time",
    tokenTweetId: "Post ID",
    tokenIndex: "Index",
    tokenMediaName: "Media name",
    tokenMediaId: "Media ID",
    tokenType: "Type",
    tokenSample: "Sample",
    tokenExt: "Extension",
    theme: "Panel theme",
    themeAuto: "Match X theme",
    themeLight: "Light",
    themeDim: "Dim",
    themeDark: "Lights Out (Dark)",
    language: "Language",
    langAuto: "Auto-detect",
    buttonCorner: "Download button position",
    buttonCornerHint: "Click a corner on the preview, or raise the inset so it does not overlap other scripts.",
    cornerTopRight: "Top-right",
    cornerTopLeft: "Top-left",
    cornerBottomRight: "Bottom-right",
    cornerBottomLeft: "Bottom-left",
    buttonOffsetX: "Horizontal inset",
    buttonOffsetY: "Vertical inset",
    buttonVisibility: "When the button shows",
    visAuto: "Auto by device (hover on desktop, always on touch)",
    visHover: "Show on hover only",
    visAlways: "Always faint, solid on hover",
    buttonSize: "Button size",
    sizeStandard: "Standard (34px)",
    sizeCompact: "Compact (28px)",
    mediaTypesHeading: "What to save",
    mediaTypesHint: "Turn a type off to hide its download button.",
    enablePhotos: "Photos",
    enableVideos: "Videos",
    enableGifs: "GIFs",
    showSaveAllBar: 'Show "Save All" on multi-image posts',
    showFloatingTrigger: "Show settings button (bottom-right)",
    showMediaTypeBadge: "Show GIF / MP4 / count on the button",
    shiftClickCopiesUrl: "Shift+Click copies the direct URL",
    rightClickCopiesUrl: "Right-click the download button copies the URL (replaces the browser menu)",
    presets: "Presets",
    presetOrdered: "Ordered (Recommended)",
    presetDisplayAuthor: "Display name (@username) + time + post ID",
    presetAuthorId: "Numeric account ID example",
    presetClassic: "Click'n'Save Classic",
    presetCompact: "Compact",
    presetDateFirst: "Date First",
    templateLabel: "Filename template",
    templateHint: "Click a variable to insert at the cursor. It does not replace the whole name.",
    previewLabel: "Live preview",
    dateTimezone: "Date timezone",
    tzUtc: "UTC (consistent across timezones)",
    tzLocal: "Local time",
    imageFormat: "Saved image format",
    imageFormatHint: "JPG / WebP are re-encoded on this device.",
    fmtOriginal: "Keep original (no transcode)",
    fmtJpg: "Convert all photos to JPG",
    fmtWebp: "Convert all photos to WebP",
    downloadEngine: "Download transport",
    engineAuto: "Auto (recommended)",
    engineGmXhr: "GM_xmlhttpRequest only (bypasses Firefox Strict ETP)",
    engineFetch: "Native Fetch streaming",
    engineGmDownload: "GM_download (native download manager)",
    gmDownloadSaveAs: 'Prompt "Save As" when using GM_download',
    maxConcurrency: "Max concurrent downloads",
    videoQuality: "Video quality",
    vidHighest: "Highest bitrate MP4",
    vidBalanced: "Balanced (≤720p preferred)",
    enableSyndicationFallback: "Use the public fallback if GraphQL fails",
    historyMode: "Already-saved matching",
    histByMedia: "Per media item (recommended)",
    histByTweet: "Per tweet",
    enhancementsHeading: "Page extras (optional)",
    directLinks: "Expand t.co short links into direct URLs",
    expandCarouselGrid: "Expand multimedia carousel into a 2-column grid",
    highlightVisitedLinks: "Highlight visited external links",
    cleanPageTitle: "Clean tweet page browser title",
    statImages: "Saved images",
    statVideos: "Saved videos/GIFs",
    statCachedTweets: "Page cache (debug)",
    statStorage: "Storage backend",
    historyActions: "History backup",
    exportHistory: "Export JSON",
    importHistory: "Replace import",
    mergeHistory: "Merge import",
    clearHistory: "Clear history",
    clearHistoryConfirm: "Click again to confirm",
    historyCompatibleHint: "Accepts JSON from this script and from Twitter Click'n'Save.",
    diagnosticsHeading: "Troubleshooting (optional)",
    diagManager: "Userscript manager",
    diagInterceptor: "Passive network capture",
    diagQueryIds: "Learned endpoints",
    diagCapabilities: "Available grants",
    diagActive: "Active",
    diagInactive: "Inactive",
    diagVersion: "Script version",
    btnDownloadImage: "Save original image",
    btnDownloadVideo: "Save video",
    btnDownloadGif: "Save GIF",
    btnDownloadAll: "Save all media in this post",
    btnDownloadedBefore: "Saved before (click to download again)",
    btnDownloadedNow: "Saved just now",
    btnQueued: "Queued for download",
    btnDownloading: "Downloading",
    btnDownloadWarning: "Saved with fallback resolution",
    btnDownloadError: "Download failed, click to retry",
    toastCopied: "Copied",
    toastCopyFailed: "Failed to copy URL",
    toastSaved: "Saved",
    toastBatchStart: "Starting batch save",
    toastBatchDone: "Batch save complete",
    toastSampleFallback: "Original unavailable; saved best available resolution",
    toastDownloadFailed: "Download failed",
    toastHistoryExported: "History exported",
    toastHistoryImported: "History imported",
    toastHistoryMerged: "History merged",
    toastHistoryCleared: "History cleared",
    toastInvalidFile: "Invalid JSON backup file",
    retry: "Retry"
  };
  var ja = {
    appName: "X Media Saver",
    menuOpenSettings: "設定を開く",
    settingsTitle: "設定",
    settingsSubtitle: "変更はすぐに反映されます",
    close: "閉じる",
    resetDefaults: "初期値に戻す",
    resetConfirm: "もう一度クリックで全設定を初期化",
    resetDone: "設定を初期値に戻しました",
    undo: "元に戻す",
    tabGeneral: "外観",
    tabFilename: "ファイル名",
    tabDownload: "保存",
    tabHistory: "履歴",
    appearanceMore: "その他の外観",
    advancedHeading: "詳細設定",
    shortcutsHeading: "ショートカット",
    shortcutSettings: "設定を開く",
    shortcutLightbox: "ライトボックスの表示中の1枚を保存",
    shortcutShiftClick: "直リンクをコピー",
    shortcutClick: "クリック",
    shortcutShiftKeyOrClick: "クリック / Enter",
    lightboxShortcut: "ライトボックス保存ショートカット",
    shortcutOptionS: "S（単一キー、ライトボックスのみ）",
    shortcutOptionAltShiftS: "Alt+Shift+S",
    shortcutOptionCtrlShiftS: "Ctrl+Shift+S",
    shortcutOptionOff: "オフ",
    shortcutOffBadge: "オフ",
    fabActiveDownloads: "設定を開く（ダウンロード中 {count} 件）",
    dismissNotification: "通知を閉じる",
    shortcutFabHidden: "設定ボタンを非表示にしています。Alt+S で開けます。",
    showFabAgain: "設定ボタンを再表示",
    importReplaceConfirm: "もう一度クリックで上書き",
    diagFallbackReady: "フォールバック準備済み",
    enhancementsHint: "ページの見た目の変更で、ダウンロードではありません。",
    btnSaveAllCount: "この {count} 件を保存",
    tokenSite: "サイト",
    tokenAuthorName: "表示名",
    tokenAuthor: "@ユーザー名",
    tokenAuthorId: "数字アカウント ID",
    tokenDate: "日付",
    tokenDateCompact: "短い日付",
    tokenTime: "時刻",
    tokenTweetId: "投稿 ID",
    tokenIndex: "番号",
    tokenMediaName: "メディア名",
    tokenMediaId: "メディア ID",
    tokenType: "種類",
    tokenSample: "サンプル",
    tokenExt: "拡張子",
    theme: "テーマ",
    themeAuto: "X のテーマに連動",
    themeLight: "ライト",
    themeDim: "ダークブルー (Dim)",
    themeDark: "ブラック (Dark)",
    language: "表示言語",
    langAuto: "自動検出",
    buttonCorner: "ダウンロードボタン位置",
    buttonCornerHint: "プレビューの四隅をクリックするか、余白を広げて他スクリプトと重ねないようにします。",
    cornerTopRight: "右上",
    cornerTopLeft: "左上",
    cornerBottomRight: "右下",
    cornerBottomLeft: "左下",
    buttonOffsetX: "水平余白",
    buttonOffsetY: "垂直余白",
    buttonVisibility: "ボタンを出すタイミング",
    visAuto: "端末に合わせる（PCはホバー、タッチは常時）",
    visHover: "ホバーしたときだけ",
    visAlways: "常に薄く、ホバーで濃く",
    buttonSize: "ボタンサイズ",
    sizeStandard: "標準 (34px)",
    sizeCompact: "コンパクト (28px)",
    mediaTypesHeading: "保存するメディア",
    mediaTypesHint: "オフにすると、その種類のボタンは出ません。",
    enablePhotos: "画像",
    enableVideos: "動画",
    enableGifs: "GIF",
    showSaveAllBar: "複数枚の投稿に「すべて保存」を表示",
    showFloatingTrigger: "右下に設定ボタンを表示",
    showMediaTypeBadge: "ボタンに GIF / MP4 / 枚数を表示",
    shiftClickCopiesUrl: "Shift+クリックで直リンクをコピー",
    rightClickCopiesUrl: "ダウンロードボタンを右クリックして直リンクをコピー（ブラウザメニューは出ません）",
    presets: "プリセット",
    presetOrdered: "連番付き（推奨）",
    presetDisplayAuthor: "表示名(@ユーザー名)+時刻+投稿ID",
    presetAuthorId: "数字アカウント ID の例",
    presetClassic: "Click'n'Save クラシック",
    presetCompact: "コンパクト",
    presetDateFirst: "日付優先",
    templateLabel: "ファイル名テンプレート",
    templateHint: "変数をクリックするとカーソル位置に挿入されます。全体は置き換えません。",
    previewLabel: "リアルタイムプレビュー",
    dateTimezone: "日付のタイムゾーン",
    tzUtc: "UTC（タイムゾーン非依存）",
    tzLocal: "ローカル時刻",
    imageFormat: "保存する画像形式",
    imageFormatHint: "JPG / WebP はこの端末で再エンコードします。",
    fmtOriginal: "オリジナルのまま（変換しない）",
    fmtJpg: "すべて JPG に変換",
    fmtWebp: "すべて WebP に変換",
    downloadEngine: "ダウンロード方式",
    engineAuto: "自動（推奨）",
    engineGmXhr: "GM_xmlhttpRequest のみ（Firefox 厳格保護回避）",
    engineFetch: "標準 Fetch ストリーミング",
    engineGmDownload: "GM_download（ブラウザ標準ダウンローダー）",
    gmDownloadSaveAs: "GM_download 使用時に保存先ダイアログを表示",
    maxConcurrency: "最大同時ダウンロード数",
    videoQuality: "動画品質",
    vidHighest: "最高ビットレート MP4",
    vidBalanced: "バランス (720p 以下優先)",
    enableSyndicationFallback: "GraphQL 失敗時に公開 API へ切り替える",
    historyMode: "保存済み判定の単位",
    histByMedia: "メディア単位（推奨）",
    histByTweet: "ツイート単位",
    enhancementsHeading: "ページ補助（任意）",
    directLinks: "t.co 短縮リンクを直リンクに展開",
    expandCarouselGrid: "複数メディアカルーセルを 2 列グリッド展開",
    highlightVisitedLinks: "訪問済み外部リンクを強調表示",
    cleanPageTitle: "ツイート詳細のページタイトルを整理",
    statImages: "保存済み画像",
    statVideos: "保存済み動画/GIF",
    statCachedTweets: "ページキャッシュ（デバッグ）",
    statStorage: "ストレージ",
    historyActions: "履歴バックアップ",
    exportHistory: "JSON エクスポート",
    importHistory: "上書きインポート",
    mergeHistory: "マージインポート",
    clearHistory: "履歴を消去",
    clearHistoryConfirm: "もう一度クリックで確定",
    historyCompatibleHint: "本スクリプトおよび Twitter Click'n'Save の JSON 形式に対応しています。",
    diagnosticsHeading: "トラブルシュート（任意）",
    diagManager: "スクリプトマネージャー",
    diagInterceptor: "ネットワーク自動取得",
    diagQueryIds: "学習済みエンドポイント",
    diagCapabilities: "利用可能な権限",
    diagActive: "有効",
    diagInactive: "無効",
    diagVersion: "スクリプトバージョン",
    btnDownloadImage: "オリジナル画像を保存",
    btnDownloadVideo: "動画を保存",
    btnDownloadGif: "GIF を保存",
    btnDownloadAll: "この投稿の全メディアを保存",
    btnDownloadedBefore: "保存済み（クリックで再保存）",
    btnDownloadedNow: "保存完了",
    btnQueued: "ダウンロード待機中",
    btnDownloading: "ダウンロード中",
    btnDownloadWarning: "代替画質で保存済み",
    btnDownloadError: "ダウンロード失敗、クリックで再試行",
    toastCopied: "コピーしました",
    toastCopyFailed: "コピーに失敗しました",
    toastSaved: "保存完了",
    toastBatchStart: "一括保存を開始",
    toastBatchDone: "一括保存が完了しました",
    toastSampleFallback: "オリジナル取得不可のため高画質版を保存しました",
    toastDownloadFailed: "ダウンロード失敗",
    toastHistoryExported: "履歴をエクスポートしました",
    toastHistoryImported: "履歴をインポートしました",
    toastHistoryMerged: "履歴をマージしました",
    toastHistoryCleared: "履歴を消去しました",
    toastInvalidFile: "JSON ファイル形式が不正です",
    retry: "再試行"
  };
  var zhTW = {
    appName: "X Media Saver",
    menuOpenSettings: "開啟設定",
    settingsTitle: "設定",
    settingsSubtitle: "修改立即生效",
    close: "關閉",
    resetDefaults: "還原預設",
    resetConfirm: "再點一次，還原全部設定",
    resetDone: "已還原為預設設定",
    undo: "復原",
    tabGeneral: "外觀",
    tabFilename: "檔名",
    tabDownload: "儲存",
    tabHistory: "紀錄",
    appearanceMore: "更多外觀",
    advancedHeading: "進階選項",
    shortcutsHeading: "快捷鍵",
    shortcutSettings: "開啟設定",
    shortcutLightbox: "燈箱裡儲存目前這張",
    shortcutShiftClick: "複製直連",
    shortcutClick: "點選",
    shortcutShiftKeyOrClick: "點選 / Enter",
    lightboxShortcut: "燈箱快捷儲存鍵",
    shortcutOptionS: "S（單鍵，僅燈箱）",
    shortcutOptionAltShiftS: "Alt+Shift+S",
    shortcutOptionCtrlShiftS: "Ctrl+Shift+S",
    shortcutOptionOff: "關閉",
    shortcutOffBadge: "已關閉",
    fabActiveDownloads: "開啟設定（{count} 個下載任務進行中）",
    dismissNotification: "關閉通知",
    shortcutFabHidden: "懸浮設定按鈕已關閉。按 Alt+S 可再開啟。",
    showFabAgain: "重新顯示設定按鈕",
    importReplaceConfirm: "再點一次確認覆蓋",
    diagFallbackReady: "備援已就緒",
    enhancementsHint: "改的是頁面外觀，不是下載。",
    btnSaveAllCount: "儲存這 {count} 項",
    tokenSite: "站點",
    tokenAuthorName: "顯示名稱",
    tokenAuthor: "@使用者名稱",
    tokenAuthorId: "數字帳號 ID",
    tokenDate: "日期",
    tokenDateCompact: "緊湊日期",
    tokenTime: "時間",
    tokenTweetId: "推文 ID",
    tokenIndex: "序號",
    tokenMediaName: "媒體名",
    tokenMediaId: "媒體 ID",
    tokenType: "類型",
    tokenSample: "樣張",
    tokenExt: "副檔名",
    theme: "介面主題",
    themeAuto: "跟隨 X 主題",
    themeLight: "淺色",
    themeDim: "暗藍 (Dim)",
    themeDark: "純黑 (Dark)",
    language: "介面語言",
    langAuto: "自動偵測",
    buttonCorner: "下載按鈕位置",
    buttonCornerHint: "點預覽圖的角落，或加大邊距，避免和其他腳本重疊。",
    cornerTopRight: "右上角",
    cornerTopLeft: "左上角",
    cornerBottomRight: "右下角",
    cornerBottomLeft: "左下角",
    buttonOffsetX: "水平邊距",
    buttonOffsetY: "垂直邊距",
    buttonVisibility: "按鈕什麼時候出現",
    visAuto: "依裝置自動（電腦懸停，手機一直顯示）",
    visHover: "懸停才出現",
    visAlways: "一直半透明，懸停更實",
    buttonSize: "按鈕尺寸",
    sizeStandard: "標準 (34px)",
    sizeCompact: "緊湊 (28px)",
    mediaTypesHeading: "要下載的媒體",
    mediaTypesHint: "關掉的類型不會出現下載按鈕。",
    enablePhotos: "圖片",
    enableVideos: "影片",
    enableGifs: "GIF",
    showSaveAllBar: "多圖推文顯示「全部儲存」",
    showFloatingTrigger: "右下角顯示設定按鈕",
    showMediaTypeBadge: "按鈕上顯示 GIF / MP4 / 數量",
    shiftClickCopiesUrl: "Shift+點選複製直連",
    rightClickCopiesUrl: "右鍵下載按鈕複製直連（會蓋住瀏覽器選單）",
    presets: "推薦預設",
    presetOrdered: "有序增強（建議）",
    presetDisplayAuthor: "顯示名稱(@使用者名稱)+時間+推文ID",
    presetAuthorId: "數字帳號 ID 範例",
    presetClassic: "Click'n'Save 經典",
    presetCompact: "極簡緊湊",
    presetDateFirst: "日期優先",
    templateLabel: "自訂檔名範本",
    templateHint: "點變數插入到游標處，不會整段取代。",
    previewLabel: "即時檔名預覽",
    dateTimezone: "日期時區",
    tzUtc: "UTC 標準時間（跨時區一致）",
    tzLocal: "本地時間",
    imageFormat: "圖片儲存格式",
    imageFormatHint: "JPG / WebP 會在本機轉碼。",
    fmtOriginal: "維持原始格式（不轉碼）",
    fmtJpg: "統一轉為 JPG",
    fmtWebp: "統一轉為 WebP",
    downloadEngine: "下載通道",
    engineAuto: "自動（建議）",
    engineGmXhr: "僅 GM_xmlhttpRequest（略過 Firefox 嚴格攔截）",
    engineFetch: "原生 Fetch 串流下載",
    engineGmDownload: "GM_download（呼叫瀏覽器原生下載器）",
    gmDownloadSaveAs: "使用 GM_download 時彈出「另存新檔」路徑框",
    maxConcurrency: "最大並行下載數",
    videoQuality: "影片畫質偏好",
    vidHighest: "最高位元率 MP4",
    vidBalanced: "均衡位元率 (≤720p 優先)",
    enableSyndicationFallback: "GraphQL 失敗時用公開備援介面",
    historyMode: "已下載去重粒度",
    histByMedia: "依單一媒體（建議）",
    histByTweet: "依整則推文",
    enhancementsHeading: "頁面增強（選用）",
    directLinks: "還原推文中的 t.co 短網址為直連",
    expandCarouselGrid: "將多圖橫向輪播展開為 2 欄網格",
    highlightVisitedLinks: "醒目提示已造訪的外部連結",
    cleanPageTitle: "優化推文詳情頁瀏覽器標題",
    statImages: "已儲存圖片",
    statVideos: "已儲存影片/GIF",
    statCachedTweets: "本頁快取（偵錯）",
    statStorage: "目前儲存引擎",
    historyActions: "歷史紀錄管理",
    exportHistory: "匯出 JSON",
    importHistory: "覆蓋匯入",
    mergeHistory: "合併匯入",
    clearHistory: "清空歷史",
    clearHistoryConfirm: "再次點選確認清空",
    historyCompatibleHint: "支援匯入本腳本與原版 Twitter Click'n'Save 匯出的 JSON 紀錄。",
    diagnosticsHeading: "排查資訊（可忽略）",
    diagManager: "腳本管理器",
    diagInterceptor: "被動網路擷取",
    diagQueryIds: "已自動學習介面",
    diagCapabilities: "可用能力",
    diagActive: "執行中",
    diagInactive: "未啟用",
    diagVersion: "腳本版本",
    btnDownloadImage: "儲存原圖",
    btnDownloadVideo: "儲存影片",
    btnDownloadGif: "儲存 GIF",
    btnDownloadAll: "儲存該推文全部媒體",
    btnDownloadedBefore: "曾經儲存過，點選重新下載",
    btnDownloadedNow: "剛剛已儲存",
    btnQueued: "排隊下載中",
    btnDownloading: "正在下載",
    btnDownloadWarning: "已降級儲存",
    btnDownloadError: "下載失敗，點選重試",
    toastCopied: "已複製",
    toastCopyFailed: "複製直連失敗",
    toastSaved: "已儲存",
    toastBatchStart: "開始批次儲存",
    toastBatchDone: "批次儲存完成",
    toastSampleFallback: "原圖不可用，已自動降級為可用最高解析度",
    toastDownloadFailed: "下載失敗",
    toastHistoryExported: "已匯出下載歷史",
    toastHistoryImported: "已匯入下載歷史",
    toastHistoryMerged: "已合併下載歷史",
    toastHistoryCleared: "已清空下載歷史",
    toastInvalidFile: "檔案格式無效，請選擇正確的 JSON 備份檔",
    retry: "重試"
  };
  var ko = {
    appName: "X Media Saver",
    menuOpenSettings: "설정 열기",
    settingsTitle: "설정",
    settingsSubtitle: "변경 사항이 바로 적용됩니다",
    close: "닫기",
    resetDefaults: "기본값으로 되돌리기",
    resetConfirm: "한 번 더 누르면 모든 설정을 되돌립니다",
    resetDone: "설정을 기본값으로 되돌렸습니다",
    undo: "실행 취소",
    tabGeneral: "모양",
    tabFilename: "파일 이름",
    tabDownload: "저장",
    tabHistory: "기록",
    appearanceMore: "모양 더 보기",
    advancedHeading: "고급",
    shortcutsHeading: "단축키",
    shortcutSettings: "설정 열기",
    shortcutLightbox: "라이트박스에서 지금 보는 항목 저장",
    shortcutShiftClick: "직링크 복사",
    shortcutClick: "클릭",
    shortcutShiftKeyOrClick: "클릭 / Enter",
    lightboxShortcut: "라이트박스 저장 단축키",
    shortcutOptionS: "S (단일 키, 라이트박스 전용)",
    shortcutOptionAltShiftS: "Alt+Shift+S",
    shortcutOptionCtrlShiftS: "Ctrl+Shift+S",
    shortcutOptionOff: "끄기",
    shortcutOffBadge: "꺼짐",
    fabActiveDownloads: "설정 열기 (진행 중인 다운로드 {count}개)",
    dismissNotification: "알림 닫기",
    shortcutFabHidden: "설정 버튼이 꺼져 있습니다. Alt+S로 다시 열 수 있습니다.",
    showFabAgain: "설정 버튼 다시 보이기",
    importReplaceConfirm: "한 번 더 눌러 덮어쓰기",
    diagFallbackReady: "대체 경로 준비됨",
    enhancementsHint: "페이지 모양만 바꿉니다. 다운로드가 아닙니다.",
    btnSaveAllCount: "이 {count}개 저장",
    tokenSite: "사이트",
    tokenAuthorName: "표시 이름",
    tokenAuthor: "@사용자 이름",
    tokenAuthorId: "숫자 계정 ID",
    tokenDate: "날짜",
    tokenDateCompact: "짧은 날짜",
    tokenTime: "시간",
    tokenTweetId: "게시물 ID",
    tokenIndex: "번호",
    tokenMediaName: "미디어 이름",
    tokenMediaId: "미디어 ID",
    tokenType: "종류",
    tokenSample: "샘플",
    tokenExt: "확장자",
    theme: "패널 테마",
    themeAuto: "X 테마 따르기",
    themeLight: "라이트",
    themeDim: "어두운 파랑 (Dim)",
    themeDark: "블랙 (Dark)",
    language: "언어",
    langAuto: "자동 감지",
    buttonCorner: "다운로드 버튼 위치",
    buttonCornerHint: "미리보기 모서리를 누르거나 여백을 늘려 다른 스크립트와 겹치지 않게 하세요.",
    cornerTopRight: "오른쪽 위",
    cornerTopLeft: "왼쪽 위",
    cornerBottomRight: "오른쪽 아래",
    cornerBottomLeft: "왼쪽 아래",
    buttonOffsetX: "가로 여백",
    buttonOffsetY: "세로 여백",
    buttonVisibility: "버튼이 언제 보일지",
    visAuto: "기기별 자동 (데스크톱은 호버, 터치는 항상)",
    visHover: "올렸을 때만 표시",
    visAlways: "항상 흐리게, 올리면 진하게",
    buttonSize: "버튼 크기",
    sizeStandard: "표준 (34px)",
    sizeCompact: "작게 (28px)",
    mediaTypesHeading: "저장할 미디어",
    mediaTypesHint: "끄면 해당 종류의 다운로드 버튼이 나오지 않습니다.",
    enablePhotos: "이미지",
    enableVideos: "동영상",
    enableGifs: "GIF",
    showSaveAllBar: "여러 장 게시물에 「모두 저장」 표시",
    showFloatingTrigger: "오른쪽 아래에 설정 버튼 표시",
    showMediaTypeBadge: "버튼에 GIF / MP4 / 개수 표시",
    shiftClickCopiesUrl: "Shift+클릭으로 직링크 복사",
    rightClickCopiesUrl: "다운로드 버튼을 우클릭해 직링크 복사 (브라우저 메뉴는 가려짐)",
    presets: "추천 프리셋",
    presetOrdered: "순서 강화 (권장)",
    presetDisplayAuthor: "표시 이름(@사용자 이름)+시간+게시물 ID",
    presetAuthorId: "숫자 계정 ID 예시",
    presetClassic: "Click'n'Save 클래식",
    presetCompact: "최소 구성",
    presetDateFirst: "날짜 우선",
    templateLabel: "사용자 지정 파일 이름 템플릿",
    templateHint: "변수를 클릭하면 커서 위치에 삽입됩니다. 이름 전체를 바꾸지 않습니다.",
    previewLabel: "실시간 파일 이름 미리보기",
    dateTimezone: "날짜 시간대",
    tzUtc: "UTC (시간대와 관계없이 동일)",
    tzLocal: "로컬 시간",
    imageFormat: "이미지 저장 형식",
    imageFormatHint: "JPG / WebP는 이 기기에서 다시 인코딩합니다.",
    fmtOriginal: "원본 유지 (변환 없음)",
    fmtJpg: "모두 JPG로 변환",
    fmtWebp: "모두 WebP로 변환",
    downloadEngine: "다운로드 방식",
    engineAuto: "자동 (권장)",
    engineGmXhr: "GM_xmlhttpRequest만 (Firefox 엄격 차단 우회)",
    engineFetch: "네이티브 Fetch 스트리밍",
    engineGmDownload: "GM_download (브라우저 기본 다운로더)",
    gmDownloadSaveAs: "GM_download 사용 시 「다른 이름으로 저장」 대화상자 표시",
    maxConcurrency: "최대 동시 다운로드 수",
    videoQuality: "동영상 화질",
    vidHighest: "최고 비트레이트 MP4",
    vidBalanced: "균형 (720p 이하 우선)",
    enableSyndicationFallback: "GraphQL이 실패하면 공개 대체 API 사용",
    historyMode: "중복 저장 판정 단위",
    histByMedia: "미디어 항목별 (권장)",
    histByTweet: "게시물별",
    enhancementsHeading: "페이지 부가 기능 (선택)",
    directLinks: "게시물의 t.co 짧은 링크를 직링크로 펼치기",
    expandCarouselGrid: "여러 장 가로 캐러셀을 2열 격자로 펼치기",
    highlightVisitedLinks: "방문한 외부 링크 강조",
    cleanPageTitle: "게시물 상세 페이지 브라우저 제목 정리",
    statImages: "저장한 이미지",
    statVideos: "저장한 동영상/GIF",
    statCachedTweets: "페이지 캐시 (디버그)",
    statStorage: "현재 저장소",
    historyActions: "기록 관리",
    exportHistory: "JSON 내보내기",
    importHistory: "덮어써서 가져오기",
    mergeHistory: "병합해서 가져오기",
    clearHistory: "기록 지우기",
    clearHistoryConfirm: "한 번 더 클릭해 확인",
    historyCompatibleHint: "이 스크립트와 Twitter Click'n'Save에서 내보낸 JSON을 가져올 수 있습니다.",
    diagnosticsHeading: "문제 해결 (무시해도 됨)",
    diagManager: "스크립트 관리자",
    diagInterceptor: "수동 네트워크 캡처",
    diagQueryIds: "자동 학습한 엔드포인트",
    diagCapabilities: "사용 가능한 권한",
    diagActive: "실행 중",
    diagInactive: "꺼짐",
    diagVersion: "스크립트 버전",
    btnDownloadImage: "원본 이미지 저장",
    btnDownloadVideo: "동영상 저장",
    btnDownloadGif: "GIF 저장",
    btnDownloadAll: "이 게시물의 모든 미디어 저장",
    btnDownloadedBefore: "예전에 저장됨 (클릭하면 다시 다운로드)",
    btnDownloadedNow: "방금 저장됨",
    btnQueued: "다운로드 대기 중",
    btnDownloading: "다운로드 중",
    btnDownloadWarning: "대체 화질로 저장됨",
    btnDownloadError: "다운로드 실패, 클릭하여 다시 시도",
    toastCopied: "복사됨",
    toastCopyFailed: "직링크 복사에 실패했습니다",
    toastSaved: "저장됨",
    toastBatchStart: "일괄 저장 시작",
    toastBatchDone: "일괄 저장 완료",
    toastSampleFallback: "원본을 쓸 수 없어 가능한 최고 화질로 저장했습니다",
    toastDownloadFailed: "다운로드 실패",
    toastHistoryExported: "다운로드 기록을 내보냈습니다",
    toastHistoryImported: "다운로드 기록을 가져왔습니다",
    toastHistoryMerged: "다운로드 기록을 병합했습니다",
    toastHistoryCleared: "다운로드 기록을 지웠습니다",
    toastInvalidFile: "파일 형식이 올바르지 않습니다. JSON 백업 파일을 선택하세요",
    retry: "다시 시도"
  };
  var DICTIONARIES = {
    "zh-CN": zhCN,
    "zh-TW": zhTW,
    en,
    ja,
    ko
  };
  function localeFromLanguageTag(tag) {
    const probe = (tag || "en").toLowerCase().replace(/_/g, "-");
    if (probe.startsWith("ko"))
      return "ko";
    if (probe.startsWith("ja"))
      return "ja";
    if (probe.startsWith("zh")) {
      if (probe.includes("hant") || probe.includes("-tw") || probe.includes("-hk") || probe.includes("-mo")) {
        return "zh-TW";
      }
      return "zh-CN";
    }
    return "en";
  }
  function resolveLocale(pref) {
    if (pref !== "auto")
      return pref;
    const docLang = (typeof document !== "undefined" ? document.documentElement?.lang : "") || "";
    const navLang = (typeof navigator !== "undefined" ? navigator.language : "") || "";
    return localeFromLanguageTag(docLang || navLang || "en");
  }
  function t(locale, key) {
    return DICTIONARIES[locale]?.[key] ?? DICTIONARIES.en[key] ?? key;
  }

  // src/parser.ts
  function extractMediaKeyFromUrl(url) {
    if (!url)
      return null;
    try {
      const u = new URL(url, "https://pbs.twimg.com");
      const mediaMatch = u.pathname.match(/\/media\/([^/.:]+)/);
      if (mediaMatch)
        return mediaMatch[1];
      const thumbMatch = u.pathname.match(/\/(?:ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\/([^/.]+)/);
      if (thumbMatch)
        return thumbMatch[1];
      const videoMatch = u.pathname.match(/\/(?:ext_tw_video|amplify_video|tweet_video)\/([^/.]+)/);
      if (videoMatch)
        return videoMatch[1];
      const bannerMatch = u.pathname.match(/\/profile_banners\/(\d+\/\d+)/);
      if (bannerMatch)
        return `banner_${bannerMatch[1]}`;
      return u.pathname;
    } catch {
      return null;
    }
  }
  function normalizePhotoUrl(url, size = "orig", forceJpg = false) {
    try {
      const u = new URL(url);
      if (!u.pathname.includes("/media/"))
        return url;
      const extMatch = u.pathname.match(/^(.*\/media\/[^/.:]+)\.(jpg|jpeg|png|webp|avif)(?::[a-z0-9_]+)?$/i);
      if (extMatch) {
        const basePath = extMatch[1];
        let fmt2 = extMatch[2].toLowerCase();
        if (fmt2 === "jpeg")
          fmt2 = "jpg";
        if (forceJpg && fmt2 === "webp")
          fmt2 = "jpg";
        u.pathname = basePath;
        u.searchParams.set("format", fmt2);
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
  function selectVideoVariant(variants, quality = "highest") {
    if (!variants || variants.length === 0)
      return null;
    const mp4s = variants.filter((v) => v.url && (v.contentType.includes("mp4") || v.url.includes(".mp4"))).sort((a, b) => b.bitrate - a.bitrate);
    if (mp4s.length === 0)
      return variants[0] ?? null;
    if (quality === "highest" || mp4s.length === 1)
      return mp4s[0];
    const balanced = mp4s.find((v) => v.bitrate > 0 && v.bitrate <= 2500000);
    return balanced ?? mp4s[Math.min(1, mp4s.length - 1)];
  }
  function extractUserNames(userResult) {
    if (!userResult || typeof userResult !== "object") {
      return { screenName: "unknown", displayName: "unknown", authorId: "unknown" };
    }
    const screenName = userResult?.core?.screen_name || userResult?.legacy?.screen_name || userResult?.screen_name || "unknown";
    const displayName = userResult?.core?.name || userResult?.legacy?.name || userResult?.name || screenName;
    const rawId = userResult?.rest_id || userResult?.core?.rest_id || userResult?.legacy?.id_str || userResult?.core?.id_str || userResult?.id_str;
    const authorId = rawId ? String(rawId) : "unknown";
    return { screenName: String(screenName), displayName: String(displayName), authorId };
  }
  function parseMediaEntities(sourceMedias) {
    const result = [];
    const typeCounters = {};
    for (let i = 0;i < sourceMedias.length; i++) {
      const raw = sourceMedias[i];
      if (!raw || typeof raw !== "object")
        continue;
      const rawType = String(raw.type || "photo");
      const kind = rawType === "video" || rawType === "animated_gif" ? rawType : "photo";
      const groupKey = kind === "animated_gif" ? "video" : kind;
      const typeIndex = typeCounters[groupKey] ?? 0;
      typeCounters[groupKey] = typeIndex + 1;
      const previewUrl = String(raw.media_url_https || raw.media_url || "");
      const mediaId = String(raw.id_str || raw.id || `m_${i}`);
      const mediaKey = raw.media_key ? String(raw.media_key) : undefined;
      const width = Number(raw.original_info?.width || raw.sizes?.large?.w || 0) || undefined;
      const height = Number(raw.original_info?.height || raw.sizes?.large?.h || 0) || undefined;
      let downloadUrl = "";
      let variants;
      if (raw.video_info && Array.isArray(raw.video_info.variants)) {
        variants = raw.video_info.variants.filter((v) => v && typeof v.url === "string").map((v) => ({
          url: String(v.url),
          bitrate: Number(v.bitrate ?? 0),
          contentType: String(v.content_type || "")
        }));
        const best = selectVideoVariant(variants, "highest");
        downloadUrl = best?.url || "";
      } else if (previewUrl) {
        downloadUrl = normalizePhotoUrl(previewUrl, "orig");
      }
      if (!downloadUrl && !previewUrl)
        continue;
      const finalDownloadUrl = downloadUrl || previewUrl;
      const previewMediaKey = previewUrl ? extractMediaKeyFromUrl(previewUrl) : null;
      const downloadMediaKey = finalDownloadUrl === previewUrl ? previewMediaKey : finalDownloadUrl ? extractMediaKeyFromUrl(finalDownloadUrl) : null;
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
        expandedUrl: raw.expanded_url ? String(raw.expanded_url) : undefined
      });
    }
    return result;
  }
  function extractUnifiedCardMedias(tweetResult) {
    try {
      const bindings = tweetResult?.card?.legacy?.binding_values;
      if (!Array.isArray(bindings))
        return [];
      const uc = bindings.find((b) => b?.key === "unified_card");
      const rawStr = uc?.value?.string_value;
      if (!rawStr)
        return [];
      const parsed = JSON.parse(rawStr);
      if (parsed?.media_entities && typeof parsed.media_entities === "object") {
        return Object.values(parsed.media_entities);
      }
    } catch {}
    return [];
  }
  function unwrapTweetNode(node) {
    if (!node || typeof node !== "object")
      return null;
    if (node.__typename === "User" || node.legacy && node.legacy.screen_name !== undefined) {
      return null;
    }
    if (node.__typename === "TweetWithVisibilityResults" && node.tweet) {
      return unwrapTweetNode(node.tweet) ?? node.tweet;
    }
    if (node.tweet && typeof node.tweet === "object" && (node.tweet.legacy || node.tweet.rest_id || node.tweet.details)) {
      return unwrapTweetNode(node.tweet) ?? node.tweet;
    }
    const looksLikeTweet = node.__typename === "Tweet" || node.__isTweetResult === "Tweet" || Boolean(node.legacy) || Boolean(node.details);
    if (looksLikeTweet && (node.rest_id || node.legacy?.id_str || node.details?.id_str)) {
      return node;
    }
    return null;
  }
  function hasUsableLegacyMedia(rawMedias) {
    return Array.isArray(rawMedias) && rawMedias.some((m) => m && typeof m === "object" && (m.media_url_https || m.media_url || m.video_info));
  }
  function extractTweetRecord(rawNode) {
    const node = unwrapTweetNode(rawNode);
    if (!node)
      return null;
    const legacy = node.legacy;
    const details = node.details && typeof node.details === "object" ? node.details : undefined;
    const tweetId = String(node.rest_id || legacy?.id_str || details?.id_str || "");
    if (!tweetId || !/^\d+$/.test(tweetId))
      return null;
    const userRes = node.core?.user_results?.result;
    const { screenName, displayName, authorId } = extractUserNames(userRes);
    let rawMedias = [];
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
    let createdAt;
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
      cachedAt: Date.now()
    };
  }
  var SKIP_WALK_KEYS = Object.assign(Object.create(null), {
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
    tipjar_settings: 1
  });
  function extractTweetsFromGraphQL(payload) {
    const found = new Map;
    const visited = new WeakSet;
    function walk(obj, depth) {
      if (!obj || typeof obj !== "object" || depth > 28)
        return;
      if (visited.has(obj))
        return;
      visited.add(obj);
      if (Array.isArray(obj)) {
        for (let i = 0;i < obj.length; i++) {
          const item = obj[i];
          if (item && typeof item === "object") {
            walk(item, depth + 1);
          }
        }
        return;
      }
      if (obj.__typename === "User" || obj.legacy !== undefined && obj.legacy !== null && obj.legacy.screen_name !== undefined) {
        return;
      }
      if (obj.rest_id !== undefined || obj.tweet !== undefined || obj.legacy !== undefined || obj.details !== undefined) {
        const record = extractTweetRecord(obj);
        if (record) {
          const existing = found.get(record.tweetId);
          if (!existing || record.medias.length > existing.medias.length || existing.author === "unknown" && record.author !== "unknown" || existing.authorId === "unknown" && record.authorId !== "unknown") {
            found.set(record.tweetId, record);
          }
        }
      }
      for (const key in obj) {
        if (SKIP_WALK_KEYS[key] === 1)
          continue;
        const val = obj[key];
        if (val && typeof val === "object") {
          walk(val, depth + 1);
        }
      }
    }
    walk(payload, 0);
    return Array.from(found.values());
  }
  function parseSyndicationTweet(payload) {
    const records = [];
    if (!payload || typeof payload !== "object")
      return records;
    function parseOne(t2) {
      if (!t2 || typeof t2 !== "object")
        return null;
      const tweetId = String(t2.id_str || t2.id || "");
      if (!tweetId)
        return null;
      const author = String(t2.user?.screen_name || "unknown");
      const authorName = String(t2.user?.name || author);
      const authorId = String(t2.user?.id_str || (typeof t2.user?.id === "string" ? t2.user.id : "") || "unknown");
      const rawMedias = Array.isArray(t2.mediaDetails) ? t2.mediaDetails : Array.isArray(t2.photos) ? t2.photos.map((p, i) => ({
        id_str: String(p.id || i),
        type: "photo",
        media_url_https: p.url,
        original_info: { width: p.width, height: p.height }
      })) : [];
      const medias = parseMediaEntities(rawMedias);
      return {
        tweetId,
        author,
        authorName,
        authorId,
        createdAt: t2.created_at ? String(t2.created_at) : undefined,
        fullText: t2.text ? String(t2.text) : undefined,
        medias,
        quotedTweetId: t2.quoted_tweet?.id_str ? String(t2.quoted_tweet.id_str) : undefined,
        cachedAt: Date.now()
      };
    }
    const main = parseOne(payload);
    if (main)
      records.push(main);
    if (payload.quoted_tweet) {
      const q = parseOne(payload.quoted_tweet);
      if (q)
        records.push(q);
    }
    return records;
  }

  class TweetCache {
    maxSize;
    map = new Map;
    constructor(maxSize = 2000) {
      this.maxSize = maxSize;
    }
    put(record) {
      const existing = this.map.get(record.tweetId);
      if (existing) {
        const merged = {
          ...existing,
          ...record,
          author: record.author !== "unknown" ? record.author : existing.author,
          authorId: record.authorId !== "unknown" ? record.authorId : existing.authorId,
          medias: record.medias.length >= existing.medias.length ? record.medias : existing.medias
        };
        this.map.delete(record.tweetId);
        this.map.set(record.tweetId, merged);
        return;
      }
      if (this.map.size >= this.maxSize) {
        const oldestKey = this.map.keys().next().value;
        if (oldestKey !== undefined)
          this.map.delete(oldestKey);
      }
      this.map.set(record.tweetId, record);
    }
    putMany(records) {
      for (let i = 0;i < records.length; i++) {
        this.put(records[i]);
      }
      return records.length;
    }
    peek(tweetId) {
      return this.map.get(tweetId);
    }
    get(tweetId) {
      const hit = this.map.get(tweetId);
      if (!hit)
        return;
      this.map.delete(tweetId);
      this.map.set(tweetId, hit);
      return hit;
    }
    get size() {
      return this.map.size;
    }
  }
  function computeSyndicationToken(tweetId) {
    const num = Number(tweetId);
    if (!Number.isFinite(num))
      return "0";
    return (num / 1000000000000000 * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  }

  // src/media-resolver.ts
  function extractStatusInfoFromUrl(rawUrl) {
    if (!rawUrl)
      return { author: null, tweetId: null };
    const m = rawUrl.match(/(?:https?:\/\/(?:mobile\.)?(?:x|twitter)\.com)?\/([^/?#]+)\/status\/(\d+)/i);
    if (!m)
      return { author: null, tweetId: null };
    return { author: m[1] === "i" ? null : m[1], tweetId: m[2] };
  }
  function isVideoPosterUrl(url) {
    if (!url)
      return false;
    return url.includes("ext_tw_video_thumb") || url.includes("amplify_video_thumb") || url.includes("tweet_video_thumb");
  }
  function deriveGifMp4Url(posterUrl) {
    if (!posterUrl || !posterUrl.includes("tweet_video_thumb"))
      return null;
    try {
      const u = new URL(posterUrl);
      const m = u.pathname.match(/\/tweet_video_thumb\/([^/.]+)/);
      if (m && m[1]) {
        return `https://video.twimg.com/tweet_video/${m[1]}.mp4`;
      }
    } catch {}
    return null;
  }
  function formatFromPhotoUrl(rawUrl) {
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
    } catch {}
    return "jpg";
  }
  function buildPhotoFallbackChain(rawUrl, formatPref = "original") {
    const candidates = [];
    const seen = new Set;
    const add = (url, isSample) => {
      if (!seen.has(url)) {
        seen.add(url);
        candidates.push({ url, isSample });
      }
    };
    if (!rawUrl.includes("/media/")) {
      add(rawUrl, false);
      return candidates;
    }
    const makeVariant = (size, format) => {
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
      if (origFmt !== "png")
        add(makeVariant("orig", "png"), false);
      if (origFmt !== "jpg")
        add(makeVariant("orig", "jpg"), false);
      add(makeVariant("4096x4096", origFmt), false);
      add(makeVariant("large", origFmt), true);
      add(makeVariant("medium", origFmt), true);
    }
    add(rawUrl, true);
    return candidates;
  }
  function resolveDomTweetContext(innerElem) {
    const embeddedQuote = innerElem.closest('[data-slot="embedded-tweet-frame"]');
    if (embeddedQuote) {
      const dataHref = embeddedQuote.getAttribute("data-href");
      const info = extractStatusInfoFromUrl(dataHref);
      if (info.tweetId) {
        return {
          tweetId: info.tweetId,
          author: info.author,
          url: dataHref ? new URL(dataHref, location.origin).href : null,
          tweetElement: embeddedQuote.querySelector("article") || embeddedQuote,
          isQuoted: true
        };
      }
    }
    const directAnchor = innerElem.closest('a[href*="/status/"]');
    if (directAnchor) {
      const info = extractStatusInfoFromUrl(directAnchor.getAttribute("href") || directAnchor.href);
      if (info.tweetId) {
        const article2 = innerElem.closest('article, [data-testid="tweet"]');
        return {
          tweetId: info.tweetId,
          author: info.author,
          url: directAnchor.href,
          tweetElement: article2,
          isQuoted: Boolean(embeddedQuote)
        };
      }
    }
    let probe = innerElem.parentElement;
    for (let depth = 0;probe && depth < 8; depth++, probe = probe.parentElement) {
      if (probe.matches('[data-slot="embedded-tweet-frame"]'))
        break;
      const directLink = probe.querySelector(':scope > a[href*="/status/"]');
      if (directLink) {
        const info = extractStatusInfoFromUrl(directLink.getAttribute("href") || directLink.href);
        if (info.tweetId) {
          return {
            tweetId: info.tweetId,
            author: info.author,
            url: directLink.href,
            tweetElement: innerElem.closest('article, [data-testid="tweet"]'),
            isQuoted: false
          };
        }
      }
      if (probe.querySelector("video")) {
        const videoLink = probe.querySelector('a[href*="/status/"][href*="/video/"]');
        if (videoLink) {
          const info = extractStatusInfoFromUrl(videoLink.getAttribute("href") || videoLink.href);
          if (info.tweetId) {
            return {
              tweetId: info.tweetId,
              author: info.author,
              url: videoLink.href,
              tweetElement: innerElem.closest('article, [data-testid="tweet"]'),
              isQuoted: false
            };
          }
        }
      }
      if (probe.tagName === "ARTICLE")
        break;
    }
    const dataHrefEl = innerElem.closest('[data-href*="/status/"]');
    if (dataHrefEl) {
      const raw = dataHrefEl.getAttribute("data-href");
      const info = extractStatusInfoFromUrl(raw);
      if (info.tweetId) {
        return {
          tweetId: info.tweetId,
          author: info.author,
          url: raw ? new URL(raw, location.origin).href : null,
          tweetElement: innerElem.closest('article, [data-testid="tweet"]'),
          isQuoted: Boolean(dataHrefEl.closest("article")?.parentElement?.closest("article"))
        };
      }
    }
    const article = innerElem.closest('article, [data-testid="tweet"]');
    if (article) {
      const links = article.querySelectorAll('a[href*="/status/"]');
      let fallbackLink = null;
      for (const a of links) {
        const ownerQuote = a.closest('[data-slot="embedded-tweet-frame"]');
        if (ownerQuote && ownerQuote !== article && article.contains(ownerQuote)) {
          continue;
        }
        const ownerArticle = a.closest("article");
        if (ownerArticle && ownerArticle !== article) {
          continue;
        }
        const href = a.getAttribute("href") || a.href;
        if (a.querySelector("time") || /\/status\/\d+$/.test(href.split("?")[0])) {
          const info = extractStatusInfoFromUrl(href);
          if (info.tweetId) {
            return {
              tweetId: info.tweetId,
              author: info.author,
              url: a.href,
              tweetElement: article,
              isQuoted: false
            };
          }
        }
        if (!fallbackLink)
          fallbackLink = a;
      }
      if (fallbackLink) {
        const info = extractStatusInfoFromUrl(fallbackLink.getAttribute("href") || fallbackLink.href);
        if (info.tweetId) {
          return {
            tweetId: info.tweetId,
            author: info.author,
            url: fallbackLink.href,
            tweetElement: article,
            isQuoted: false
          };
        }
      }
    }
    if (typeof location !== "undefined") {
      const locInfo = extractStatusInfoFromUrl(location.href);
      if (locInfo.tweetId) {
        return {
          tweetId: locInfo.tweetId,
          author: locInfo.author,
          url: location.href,
          tweetElement: article,
          isQuoted: false
        };
      }
    }
    return {
      tweetId: null,
      author: null,
      url: null,
      tweetElement: article,
      isQuoted: false
    };
  }

  class MediaResolver {
    compat;
    cache;
    interceptor;
    inflight = new Map;
    constructor(compat, cache, interceptor) {
      this.compat = compat;
      this.cache = cache;
      this.interceptor = interceptor;
    }
    getCachedTweet(tweetId) {
      return this.cache.get(tweetId);
    }
    async resolveTweet(tweetId, options) {
      const cached = this.cache.get(tweetId);
      if (cached && cached.medias.length > 0) {
        return cached;
      }
      const existingPromise = this.inflight.get(tweetId);
      if (existingPromise)
        return existingPromise;
      const work = this.fetchTweetWithWaterfall(tweetId, options.enableSyndicationFallback).finally(() => {
        this.inflight.delete(tweetId);
      });
      this.inflight.set(tweetId, work);
      return work;
    }
    async fetchTweetWithWaterfall(tweetId, enableSyndicationFallback) {
      try {
        const gqlRecord = await this.fetchViaGraphQL(tweetId);
        if (gqlRecord && gqlRecord.medias.length > 0) {
          return gqlRecord;
        }
      } catch {}
      if (enableSyndicationFallback) {
        try {
          const synRecord = await this.fetchViaSyndication(tweetId);
          if (synRecord && synRecord.medias.length > 0) {
            return synRecord;
          }
        } catch {}
      }
      return this.cache.get(tweetId) ?? null;
    }
    async fetchViaGraphQL(tweetId) {
      const learned = this.interceptor.getEndpoint("TweetResultByRestId");
      const queryId = learned?.queryId || FALLBACK_QUERY_IDS.TweetResultByRestId;
      const host = typeof location !== "undefined" && /(?:x|twitter)\.com$/i.test(location.hostname) ? location.origin : "https://x.com";
      let url;
      if (learned?.style === "relay") {
        url = new URL(`${learned.baseUrl || "https://api.x.com/graphql"}/${queryId}/TweetResultByRestId`);
        let variables = {};
        if (learned.variables) {
          try {
            const parsed = JSON.parse(learned.variables);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              variables = { ...parsed };
            }
          } catch {}
        }
        variables.restId = tweetId;
        url.searchParams.set("variables", JSON.stringify(variables));
      } else {
        url = new URL(`${host}/i/api/graphql/${queryId}/TweetResultByRestId`);
        url.searchParams.set("variables", JSON.stringify({
          tweetId,
          withCommunity: false,
          includePromotedContent: false,
          withVoice: false
        }));
        url.searchParams.set("features", learned?.features || JSON.stringify(DEFAULT_GRAPHQL_FEATURES));
        url.searchParams.set("fieldToggles", learned?.fieldToggles || JSON.stringify(DEFAULT_FIELD_TOGGLES));
      }
      const csrfToken = getCookie("ct0") || "";
      const guestToken = getCookie("gt") || "";
      const headers = {
        authorization: this.interceptor.getCapturedAuthorization() || PUBLIC_BEARER_TOKEN,
        "x-twitter-client-language": "en",
        "x-twitter-active-user": "yes",
        "content-type": "application/json"
      };
      if (csrfToken)
        headers["x-csrf-token"] = csrfToken;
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
    async fetchViaSyndication(tweetId) {
      const token = computeSyndicationToken(tweetId);
      const url = `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(tweetId)}&lang=en&token=${encodeURIComponent(token)}`;
      const json = await this.compat.fetchJson(url, undefined, true);
      const records = parseSyndicationTweet(json);
      if (records.length > 0) {
        this.cache.putMany(records);
      }
      return this.cache.get(tweetId) ?? null;
    }
    matchMediaInRecord(record, posterUrl, videoIndex = 0) {
      const videos = record.medias.filter((m) => m.type === "video" || m.type === "animated_gif");
      if (videos.length === 0)
        return null;
      if (posterUrl) {
        const posterKey = extractMediaKeyFromUrl(posterUrl);
        if (posterKey) {
          const byMediaId = videos.find((m) => m.mediaId === posterKey || (m.previewMediaKey !== undefined ? m.previewMediaKey : extractMediaKeyFromUrl(m.previewUrl)) === posterKey);
          if (byMediaId)
            return byMediaId;
        }
        const cleanPoster = posterUrl.split("?")[0];
        const byPrefix = videos.find((m) => m.previewUrl && m.previewUrl.split("?")[0] === cleanPoster);
        if (byPrefix)
          return byPrefix;
      }
      return videos[videoIndex] ?? videos[0] ?? null;
    }
  }

  // src/styles.ts
  function getOverlayStyles() {
    return `
/* === X Media Saver — Scoped Overlay & Live Enhancement Styles === */
:root {
  --xms-btn-size: 34px;
  --xms-btn-offset-x: 10px;
  --xms-btn-offset-y: 10px;
  --xms-accent: #1d9bf0;
  --xms-success: #00ba7c;
  --xms-success-bright: #5ce1b6;
  --xms-warn: #f59e0b;
  --xms-error: #f4212e;
}

html[data-xms-size="compact"] {
  --xms-btn-size: 28px;
}

[data-xms-anchor-parent="true"] {
  position: relative;
}

.xms-anchor-overlay {
  position: absolute;
  pointer-events: none;
  z-index: 30;
  margin: 0;
  padding: 0;
  border: 0;
}

.xms-anchor-overlay > .xms-btn {
  pointer-events: auto;
}

.xms-btn {
  all: initial;
  box-sizing: border-box;
  position: absolute;
  z-index: 30;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--xms-btn-size);
  height: var(--xms-btn-size);
  padding: 0;
  border-radius: 9999px;
  overflow: hidden;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #ffffff;
  background: rgba(0, 0, 0, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.32);
  box-shadow:
    0 2px 10px rgba(0, 0, 0, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(14px) saturate(1.25);
  -webkit-backdrop-filter: blur(14px) saturate(1.25);
  opacity: 0;
  transform: scale(0.94);
  transition:
    opacity 160ms cubic-bezier(0.2, 0.8, 0.2, 1),
    transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1),
    background-color 160ms ease,
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.xms-btn.xms-has-badge {
  padding: 0 9px 0 7px;
  gap: 4px;
}

/* Corner + inset driven live by html[data-xms-corner] and --xms-btn-offset-* */
html[data-xms-corner="top-right"] .xms-btn,
.xms-btn {
  top: var(--xms-btn-offset-y);
  right: var(--xms-btn-offset-x);
  left: auto;
  bottom: auto;
}

html[data-xms-corner="top-left"] .xms-btn {
  top: var(--xms-btn-offset-y);
  left: var(--xms-btn-offset-x);
  right: auto;
  bottom: auto;
}

html[data-xms-corner="bottom-right"] .xms-btn {
  bottom: var(--xms-btn-offset-y);
  right: var(--xms-btn-offset-x);
  top: auto;
  left: auto;
}

html[data-xms-corner="bottom-left"] .xms-btn {
  bottom: var(--xms-btn-offset-y);
  left: var(--xms-btn-offset-x);
  top: auto;
  right: auto;
}

/* Reveal rules */
article:hover .xms-btn,
li:hover .xms-btn,
[data-xms-wrapper="true"]:hover > .xms-btn,
[data-xms-wrapper="true"]:hover > .xms-anchor-overlay > .xms-btn,
[data-href*="/status/"]:hover .xms-btn,
.xms-btn:hover,
.xms-btn:focus-visible {
  opacity: 1;
  transform: scale(1);
}

.xms-btn:focus-visible {
  outline: 2px solid var(--xms-accent);
  outline-offset: 2px;
}

.xms-btn:hover {
  background: rgba(0, 0, 0, 0.78);
  border-color: rgba(29, 155, 240, 0.85);
  box-shadow:
    0 4px 16px rgba(0, 0, 0, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

.xms-btn:active {
  transform: scale(0.92);
}

/* Always-visible mode */
html[data-xms-visibility="always"] .xms-btn {
  opacity: 1;
  transform: scale(1);
}

/* Touch / coarse pointer auto-visibility */
@media (hover: none), (pointer: coarse) {
  html[data-xms-visibility="auto"] .xms-btn {
    opacity: 1;
    transform: scale(1);
  }
}

/* Keep active/completed/error states visible */
.xms-btn[data-state="queued"],
.xms-btn[data-state="downloading"],
.xms-btn[data-state="saved-now"],
.xms-btn[data-state="warning"],
.xms-btn[data-state="error"] {
  opacity: 1;
  transform: scale(1);
}

.xms-btn[data-state="warning"] {
  background: rgba(154, 76, 0, 0.96);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn[data-state="error"] {
  background: rgba(201, 24, 37, 0.96);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn[data-state="saved-now"] {
  border-color: rgba(92, 225, 182, 0.55);
}

.xms-btn[data-state="saved-now"] .xms-btn-icon {
  color: var(--xms-success-bright);
}

.xms-btn-icon {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 17px;
  height: 17px;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

html[data-xms-size="compact"] .xms-btn-icon {
  width: 14px;
  height: 14px;
}

.xms-btn-icon svg {
  width: 100%;
  height: 100%;
  display: block;
}

.xms-btn-badge {
  position: relative;
  z-index: 1;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
  color: #ffffff;
  display: inline-block;
}

html[data-xms-badges="false"] .xms-btn-badge {
  display: none;
}
html[data-xms-badges="false"] .xms-btn.xms-has-badge {
  padding: 0;
  gap: 0;
}

/* Progress fill follows the pill, not a circle */
.xms-btn::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: rgba(11, 92, 168, 0.92);
  transform: scaleX(var(--xms-progress, 0));
  transform-origin: left center;
  pointer-events: none;
  opacity: 0;
  z-index: 0;
  transition: transform 120ms linear, opacity 120ms ease;
}

.xms-btn[data-state="downloading"]::before,
.xms-btn[data-state="queued"]::before {
  opacity: 1;
}

.xms-btn[data-state="queued"]::before {
  transform: none;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(11, 92, 168, 0.68) 50%,
    transparent 100%
  );
  background-size: 220% 100%;
  animation: xms-fill-sweep 1.1s ease-in-out infinite;
}

@keyframes xms-fill-sweep {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: -120% 0;
  }
}

/* Outer button must not add UA padding; the cloned pill's px-3 is the gap. */
.xms-save-all-btn {
  cursor: pointer;
}

.xms-save-all-btn.x-engagement-button {
  appearance: none;
  -webkit-appearance: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
}

.xms-save-all-icon {
  display: flex;
  width: 1.25rem;
  height: 1.25rem;
}

.xms-save-all-btn:not(.x-engagement-button) {
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.625rem 0.75rem;
  margin: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  user-select: none;
}

.xms-save-all-btn:not(.x-engagement-button) svg,
.xms-save-all-icon svg {
  width: 1.25rem;
  height: 1.25rem;
  display: block;
}

.xms-save-all-btn:hover,
.xms-save-all-btn[data-state="downloading"] {
  color: var(--xms-accent);
}

html[data-xms-save-all="false"] .xms-save-all-btn {
  display: none !important;
}

/* Optional live enhancement: Highlight visited external links */
html[data-xms-visited="true"] a[href^="http"]:visited {
  color: #f59e0b !important;
}

html[data-xms-visited="true"][data-xms-theme="light"] a[href^="http"]:visited {
  color: #9a4c00 !important;
}

/* Optional live enhancement: Expand multimedia carousel into 2-column grid */
html[data-xms-carousel-grid="true"] [role="article"] [data-testid="ScrollSnap-List"] {
  display: grid !important;
  grid-template-columns: repeat(2, 1fr) !important;
  grid-auto-flow: row !important;
  grid-auto-rows: minmax(180px, auto) !important;
  gap: 3px !important;
}

html[data-xms-carousel-grid="true"] [role="article"] [data-testid="ScrollSnap-List"] > *:first-child:nth-last-child(odd):not(:nth-last-child(3)) {
  grid-column: 1 / -1;
}

html[data-xms-carousel-grid="true"] [role="article"] [data-testid="ScrollSnap-prevButtonWrapper"],
html[data-xms-carousel-grid="true"] [role="article"] [data-testid="ScrollSnap-nextButtonWrapper"] {
  display: none !important;
}

@media (prefers-reduced-motion: reduce) {
  .xms-btn,
  .xms-btn::before,
  .xms-save-all-btn {
    transition: none !important;
    animation: none !important;
  }
}
`;
  }
  function getShadowStyles() {
    return `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", Helvetica, Arial, sans-serif;
  font-size: 14px;
  line-height: 1.45;
  color: var(--text);
}

*, *::before, *::after {
  box-sizing: border-box;
}

[hidden] {
  display: none !important;
}

.root {
  --accent-fill: #0f6fc5;
  --accent-fill-hover: #0b5ca8;
  --accent-soft: rgba(29, 155, 240, 0.12);
  --switch-checked-bg: #0f6fc5;
  --stage-ring: #ffffff;
  --stage-ring-halo: rgba(13, 24, 34, 0.72);
  --success-soft: rgba(0, 186, 124, 0.15);
  --warn: #ffd400;
  --danger-fill: #c91825;
  --danger-soft: rgba(244, 33, 46, 0.12);
  --radius-sm: 12px;
  --radius-md: 16px;
  --radius-lg: 16px;
}

.root[data-theme="dark"] {
  --bg: #000000;
  --surface: #16181c;
  --surface-hover: #1e2024;
  --border: rgb(47, 51, 54);
  --border-strong: rgb(62, 65, 68);
  --border-control: #71767b;
  --text: #e7e9ea;
  --muted: #8b9197;
  --accent-ink: #3ea6ff;
  --danger-ink: #ff6b74;
  --success-ink: #00ba7c;
  --backdrop: rgba(0, 0, 0, 0.6);
  --shadow: 0 12px 40px rgba(0, 0, 0, 0.55);
  --input-bg: #16181c;
}

.root[data-theme="dim"] {
  --bg: #15202b;
  --surface: #192734;
  --surface-hover: #22303c;
  --border: #38444d;
  --border-strong: #536471;
  --border-control: #7a8b99;
  --text: #f7f9f9;
  --muted: #96a4b3;
  --accent-ink: #4db5ff;
  --switch-checked-bg: #167bd6;
  --danger-ink: #ff757e;
  --success-ink: #00ba7c;
  --backdrop: rgba(21, 32, 43, 0.62);
  --shadow: 0 12px 40px rgba(0, 0, 0, 0.42);
  --input-bg: #192734;
}

.root[data-theme="light"] {
  --bg: #ffffff;
  --surface: #f7f9f9;
  --surface-hover: #eff3f4;
  --border: #eff3f4;
  --border-strong: #cfd9de;
  --border-control: #768491;
  --text: #0f1419;
  --muted: #536471;
  --accent-ink: #0b63a8;
  --danger-ink: #b91522;
  --success-ink: #007a52;
  --backdrop: rgba(15, 20, 25, 0.3);
  --shadow: 0 12px 40px rgba(15, 20, 25, 0.16);
  --input-bg: #f7f9f9;
}

/* Floating launcher (X-style circular compose sibling) */
.fab {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483000;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 9999px;
  border: 1px solid var(--border-control);
  background: var(--bg);
  color: var(--text);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.22);
  cursor: pointer;
  font-size: 13px;
  font-weight: 700;
  transition: transform 150ms ease, border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease;
}

.fab.hidden {
  display: none;
}

.fab:hover {
  transform: scale(1.04);
  border-color: var(--accent-ink);
  background: var(--surface-hover);
}

.fab:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.fab-icon {
  width: 17px;
  height: 17px;
  display: inline-flex;
  color: var(--accent-ink);
}

.fab-icon svg {
  width: 100%;
  height: 100%;
}

.fab-badge {
  display: none;
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 9999px;
  background: var(--accent-fill);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--bg);
}

.fab-badge.active {
  display: inline-flex;
}

.toast-stack {
  position: fixed;
  left: 50%;
  bottom: 32px;
  z-index: 2147483001;
  display: flex;
  justify-content: center;
  width: max-content;
  max-width: min(360px, calc(100vw - 32px));
  transform: translateX(-50%);
  pointer-events: none;
}

.toast {
  pointer-events: auto;
  max-width: 100%;
  padding: 10px 18px 10px 12px;
  border: 0;
  border-radius: 16px;
  background: #1e2024;
  color: #e7e9ea;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  animation: toast-in 160ms ease-out;
}

.root[data-theme="dim"] .toast {
  background: #1e2732;
  color: #f7f9f9;
}

.root[data-theme="light"] .toast {
  background: #ffffff;
  color: #0f1419;
  box-shadow: 0 4px 18px rgba(15, 20, 25, 0.16);
}

@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.toast-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.toast-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.toast-icon svg {
  width: 14px;
  height: 14px;
  display: block;
}

.toast[data-kind="success"] .toast-icon {
  background: var(--success-soft);
  color: var(--success-ink);
}

.toast[data-kind="error"] .toast-icon {
  background: var(--danger-soft);
  color: var(--danger-ink);
}

.toast[data-kind="warning"] .toast-icon {
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}

.toast[data-kind="info"] .toast-icon {
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.root[data-theme="light"] .toast[data-kind="warning"] .toast-icon {
  color: #b45309;
}

.toast-icon-progress {
  background: transparent;
}

.toast-icon-progress::after {
  content: "";
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--accent-soft);
  border-top-color: var(--accent-ink);
  animation: xms-spin 0.9s linear infinite;
}

@keyframes xms-spin {
  to {
    transform: rotate(360deg);
  }
}

.toast-title {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 400;
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.toast-retry {
  all: unset;
  cursor: pointer;
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 700;
  line-height: 16px;
  color: var(--accent-ink);
}

.toast-retry:hover {
  text-decoration: underline;
}

.toast-retry:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
  border-radius: 4px;
}

.toast-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: inherit;
  opacity: 0.72;
  cursor: pointer;
  flex-shrink: 0;
  transition: opacity 120ms ease, background-color 120ms ease;
}

.toast-close:hover {
  opacity: 1;
  background: rgba(255, 255, 255, 0.12);
}

.root[data-theme="light"] .toast-close:hover {
  background: rgba(15, 20, 25, 0.08);
}

.toast-close:focus-visible {
  opacity: 1;
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.toast-close svg {
  width: 14px;
  height: 14px;
  display: block;
}

.modal-toast-region {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 16px;
  border-top: 1px solid var(--border);
  background: var(--surface);
}

.modal-toast-region:empty {
  height: 0;
  padding: 0;
  border-top-width: 0;
  overflow: hidden;
}

.modal-toast-region .toast {
  width: 100%;
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  box-shadow: none;
  background: var(--bg);
  color: var(--text);
}

/* Modal Backdrop & Shell */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483002;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  background: var(--backdrop);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.modal-backdrop.open {
  display: flex;
}

.modal {
  width: min(600px, 100%);
  max-height: min(86vh, 780px);
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  box-shadow: var(--shadow);
  overflow: hidden;
  animation: modal-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes modal-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}

.header-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-title {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.2;
}

.modal-product {
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1.5;
  color: var(--muted);
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 9999px;
  border: 0;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.icon-btn:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.icon-btn:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: -2px;
}

.icon-btn svg {
  width: 18px;
  height: 18px;
}

/* Tabs */
.tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0;
  padding: 0;
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
  scrollbar-width: none;
}

.tabs::-webkit-scrollbar {
  display: none;
}

.tab {
  position: relative;
  padding: 14px 8px 13px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  text-align: center;
  transition: color 120ms ease, background-color 120ms ease;
}

.tab:hover {
  color: var(--text);
  background: var(--surface-hover);
}

.tab:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: -3px;
  border-radius: 10px;
  z-index: 1;
}

.tab[aria-selected="true"] {
  color: var(--text);
  font-weight: 700;
}

.tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  left: 12%;
  right: 12%;
  bottom: 0;
  height: 4px;
  border-radius: 9999px 9999px 0 0;
  background: var(--accent-ink);
}

/* Panel Body */
.modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}

.tab-panel {
  display: none;
  flex-direction: column;
  gap: 18px;
}

.tab-panel.active {
  display: flex;
}

.section-heading {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--muted);
  margin: 8px 0 -6px;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 540px) {
  .field-grid {
    grid-template-columns: 1fr;
  }
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}

.field-hint {
  font-size: 12px;
  line-height: 1.4;
  color: var(--muted);
}

.position-row {
  display: flex;
  align-items: stretch;
  gap: 16px;
}

.offset-sliders {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
  min-width: 0;
}

.pos-preview {
  position: relative;
  width: 168px;
  height: 104px;
  flex-shrink: 0;
}

.pos-preview-stage {
  position: absolute;
  inset: 0;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border);
  background:
    radial-gradient(120% 90% at 22% 12%, rgba(255, 255, 255, 0.24), transparent 52%),
    linear-gradient(160deg, #38698a 0%, #1c3a54 46%, #0d1822 100%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.06),
    inset 0 -22px 36px rgba(0, 0, 0, 0.32);
  pointer-events: none;
}

.pos-preview-stage::before {
  content: "";
  position: absolute;
  inset: 0;
  background:
    linear-gradient(to right, transparent 49.6%, rgba(255, 255, 255, 0.12) 50%, transparent 50.4%),
    linear-gradient(to bottom, transparent 49.6%, rgba(255, 255, 255, 0.12) 50%, transparent 50.4%);
}

.pos-preview-btn {
  position: absolute;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 9999px;
  color: #fff;
  background: rgba(0, 0, 0, 0.62);
  border: 1px solid rgba(255, 255, 255, 0.42);
  box-shadow:
    0 2px 8px rgba(0, 0, 0, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.pos-preview-btn svg {
  width: 11px;
  height: 11px;
}

.pos-preview[data-preview-corner="top-right"] .pos-preview-btn {
  top: calc(var(--preview-oy) * 0.42px);
  right: calc(var(--preview-ox) * 0.42px);
  left: auto;
  bottom: auto;
}

.pos-preview[data-preview-corner="top-left"] .pos-preview-btn {
  top: calc(var(--preview-oy) * 0.42px);
  left: calc(var(--preview-ox) * 0.42px);
  right: auto;
  bottom: auto;
}

.pos-preview[data-preview-corner="bottom-right"] .pos-preview-btn {
  bottom: calc(var(--preview-oy) * 0.42px);
  right: calc(var(--preview-ox) * 0.42px);
  top: auto;
  left: auto;
}

.pos-preview[data-preview-corner="bottom-left"] .pos-preview-btn {
  bottom: calc(var(--preview-oy) * 0.42px);
  left: calc(var(--preview-ox) * 0.42px);
  top: auto;
  right: auto;
}

.corner-picker {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0;
  width: auto;
  height: auto;
  border: 0;
  border-radius: 12px;
  overflow: hidden;
  background: transparent;
  z-index: 2;
}

.corner-cell {
  position: relative;
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  transition: background-color 120ms ease, box-shadow 120ms ease;
}

.corner-cell:hover {
  background: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
}

.corner-cell[aria-pressed="true"] {
  background: radial-gradient(circle at 50% 50%, rgba(29, 155, 240, 0.34), rgba(29, 155, 240, 0.12) 72%);
  box-shadow:
    inset 0 0 0 2px var(--stage-ring),
    inset 0 0 0 4px var(--stage-ring-halo),
    inset 0 0 22px rgba(29, 155, 240, 0.22);
}

.corner-cell:focus-visible {
  outline: 2px solid var(--stage-ring);
  outline-offset: -2px;
  box-shadow: inset 0 0 0 4px var(--stage-ring-halo);
  z-index: 1;
}

@media (max-width: 540px) {
  .position-row {
    flex-direction: column;
    align-items: flex-start;
  }
}

select,
input[type="text"] {
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid var(--border-control);
  background: var(--input-bg);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  text-overflow: ellipsis;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

select:hover,
input[type="text"]:hover {
  border-color: var(--muted);
}

select:focus,
input[type="text"]:focus {
  border-color: var(--accent-ink);
  box-shadow: 0 0 0 2px var(--accent-soft);
}

select:focus-visible,
input[type="text"]:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.root[data-theme="light"] select,
.root[data-theme="light"] input[type="text"] {
  background: #ffffff;
}

.toggle-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--bg);
  overflow: hidden;
}

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  cursor: pointer;
  border-bottom: 1px solid var(--border);
  transition: background-color 120ms ease;
}

.toggle-row:last-child {
  border-bottom: 0;
}

.toggle-row:hover {
  background: var(--surface-hover);
}

.toggle-text {
  font-size: 15px;
  font-weight: 400;
  color: var(--text);
  line-height: 1.3;
}

.switch {
  position: relative;
  width: 40px;
  height: 22px;
  flex-shrink: 0;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
  position: absolute;
}

.switch-track {
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  background: var(--border-control);
  transition: background-color 150ms ease;
}

.switch-track::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  transition: transform 150ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.switch input:checked + .switch-track {
  background: var(--switch-checked-bg);
}

.switch input:checked + .switch-track::after {
  transform: translateX(18px);
}

.switch input:focus-visible + .switch-track {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

/* Chips & Presets */
.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 9999px;
  border: 1px solid var(--border-control);
  background: transparent;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
}

.chip:hover {
  border-color: var(--accent-ink);
  color: var(--accent-ink);
}

.chip:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.chip.active {
  background: var(--accent-soft);
  border-color: var(--accent-ink);
  color: var(--accent-ink);
  font-weight: 600;
}

.chip.active::before {
  content: "";
  width: 4px;
  height: 8px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(40deg) translateY(-1px);
  flex-shrink: 0;
}

.token-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  border-style: dashed;
  font-size: 12px;
  padding: 5px 10px;
}

.token-label {
  font-weight: 600;
}

.token-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--muted);
}

.preview-box {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  color: var(--accent-ink);
  word-break: break-all;
}

/* Range slider */
.range-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.range-row input[type="range"] {
  flex: 1;
  height: 6px;
  accent-color: var(--accent-fill);
  background: linear-gradient(
    90deg,
    var(--accent-fill) 0,
    var(--accent-fill) var(--range-pct, 0%),
    var(--border-control) var(--range-pct, 0%),
    var(--border-control) 100%
  );
  border-radius: 9999px;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}

.range-row input[type="range"]:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 6px;
}

.range-row input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--accent-fill);
  border: 2px solid #ffffff;
  box-shadow:
    0 0 0 3px var(--accent-soft),
    0 1px 4px rgba(0, 0, 0, 0.3);
  cursor: pointer;
}

.range-val {
  min-width: 28px;
  text-align: center;
  font-weight: 700;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--accent-ink);
}

/* Stats & Diagnostics */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: linear-gradient(180deg, var(--surface), var(--bg));
}

.stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  flex-shrink: 0;
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.stat-icon svg {
  width: 18px;
  height: 18px;
  display: block;
}

.stat-card[data-kind="videos"] .stat-icon {
  background: var(--success-soft);
  color: var(--success-ink);
}

@media (max-width: 540px) {
  .stat-card {
    padding: 11px 12px;
    gap: 10px;
  }

  .stat-icon {
    width: 28px;
    height: 28px;
    border-radius: 9px;
  }

  .stat-icon svg {
    width: 15px;
    height: 15px;
  }
}

.stat-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.stat-label {
  font-size: 12px;
  line-height: 1.3;
  color: var(--muted);
}

.stat-value {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}

.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 9999px;
  border: 1px solid var(--border-control);
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}

.btn:hover {
  background: var(--surface-hover);
  border-color: var(--accent-ink);
}

.btn:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.btn-primary {
  background: var(--accent-fill);
  border-color: var(--accent-fill);
  color: #ffffff;
}

.btn-primary:hover {
  background: var(--accent-fill-hover);
  border-color: var(--accent-fill-hover);
  color: #ffffff;
}

.btn-danger {
  color: var(--danger-ink);
  border-color: var(--danger-ink);
  background: var(--danger-soft);
}

.btn-danger:hover {
  background: var(--danger-fill);
  border-color: var(--danger-fill);
  color: #ffffff;
}

.diag-table {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface);
  overflow: hidden;
}

.diag-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
}

.diag-row:last-child {
  border-bottom: 0;
}

.diag-key {
  color: var(--muted);
}

.diag-val {
  font-weight: 600;
  color: var(--text);
  text-align: right;
  word-break: break-word;
}

.diag-ok {
  color: var(--success-ink);
}

.fold {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--bg);
  overflow: hidden;
}

.fold > summary {
  cursor: pointer;
  padding: 12px 16px;
  font-size: 13px;
  font-weight: 700;
  color: var(--muted);
  list-style: none;
}

.fold > summary::-webkit-details-marker {
  display: none;
}

.fold > summary:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: -2px;
  border-radius: 16px;
}

.fold > summary::after {
  content: "";
  float: right;
  width: 7px;
  height: 7px;
  margin-top: 5px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(45deg);
}

.fold[open] > summary {
  color: var(--text);
  border-bottom: 1px solid var(--border);
}

.fold[open] > summary::after {
  margin-top: 8px;
  transform: rotate(-135deg);
}

.fold-body {
  padding: 12px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.callout {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 13px;
  line-height: 1.4;
  color: var(--text);
}

.shortcut-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
}

.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--text);
}

.shortcut-keys {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background: var(--bg);
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  color: var(--text);
}

/* Modal Footer */
.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px 12px;
  border-top: 1px solid var(--border);
  background: var(--bg);
}

.modal-footer .btn {
  height: auto;
  min-height: 34px;
  max-width: 70%;
  white-space: normal;
  line-height: 1.25;
  padding: 6px 12px;
  text-align: center;
}

.footer-hint {
  font-size: 13px;
  color: var(--muted);
}

@media (prefers-reduced-motion: reduce) {
  .modal, .toast, .fab, .switch-track::after, .toast-icon-progress::after {
    animation: none !important;
    transition: none !important;
  }
}
`;
  }

  // src/dom-engine.ts
  var EDITABLE_ROLES = new Set(["textbox", "combobox", "searchbox"]);
  function isEditableElement(node) {
    if (!node || typeof node !== "object")
      return false;
    const el = node;
    const tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT")
      return true;
    if (el.isContentEditable)
      return true;
    if (typeof el.getAttribute === "function") {
      const ce = el.getAttribute("contenteditable");
      if (ce === "" || ce === "true" || ce === "plaintext-only")
        return true;
      const role = (el.getAttribute("role") || "").toLowerCase();
      if (EDITABLE_ROLES.has(role))
        return true;
    }
    return false;
  }
  function isEditableEventTarget(ev) {
    const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
    for (let i = 0;i < path.length; i++) {
      if (isEditableElement(path[i]))
        return true;
    }
    if (isEditableElement(ev.target))
      return true;
    if (typeof document !== "undefined") {
      let active = document.activeElement;
      while (active) {
        if (isEditableElement(active))
          return true;
        const shadowActive = active.shadowRoot?.activeElement ?? null;
        if (!shadowActive || shadowActive === active)
          break;
        active = shadowActive;
      }
    }
    return false;
  }
  function matchesLightboxShortcut(ev, shortcut) {
    if (shortcut === "off")
      return false;
    const isSKey = ev.key === "s" || ev.key === "S";
    const isSCodeOrKey = isSKey || ev.code === "KeyS";
    if (shortcut === "s") {
      return !ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && isSKey;
    }
    if (shortcut === "alt+shift+s") {
      return ev.altKey && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && isSCodeOrKey;
    }
    if (shortcut === "ctrl+shift+s") {
      return ev.ctrlKey && ev.shiftKey && !ev.altKey && !ev.metaKey && isSCodeOrKey;
    }
    return false;
  }
  var MEDIA_URL_RE = /\/(?:media|profile_banners|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//;
  var SKIP_IMAGE_URLS = new Set([
    "https://pbs.twimg.com/media/GxJIrSUagAAK-ZP?format=jpg&name=240x240"
  ]);

  class DomEngine {
    compat;
    history;
    cache;
    downloader;
    ui;
    getSettings;
    observer = null;
    pendingRoots = new Set;
    rafScheduled = false;
    styleEl = null;
    processedMedia = new WeakSet;
    processedArticles = new WeakSet;
    processedLinks = new WeakSet;
    buttonMeta = new WeakMap;
    anchorButtons = new WeakMap;
    buttonAnchors = new WeakMap;
    overlayObservers = new WeakMap;
    buttonsByTweetId = new Map;
    unresolvedButtons = new Set;
    articleVideoCounters = new WeakMap;
    lastCleanedTitle = "";
    lastMediaFilterKey = "";
    constructor(deps) {
      this.compat = deps.compat;
      this.history = deps.history;
      this.cache = deps.cache;
      this.downloader = deps.downloader;
      this.ui = deps.ui;
      this.getSettings = deps.getSettings;
    }
    start() {
      this.injectStyles();
      this.applySettingsToDocument();
      this.bindDelegatedEvents();
      if (document.body) {
        this.enqueueRoot(document.body);
      }
      this.observer = new MutationObserver((mutations) => {
        for (let i = 0;i < mutations.length; i++) {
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
          for (let j = 0;j < added.length; j++) {
            const node = added[j];
            if (node.nodeType === Node.ELEMENT_NODE) {
              const el = node;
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
        attributeFilter: ["src", "poster"]
      });
    }
    destroy() {
      this.observer?.disconnect();
      this.observer = null;
      this.styleEl?.remove();
      this.styleEl = null;
      this.buttonsByTweetId.clear();
      this.unresolvedButtons.clear();
    }
    applySettingsToDocument() {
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
    resyncMediaTypeButtons() {
      const settings = this.getSettings();
      this.buttonsByTweetId.clear();
      this.unresolvedButtons.clear();
      const buttons = document.querySelectorAll(".xms-btn");
      for (let i = 0;i < buttons.length; i++) {
        const btn = buttons[i];
        const meta = this.buttonMeta.get(btn);
        const kind = meta?.kind ?? btn.dataset.kind;
        if (!kind || !isMediaKindEnabled(settings, kind)) {
          this.removeButton(btn);
        } else if (meta && btn.isConnected) {
          this.indexButton(btn, meta);
        }
      }
      document.querySelectorAll(".xms-save-all-btn").forEach((el) => el.remove());
      this.processedMedia = new WeakSet;
      this.processedArticles = new WeakSet;
      this.articleVideoCounters = new WeakMap;
      if (document.body)
        this.enqueueRoot(document.body);
    }
    injectStyles() {
      if (this.styleEl)
        return;
      const style = document.createElement("style");
      style.id = "xms-overlay-styles";
      style.textContent = getOverlayStyles();
      (document.head || document.documentElement).appendChild(style);
      this.styleEl = style;
    }
    enqueueRoot(el) {
      if (el.id === "xms-shadow-host" || el.classList?.contains("xms-btn"))
        return;
      this.pendingRoots.add(el);
      if (!this.rafScheduled) {
        this.rafScheduled = true;
        const schedule = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
        schedule(() => this.flushPending());
      }
    }
    flushPending() {
      this.rafScheduled = false;
      if (this.pendingRoots.size === 0)
        return;
      const roots = Array.from(this.pendingRoots);
      this.pendingRoots.clear();
      const settings = this.getSettings();
      for (let i = 0;i < roots.length; i++) {
        const root = roots[i];
        if (!root.isConnected)
          continue;
        if (root.tagName === "VIDEO") {
          this.handleVideoElement(root);
        } else {
          const videos = root.querySelectorAll("video");
          for (let v = 0;v < videos.length; v++) {
            this.handleVideoElement(videos[v]);
          }
        }
        if (root.tagName === "IMG") {
          this.handleImageElement(root);
        } else {
          const imgs = root.querySelectorAll("img");
          for (let k = 0;k < imgs.length; k++) {
            this.handleImageElement(imgs[k]);
          }
        }
        if (root.tagName === "ARTICLE" || root.matches?.('[data-testid="tweet"]')) {
          this.maybeMountSaveAllButton(root);
        } else {
          const articles = root.querySelectorAll('article, [data-testid="tweet"]');
          for (let a = 0;a < articles.length; a++) {
            this.maybeMountSaveAllButton(articles[a]);
          }
        }
        if (settings.directLinks) {
          this.processDirectLinks(root);
        }
      }
    }
    shouldHandleImage(img) {
      const src = img.currentSrc || img.src || "";
      if (!src || src.startsWith("data:") || src.endsWith(".svg"))
        return false;
      if (SKIP_IMAGE_URLS.has(src))
        return false;
      if (img.closest("button"))
        return false;
      if (img.closest('[data-testid="Tweet-User-Avatar"], .x-avatar'))
        return false;
      if (src.includes("/profile_images/") || src.includes("/emoji/"))
        return false;
      if (MEDIA_URL_RE.test(src)) {
        return true;
      }
      return false;
    }
    getNextVideoIndex(article, tweetId) {
      if (!article || !tweetId)
        return 0;
      let map = this.articleVideoCounters.get(article);
      if (!map) {
        map = new Map;
        this.articleVideoCounters.set(article, map);
      }
      const idx = map.get(tweetId) ?? 0;
      map.set(tweetId, idx + 1);
      return idx;
    }
    findExistingButtonForMediaKey(scope, mediaKey) {
      if (!mediaKey)
        return null;
      const btns = scope.querySelectorAll(".xms-btn");
      for (let i = 0;i < btns.length; i++) {
        const meta = this.buttonMeta.get(btns[i]);
        if (meta && meta.mediaKey === mediaKey) {
          return btns[i];
        }
      }
      return null;
    }
    indexButton(btn, meta) {
      if (meta.kind === "banner" || meta.kind === "multi")
        return;
      if (meta.tweetId) {
        let bucket = this.buttonsByTweetId.get(meta.tweetId);
        if (!bucket) {
          bucket = new Set;
          this.buttonsByTweetId.set(meta.tweetId, bucket);
        }
        bucket.add(btn);
        this.unresolvedButtons.delete(btn);
      } else {
        this.unresolvedButtons.add(btn);
      }
    }
    unindexButton(btn, tweetIdHint) {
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
    getPreviewMediaKey(media) {
      if (media.previewMediaKey !== undefined)
        return media.previewMediaKey;
      const key = extractMediaKeyFromUrl(media.previewUrl);
      media.previewMediaKey = key;
      return key;
    }
    getDownloadMediaKey(media) {
      if (media.downloadMediaKey !== undefined)
        return media.downloadMediaKey;
      const key = media.downloadUrl === media.previewUrl ? this.getPreviewMediaKey(media) : extractMediaKeyFromUrl(media.downloadUrl);
      media.downloadMediaKey = key;
      return key;
    }
    findCachedMediaInRecord(record, mediaKey, url) {
      if (!record || record.medias.length === 0)
        return null;
      const key = mediaKey || extractMediaKeyFromUrl(url);
      if (key) {
        for (let i = 0;i < record.medias.length; i++) {
          const m = record.medias[i];
          if (m.mediaId === key || m.mediaKey === key || this.getPreviewMediaKey(m) === key || this.getDownloadMediaKey(m) === key) {
            return m;
          }
        }
      }
      const clean = url ? url.split("?")[0] : "";
      if (clean) {
        for (let i = 0;i < record.medias.length; i++) {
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
    findCachedMedia(tweetId, mediaKey, url, record) {
      if (record) {
        return this.findCachedMediaInRecord(record, mediaKey, url);
      }
      if (!tweetId)
        return null;
      return this.findCachedMediaInRecord(this.cache.peek(tweetId), mediaKey, url);
    }
    hasGifIndicator(video, container) {
      const ownLabel = (video.getAttribute("aria-label") || "").toUpperCase();
      if (/\bGIF\b/.test(ownLabel))
        return true;
      const badge = container.querySelector('[aria-label="GIF"], [data-testid="gifBadge"], [data-testid="GifBadge"]');
      if (badge)
        return true;
      const posterAlt = (container.querySelector("img")?.getAttribute("alt") || "").toUpperCase();
      return /\bGIF\b/.test(posterAlt);
    }
    reconcileButton(btn, meta, record) {
      const cached = this.findCachedMedia(meta.tweetId, meta.mediaKey, meta.url, record);
      if (!cached)
        return;
      const nextKind = cached.type;
      if (nextKind === meta.kind) {
        if (!meta.url && cached.previewUrl)
          meta.url = cached.previewUrl;
        if (!meta.mediaKey && cached.previewUrl) {
          meta.mediaKey = this.getPreviewMediaKey(cached);
        }
        return;
      }
      const rawParent = btn.parentElement;
      if (!rawParent)
        return;
      const container = rawParent.classList.contains("xms-anchor-overlay") ? rawParent.parentElement : rawParent;
      if (!container)
        return;
      const nextMeta = {
        ...meta,
        kind: nextKind,
        url: meta.url || cached.previewUrl,
        mediaKey: meta.mediaKey || this.getPreviewMediaKey(cached),
        videoIndex: nextKind === "photo" ? 0 : meta.videoIndex
      };
      const badge = nextKind === "animated_gif" ? "GIF" : nextKind === "video" ? "MP4" : undefined;
      this.mountButton(container, nextMeta, btn.dataset.state === "saved-before", badge, this.buttonAnchors.get(btn) || null);
    }
    reconcileBucket(tweetId, record) {
      const bucket = this.buttonsByTweetId.get(tweetId);
      if (!bucket || bucket.size === 0)
        return;
      const buttons = Array.from(bucket);
      for (let i = 0;i < buttons.length; i++) {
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
    reconcileUnresolvedButtons(batchById) {
      if (this.unresolvedButtons.size === 0)
        return;
      const buttons = Array.from(this.unresolvedButtons);
      for (let i = 0;i < buttons.length; i++) {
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
        if (!ctx.tweetId)
          continue;
        meta.tweetId = ctx.tweetId;
        if (ctx.author) {
          meta.author = ctx.author;
        }
        this.indexButton(btn, meta);
        const batchRecord = batchById?.get(ctx.tweetId);
        const cachedRecord = this.cache.peek(ctx.tweetId);
        const record = cachedRecord && (!batchRecord || cachedRecord.medias.length > batchRecord.medias.length) ? cachedRecord : batchRecord ?? cachedRecord;
        if (record && record.medias.length > 0) {
          this.reconcileButton(btn, meta, record);
        }
      }
    }
    refreshButtonsFromCache(capturedTweets) {
      if (capturedTweets !== undefined) {
        let batchById;
        if (this.unresolvedButtons.size > 0 && capturedTweets.length > 0) {
          batchById = new Map;
        }
        for (let i = 0;i < capturedTweets.length; i++) {
          const tweet = capturedTweets[i];
          if (!tweet || tweet.medias.length === 0)
            continue;
          if (batchById) {
            const prev = batchById.get(tweet.tweetId);
            if (!prev || tweet.medias.length >= prev.medias.length) {
              batchById.set(tweet.tweetId, tweet);
            }
          }
          if (!this.buttonsByTweetId.has(tweet.tweetId))
            continue;
          const cachedRecord = this.cache.peek(tweet.tweetId);
          const record = cachedRecord && cachedRecord.medias.length > tweet.medias.length ? cachedRecord : tweet;
          this.reconcileBucket(tweet.tweetId, record);
        }
        this.reconcileUnresolvedButtons(batchById);
        return;
      }
      const entries = Array.from(this.buttonsByTweetId.entries());
      for (let i = 0;i < entries.length; i++) {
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
    escapeAnchorContainer(candidate) {
      let anchor = candidate.closest("a");
      while (anchor?.parentElement?.closest("a")) {
        anchor = anchor.parentElement.closest("a");
      }
      if (!anchor) {
        return { container: candidate, insertAfter: null };
      }
      let parent = anchor.parentElement;
      let insertAfter = anchor;
      while (parent && parent !== document.body && parent !== document.documentElement) {
        const cls = typeof parent.className === "string" ? parent.className : "";
        const display = typeof getComputedStyle === "function" ? getComputedStyle(parent).display : "";
        if (cls.includes("contents") || display === "contents") {
          insertAfter = parent;
          parent = parent.parentElement;
          continue;
        }
        break;
      }
      return {
        container: parent || anchor.parentElement || document.body,
        insertAfter
      };
    }
    resolveMountTarget(elem) {
      const tweetPhoto = elem.closest('[data-testid="tweetPhoto"]');
      if (tweetPhoto) {
        const escaped2 = this.escapeAnchorContainer(tweetPhoto);
        return { ...escaped2, mediaBox: tweetPhoto };
      }
      const videoComp = elem.closest('[data-testid="videoComponent"]');
      if (videoComp?.parentElement) {
        const escaped2 = this.escapeAnchorContainer(videoComp.parentElement);
        return { ...escaped2, mediaBox: videoComp.parentElement };
      }
      let node = elem.parentElement;
      let fallback = null;
      for (let depth = 0;node && depth < 8 && node !== document.body; depth++, node = node.parentElement) {
        if (node.tagName === "ARTICLE")
          break;
        const cls = typeof node.className === "string" ? node.className : "";
        if (cls.includes("contents"))
          continue;
        if (cls.includes("relative") && (cls.includes("overflow-hidden") || cls.includes("overflow-clip"))) {
          const escaped2 = this.escapeAnchorContainer(node);
          return { ...escaped2, mediaBox: node };
        }
        if (!fallback && node.tagName !== "A" && !node.closest("a")) {
          fallback = node;
        }
      }
      const mediaAnchor = elem.closest('a[href*="/photo/"], a[href*="/video/"], a[href*="/status/"]');
      if (mediaAnchor && mediaAnchor.contains(elem) && mediaAnchor.querySelector("img, video")) {
        const escaped2 = this.escapeAnchorContainer(mediaAnchor);
        return { ...escaped2, mediaBox: mediaAnchor };
      }
      const raw = fallback || elem.parentElement || elem;
      const escaped = this.escapeAnchorContainer(raw);
      return { ...escaped, mediaBox: raw };
    }
    findMediaContainer(elem) {
      return this.resolveMountTarget(elem).container;
    }
    handleVideoElement(video) {
      if (this.processedMedia.has(video))
        return;
      this.processedMedia.add(video);
      let poster = video.poster || video.getAttribute("poster") || "";
      const sourceEl = video.querySelector("source[src]");
      const directSrc = video.currentSrc || video.getAttribute("src") || sourceEl?.getAttribute("src") || "";
      const ctx = resolveDomTweetContext(video);
      const scope = ctx.tweetElement || video.parentElement || document.body;
      const { container, insertAfter, mediaBox } = this.resolveMountTarget(video);
      let mediaKey = extractMediaKeyFromUrl(poster) || extractMediaKeyFromUrl(directSrc);
      if (!poster && !directSrc) {
        const posterImg = mediaBox.querySelector('img[alt="Video thumbnail"], img[src*="thumb/"], img[src*="/media/"]');
        if (posterImg) {
          poster = posterImg.currentSrc || posterImg.src || posterImg.getAttribute("src") || "";
          mediaKey = extractMediaKeyFromUrl(poster);
        }
      }
      const cached = this.findCachedMedia(ctx.tweetId, mediaKey, poster || directSrc);
      const domSaysGif = poster.includes("tweet_video_thumb") || directSrc.includes("/tweet_video/") || this.hasGifIndicator(video, mediaBox);
      const kind = cached && (cached.type === "video" || cached.type === "animated_gif") ? cached.type : domSaysGif ? "animated_gif" : "video";
      if (!isMediaKindEnabled(this.getSettings(), kind))
        return;
      const existing = this.findExistingButtonForMediaKey(scope, mediaKey);
      if (existing) {
        const meta = this.buttonMeta.get(existing);
        if (meta && (meta.kind === "video" || meta.kind === "animated_gif")) {
          if (meta.kind === kind) {
            if (!meta.url && (poster || directSrc))
              meta.url = poster || directSrc;
            if (!meta.directVideoUrl && directSrc && !directSrc.startsWith("blob:")) {
              meta.directVideoUrl = directSrc;
            }
            return;
          }
          const existingContainer = existing.parentElement;
          if (existingContainer) {
            this.mountButton(existingContainer, {
              ...meta,
              kind,
              url: poster || directSrc || meta.url,
              mediaKey: mediaKey || meta.mediaKey,
              directVideoUrl: directSrc && !directSrc.startsWith("blob:") ? directSrc : meta.directVideoUrl
            }, existing.dataset.state === "saved-before", kind === "animated_gif" ? "GIF" : "MP4", this.buttonAnchors.get(existing) || null);
            return;
          }
        }
        this.unindexButton(existing);
        existing.remove();
      }
      const videoIndex = this.getNextVideoIndex(ctx.tweetElement, ctx.tweetId);
      const historyKey = videoIndex > 0 && ctx.tweetId ? `${ctx.tweetId}-${videoIndex}` : ctx.tweetId || mediaKey || "";
      const alreadySaved = this.history.hasVideo(historyKey, ctx.tweetId || undefined, this.getSettings().historyMode);
      this.mountButton(container, {
        kind,
        url: poster || directSrc,
        mediaKey,
        tweetId: ctx.tweetId,
        author: ctx.author,
        videoIndex,
        photoIndex: videoIndex + 1,
        directVideoUrl: directSrc && !directSrc.startsWith("blob:") ? directSrc : null
      }, alreadySaved, kind === "animated_gif" ? "GIF" : "MP4", insertAfter);
    }
    handleImageElement(img) {
      if (this.processedMedia.has(img))
        return;
      if (!this.shouldHandleImage(img))
        return;
      this.processedMedia.add(img);
      const src = img.currentSrc || img.src;
      const mediaKey = extractMediaKeyFromUrl(src);
      const ctx = resolveDomTweetContext(img);
      const { container, insertAfter, mediaBox } = this.resolveMountTarget(img);
      if (mediaBox.querySelector("video")) {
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
      const isMultiMediaThumb = isThumbTile && Boolean(mediaBox.querySelector("svg"));
      let photoIndex = 1;
      if (ctx.tweetElement && !isBanner && !isThumbTile) {
        const existingPhotos = ctx.tweetElement.querySelectorAll('.xms-btn[data-kind="photo"]');
        photoIndex = existingPhotos.length + 1;
      }
      let kind = "photo";
      let badge;
      let alreadySaved = false;
      if (isBanner) {
        kind = "banner";
        badge = "BG";
        alreadySaved = mediaKey ? this.history.hasImage(mediaKey, ctx.tweetId || undefined, this.getSettings().historyMode) : false;
      } else if (isMultiMediaThumb) {
        kind = "multi";
        badge = "ALL";
        alreadySaved = mediaKey ? this.history.hasImage(mediaKey, ctx.tweetId || undefined, this.getSettings().historyMode) : false;
      } else if (cachedMedia && (cachedMedia.type === "video" || cachedMedia.type === "animated_gif")) {
        kind = cachedMedia.type;
        badge = kind === "animated_gif" ? "GIF" : "MP4";
        alreadySaved = this.history.hasVideo(ctx.tweetId || mediaKey || "", ctx.tweetId || undefined, this.getSettings().historyMode);
      } else if (isVideoThumb) {
        const isGif = src.includes("tweet_video_thumb");
        kind = isGif ? "animated_gif" : "video";
        badge = isGif ? "GIF" : "MP4";
        alreadySaved = this.history.hasVideo(ctx.tweetId || mediaKey || "", ctx.tweetId || undefined, this.getSettings().historyMode);
      } else {
        kind = "photo";
        alreadySaved = mediaKey ? this.history.hasImage(mediaKey, ctx.tweetId || undefined, this.getSettings().historyMode) : false;
      }
      if (!isMediaKindEnabled(this.getSettings(), kind))
        return;
      this.mountButton(container, {
        kind,
        url: src,
        mediaKey,
        tweetId: ctx.tweetId,
        author: ctx.author,
        videoIndex: 0,
        photoIndex,
        directVideoUrl: null
      }, alreadySaved, badge, insertAfter);
    }
    removeButton(btn) {
      this.unindexButton(btn);
      const anchor = this.buttonAnchors.get(btn);
      if (anchor) {
        if (this.anchorButtons.get(anchor) === btn) {
          this.anchorButtons.delete(anchor);
        }
        this.buttonAnchors.delete(btn);
      }
      const parent = btn.parentElement;
      btn.remove();
      if (parent && parent.classList.contains("xms-anchor-overlay")) {
        this.overlayObservers.get(parent)?.disconnect();
        this.overlayObservers.delete(parent);
        parent.remove();
      }
    }
    syncAnchorOverlayRect(overlay, anchor) {
      overlay.style.top = `${anchor.offsetTop}px`;
      overlay.style.left = `${anchor.offsetLeft}px`;
      overlay.style.width = `${anchor.offsetWidth}px`;
      overlay.style.height = `${anchor.offsetHeight}px`;
    }
    createAnchorOverlay(anchor) {
      const overlay = document.createElement("div");
      overlay.className = "xms-anchor-overlay";
      this.syncAnchorOverlayRect(overlay, anchor);
      if (typeof ResizeObserver === "function") {
        const ro = new ResizeObserver(() => {
          if (!overlay.isConnected || !anchor.isConnected) {
            ro.disconnect();
            return;
          }
          this.syncAnchorOverlayRect(overlay, anchor);
        });
        ro.observe(anchor);
        if (anchor.parentElement)
          ro.observe(anchor.parentElement);
        this.overlayObservers.set(overlay, ro);
      }
      return overlay;
    }
    mountButton(rawContainer, meta, alreadySaved, badgeText, rawInsertAfter = null) {
      if (!isMediaKindEnabled(this.getSettings(), meta.kind))
        return null;
      const safeTarget = rawContainer.closest("a") ? this.escapeAnchorContainer(rawContainer) : { container: rawContainer, insertAfter: rawInsertAfter };
      const container = safeTarget.container;
      const insertAfter = safeTarget.insertAfter;
      container.dataset.xmsWrapper = "true";
      if (insertAfter && typeof getComputedStyle === "function") {
        const style = getComputedStyle(container);
        if (style.position === "static" && style.display !== "contents") {
          container.dataset.xmsAnchorParent = "true";
        }
      }
      let prevBtn = null;
      if (insertAfter) {
        const tracked = this.anchorButtons.get(insertAfter);
        if (tracked && tracked.isConnected && (tracked.parentElement === container || tracked.parentElement?.parentElement === container)) {
          prevBtn = tracked;
        }
      }
      if (!prevBtn && meta.mediaKey) {
        const directBtns = container.querySelectorAll(":scope > .xms-btn, :scope > .xms-anchor-overlay > .xms-btn");
        for (let i = 0;i < directBtns.length; i++) {
          if (this.buttonMeta.get(directBtns[i])?.mediaKey === meta.mediaKey) {
            prevBtn = directBtns[i];
            break;
          }
        }
      }
      if (!prevBtn && !insertAfter) {
        prevBtn = container.querySelector(":scope > .xms-btn");
      }
      if (prevBtn) {
        const prevMeta = this.buttonMeta.get(prevBtn);
        if (prevMeta && prevMeta.mediaKey === meta.mediaKey && prevMeta.kind === meta.kind) {
          return prevBtn;
        }
        this.removeButton(prevBtn);
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = badgeText ? "xms-btn xms-has-badge" : "xms-btn";
      btn.dataset.kind = meta.kind;
      const initialState = alreadySaved ? "saved-before" : "idle";
      btn.innerHTML = `
      <span class="xms-btn-icon">${alreadySaved ? ICONS.historyCheck : meta.kind === "multi" ? ICONS.layers : ICONS.download}</span>
      ${badgeText ? `<span class="xms-btn-badge">${badgeText}</span>` : ""}
    `;
      btn.style.setProperty("--xms-progress", "0");
      this.buttonMeta.set(btn, meta);
      this.setButtonState(btn, initialState, 0);
      this.indexButton(btn, meta);
      if (insertAfter && insertAfter.parentElement === container) {
        const hasMultipleAnchors = container.querySelectorAll(":scope > a").length > 1;
        if (hasMultipleAnchors) {
          const overlay = this.createAnchorOverlay(insertAfter);
          overlay.appendChild(btn);
          insertAfter.insertAdjacentElement("afterend", overlay);
        } else {
          insertAfter.insertAdjacentElement("afterend", btn);
        }
        this.anchorButtons.set(insertAfter, btn);
        this.buttonAnchors.set(btn, insertAfter);
      } else {
        container.appendChild(btn);
      }
      return btn;
    }
    buildSaveAllButton(share, label) {
      const btn = share ? share.cloneNode(true) : document.createElement("button");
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
        if (name === "class" || name === "type")
          continue;
        btn.removeAttribute(name);
      }
      btn.title = label;
      btn.setAttribute("aria-label", label);
      const pill = btn.querySelector(".x-engagement-pill") || btn.querySelector(":scope > span");
      if (pill) {
        pill.innerHTML = ICONS.downloadBar;
      } else {
        btn.innerHTML = `<span class="xms-save-all-icon">${ICONS.downloadBar}</span>`;
      }
      return btn;
    }
    maybeMountSaveAllButton(article) {
      if (this.processedArticles.has(article))
        return;
      if (article.closest('[data-slot="embedded-tweet-frame"]'))
        return;
      const ownMediaBtns = Array.from(article.querySelectorAll(".xms-btn")).filter((b) => {
        const quoteOwner = b.closest('[data-slot="embedded-tweet-frame"]');
        return !quoteOwner || !article.contains(quoteOwner);
      });
      if (ownMediaBtns.length < 2)
        return;
      const share = article.querySelector('[data-engagement-action="share"]');
      const actionBar = share?.parentElement || article.querySelector('[role="group"]:last-of-type');
      if (!actionBar || actionBar.querySelector(".xms-save-all-btn"))
        return;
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
    resolveButtonLabel(btn, state, clampedPercent, tooltip) {
      const locale = resolveLocale(this.getSettings().locale);
      const meta = this.buttonMeta.get(btn);
      const kind = meta?.kind ?? btn.dataset.kind;
      switch (state) {
        case "queued":
          return t(locale, "btnQueued");
        case "downloading": {
          const base = t(locale, "btnDownloading");
          if (tooltip)
            return `${base} (${tooltip})`;
          if (clampedPercent > 0)
            return `${base} (${Math.round(clampedPercent)}%)`;
          return base;
        }
        case "saved-now":
          return t(locale, "btnDownloadedNow");
        case "saved-before":
          return t(locale, "btnDownloadedBefore");
        case "warning":
          return tooltip || t(locale, "btnDownloadWarning");
        case "error":
          return t(locale, "btnDownloadError");
        case "idle":
        default: {
          const key = kind === "multi" ? "btnDownloadAll" : kind === "animated_gif" ? "btnDownloadGif" : kind === "video" ? "btnDownloadVideo" : "btnDownloadImage";
          return t(locale, key);
        }
      }
    }
    setButtonState(btn, state, progressPercent, tooltip) {
      btn.dataset.state = state;
      const isBusy = state === "queued" || state === "downloading";
      btn.setAttribute("aria-busy", isBusy ? "true" : "false");
      btn.setAttribute("aria-disabled", isBusy ? "true" : "false");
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
      const ariaLabel = this.resolveButtonLabel(btn, state, clamped, tooltip);
      btn.setAttribute("aria-label", ariaLabel);
      btn.title = tooltip || ariaLabel;
    }
    bindDelegatedEvents() {
      document.addEventListener("click", (ev) => {
        const target = ev.target;
        if (!target)
          return;
        const mediaBtn = target.closest(".xms-btn");
        if (mediaBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          if (ev.shiftKey && this.getSettings().shiftClickCopiesUrl) {
            this.handleCopyDirectUrl(mediaBtn);
          } else {
            this.handleMediaButtonClick(mediaBtn);
          }
          return;
        }
        const saveAllBtn = target.closest(".xms-save-all-btn");
        if (saveAllBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          this.handleSaveAllClick(saveAllBtn);
        }
      }, true);
      document.addEventListener("contextmenu", (ev) => {
        if (!this.getSettings().rightClickCopiesUrl)
          return;
        const target = ev.target;
        const mediaBtn = target?.closest(".xms-btn");
        if (!mediaBtn)
          return;
        ev.preventDefault();
        ev.stopPropagation();
        this.handleCopyDirectUrl(mediaBtn);
      }, true);
      document.addEventListener("keydown", (ev) => {
        const target = ev.target;
        const mediaBtn = target?.closest(".xms-btn");
        if (!mediaBtn)
          return;
        const isShiftActivate = ev.shiftKey && !ev.altKey && !ev.ctrlKey && !ev.metaKey && (ev.key === "Enter" || ev.key === " ");
        const isContextKey = ev.key === "ContextMenu" || ev.shiftKey && !ev.altKey && !ev.ctrlKey && !ev.metaKey && ev.key === "F10";
        if (isShiftActivate && this.getSettings().shiftClickCopiesUrl) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          this.handleCopyDirectUrl(mediaBtn);
          return;
        }
        if (isContextKey && this.getSettings().rightClickCopiesUrl) {
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
          this.handleCopyDirectUrl(mediaBtn);
        }
      }, true);
      window.addEventListener("keydown", (ev) => {
        if (!matchesLightboxShortcut(ev, this.getSettings().lightboxShortcut))
          return;
        if (isEditableEventTarget(ev))
          return;
        if (!/\/status\/\d+\/(photo|video)\/\d+/.test(location.pathname))
          return;
        const dialogBtn = document.querySelector('[role="dialog"] .xms-btn') || document.querySelector(".xms-btn");
        if (dialogBtn) {
          ev.preventDefault();
          this.handleMediaButtonClick(dialogBtn);
        }
      });
    }
    async handleCopyDirectUrl(btn) {
      const meta = this.buttonMeta.get(btn);
      if (!meta)
        return;
      const locale = resolveLocale(this.getSettings().locale);
      try {
        const directUrl = await this.downloader.resolveDirectUrl({
          kind: meta.kind === "multi" ? "photo" : meta.kind,
          tweetId: meta.tweetId,
          url: meta.url,
          videoIndex: meta.videoIndex
        });
        const ok = await this.compat.copyText(directUrl);
        this.ui.showToast({
          id: "xms-copy",
          kind: ok ? "success" : "error",
          title: t(locale, ok ? "toastCopied" : "toastCopyFailed")
        });
      } catch (err) {
        this.ui.showToast({
          id: "xms-copy",
          kind: "error",
          title: t(locale, "toastCopyFailed")
        });
      }
    }
    async handleMediaButtonClick(btn) {
      const meta = this.buttonMeta.get(btn);
      if (!meta)
        return;
      if (btn.dataset.state === "downloading" || btn.dataset.state === "queued")
        return;
      const locale = resolveLocale(this.getSettings().locale);
      if (!meta.tweetId || !meta.author) {
        const hadTweetId = Boolean(meta.tweetId);
        const freshCtx = resolveDomTweetContext(btn);
        if (freshCtx.tweetId)
          meta.tweetId = freshCtx.tweetId;
        if (freshCtx.author)
          meta.author = freshCtx.author;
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
            }
          });
        } else {
          const cachedTweet = meta.tweetId ? this.cache.get(meta.tweetId) : undefined;
          const matchedPhoto = cachedTweet?.medias.find((m) => this.getPreviewMediaKey(m) === meta.mediaKey || this.getDownloadMediaKey(m) === meta.mediaKey);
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
            }
          });
        }
        if (outcome.isSample) {
          this.setButtonState(btn, "warning", 100, t(locale, "toastSampleFallback"));
          this.ui.showToast({
            id: "xms-sample",
            kind: "warning",
            title: t(locale, "toastSampleFallback")
          });
        } else {
          this.setButtonState(btn, "saved-now", 100, t(locale, "btnDownloadedNow"));
          this.ui.showToast({
            id: "xms-saved",
            kind: "success",
            title: t(locale, "toastSaved")
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.setButtonState(btn, "error", 0, msg);
        this.ui.showToast({
          id: "xms-error",
          kind: "error",
          title: t(locale, "toastDownloadFailed"),
          retry: () => void this.handleMediaButtonClick(btn)
        });
      }
    }
    async handleMultiMediaThumbClick(btn, meta) {
      const locale = resolveLocale(this.getSettings().locale);
      const toastId = `batch-${meta.tweetId || Date.now()}`;
      this.setButtonState(btn, "downloading", 10);
      this.ui.showToast({
        id: toastId,
        kind: "progress",
        title: "0/1"
      });
      try {
        const res = await this.downloader.downloadAllFromTweet(meta.tweetId || "", meta.author, [meta.url], (done, total) => {
          const pct = Math.round(done / total * 100);
          this.setButtonState(btn, "downloading", pct, `${done}/${total}`);
          this.ui.showToast({
            id: toastId,
            kind: "progress",
            title: `${done}/${total}`
          });
        });
        this.setButtonState(btn, res.failed > 0 ? "warning" : "saved-now", 100);
        this.ui.showToast({
          id: toastId,
          kind: res.failed > 0 ? "warning" : "success",
          title: res.failed > 0 ? `${res.succeeded}/${res.total}` : t(locale, "toastSaved")
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.setButtonState(btn, "error", 0, msg);
        this.ui.showToast({
          id: toastId,
          kind: "error",
          title: t(locale, "toastDownloadFailed"),
          retry: () => void this.handleMultiMediaThumbClick(btn, meta)
        });
      }
    }
    async handleSaveAllClick(saveAllBtn) {
      if (saveAllBtn.dataset.state === "downloading")
        return;
      const article = saveAllBtn.closest('article, [data-testid="tweet"]');
      if (!article)
        return;
      const locale = resolveLocale(this.getSettings().locale);
      const ctx = resolveDomTweetContext(saveAllBtn);
      const ownMediaBtns = Array.from(article.querySelectorAll(".xms-btn")).filter((b) => {
        const q = b.closest('[data-slot="embedded-tweet-frame"]');
        return !q || !article.contains(q);
      });
      const hasVideoInDom = ownMediaBtns.some((b) => b.dataset.kind === "video" || b.dataset.kind === "animated_gif");
      const ownPhotos = ownMediaBtns.map((b) => this.buttonMeta.get(b)?.url).filter((u) => Boolean(u));
      const toastId = `saveall-${ctx.tweetId || Date.now()}`;
      saveAllBtn.dataset.state = "downloading";
      this.ui.showToast({
        id: toastId,
        kind: "progress",
        title: `0/${ownMediaBtns.length}`
      });
      try {
        const res = await this.downloader.downloadAllFromTweet(ctx.tweetId || "", ctx.author, ownPhotos, (done, total) => {
          this.ui.showToast({
            id: toastId,
            kind: "progress",
            title: `${done}/${total}`
          });
        }, { skipNetworkIfPhotosPresent: !hasVideoInDom });
        saveAllBtn.dataset.state = "saved-now";
        this.ui.showToast({
          id: toastId,
          kind: res.failed > 0 ? "warning" : "success",
          title: res.failed > 0 ? `${res.succeeded}/${res.total}` : t(locale, "toastSaved")
        });
      } catch (err) {
        saveAllBtn.dataset.state = "idle";
        this.ui.showToast({
          id: toastId,
          kind: "error",
          title: t(locale, "toastDownloadFailed")
        });
      }
    }
    processDirectLinks(root) {
      const anchors = root.querySelectorAll('a[href^="https://t.co/"]');
      for (let i = 0;i < anchors.length; i++) {
        const a = anchors[i];
        if (this.processedLinks.has(a))
          continue;
        this.processedLinks.add(a);
        const text = (a.textContent || "").trim();
        if (!text || text.endsWith("…") || text.includes(" "))
          continue;
        const cleanUrl = /^https?:\/\//i.test(text) ? text : `https://${text}`;
        try {
          const parsed = new URL(cleanUrl);
          if (parsed.hostname.includes(".")) {
            a.dataset.xmsOrigHref = a.href;
            a.href = parsed.toString();
            a.rel = "nofollow noopener noreferrer";
          }
        } catch {}
      }
    }
    cleanDocumentTitle() {
      if (!/\/status\/\d+/.test(location.pathname))
        return;
      const raw = document.title;
      if (!raw || raw === this.lastCleanedTitle)
        return;
      const cleaned = raw.replace(/\s+on X:\s+/i, ": ").replace(/\s*\/\s*X$/, "").trim();
      if (cleaned && cleaned !== raw) {
        document.title = cleaned;
        this.lastCleanedTitle = cleaned;
      }
    }
  }

  // src/filename.ts
  var WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  function pad2(n) {
    return String(n).padStart(2, "0");
  }
  function formatDateParts(input, timezone = "utc") {
    let d = input instanceof Date ? input : input != null ? new Date(input) : new Date;
    if (Number.isNaN(d.getTime())) {
      d = new Date;
    }
    const useUtc = timezone === "utc";
    const year = useUtc ? d.getUTCFullYear() : d.getFullYear();
    const month = pad2((useUtc ? d.getUTCMonth() : d.getMonth()) + 1);
    const day = pad2(useUtc ? d.getUTCDate() : d.getDate());
    const hour = pad2(useUtc ? d.getUTCHours() : d.getHours());
    const minute = pad2(useUtc ? d.getUTCMinutes() : d.getMinutes());
    const second = pad2(useUtc ? d.getUTCSeconds() : d.getSeconds());
    return {
      date: `${year}.${month}.${day}`,
      dateCompact: `${year}${month}${day}`,
      time: `${hour}${minute}${second}`,
      timestamp: String(Math.floor(d.getTime() / 1000))
    };
  }
  function extensionFromMimeOrUrl(mimeType, url) {
    if (mimeType) {
      const clean = mimeType.split(";")[0].trim().toLowerCase();
      const map = {
        "image/jpeg": "jpg",
        "image/jpg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
        "image/avif": "avif",
        "video/mp4": "mp4",
        "video/webm": "webm",
        "video/quicktime": "mov"
      };
      if (map[clean])
        return map[clean];
      const slash = clean.indexOf("/");
      if (slash !== -1 && clean.length > slash + 1) {
        return clean.slice(slash + 1).replace(/[^a-z0-9]/g, "") || "bin";
      }
    }
    if (url) {
      try {
        const u = new URL(url);
        const formatParam = u.searchParams.get("format");
        if (formatParam) {
          return formatParam.toLowerCase() === "jpeg" ? "jpg" : formatParam.toLowerCase();
        }
        const match = u.pathname.match(/\.([a-z0-9]{2,5})$/i);
        if (match) {
          const ext = match[1].toLowerCase();
          return ext === "jpeg" ? "jpg" : ext;
        }
      } catch {}
    }
    return "bin";
  }
  function extractMediaNameFromUrl(url) {
    try {
      const u = new URL(url);
      const seg = u.pathname.split("/").filter(Boolean).pop() || "media";
      return seg.replace(/\.[a-z0-9]{2,5}$/i, "") || "media";
    } catch {
      return "media";
    }
  }
  function sanitizeFilename(raw, maxLength = 180) {
    let cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/[<>:"/\\|?*]/g, "_").replace(/\s+/g, " ").trim();
    const lastDot = cleaned.lastIndexOf(".");
    let stem = lastDot > 0 ? cleaned.slice(0, lastDot) : cleaned;
    const ext = lastDot > 0 ? cleaned.slice(lastDot) : "";
    stem = stem.replace(/[. ]+$/g, "").trim() || "x_media";
    if (WINDOWS_RESERVED.test(stem)) {
      stem = `_${stem}`;
    }
    const maxStemLen = Math.max(24, maxLength - ext.length);
    if (stem.length > maxStemLen) {
      stem = stem.slice(0, maxStemLen).replace(/[. ]+$/g, "");
    }
    return `${stem}${ext}`;
  }
  function renderFilename(template, ctx) {
    const { date, dateCompact, time, timestamp } = formatDateParts(ctx.date, ctx.timezone ?? "utc");
    const typeTag = ctx.type === "animated_gif" ? "gif" : ctx.type === "video" ? "vid" : ctx.type === "banner" ? "bg" : "img";
    const replacements = {
      site: ctx.site || "x",
      author: (ctx.author || "unknown").replace(/^@/, ""),
      authorName: ctx.authorName || ctx.author || "unknown",
      authorId: ctx.authorId || "unknown",
      tweetId: ctx.tweetId || "0",
      mediaId: ctx.mediaId || ctx.mediaName || "0",
      mediaName: ctx.mediaName || "media",
      index: String(ctx.index ?? 1),
      type: typeTag,
      date,
      dateCompact,
      time,
      timestamp,
      width: ctx.width ? String(ctx.width) : "",
      height: ctx.height ? String(ctx.height) : "",
      sample: ctx.isSample ? "[sample]" : "",
      ext: (ctx.ext || "jpg").replace(/^\./, "")
    };
    const rendered = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
      return key in replacements ? replacements[key] : match;
    });
    return sanitizeFilename(rendered);
  }

  // src/image-transcode.ts
  var JPEG_QUALITY = 0.92;
  var WEBP_QUALITY = 0.92;
  function sniffImageExtFromBytes(bytes) {
    if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
      return "jpg";
    }
    if (bytes.length >= 8 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10) {
      return "png";
    }
    if (bytes.length >= 12 && bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 && bytes[8] === 87 && bytes[9] === 69 && bytes[10] === 66 && bytes[11] === 80) {
      return "webp";
    }
    if (bytes.length >= 6 && bytes[0] === 71 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 56 && (bytes[4] === 55 || bytes[4] === 57) && bytes[5] === 97) {
      return "gif";
    }
    if (bytes.length >= 12 && bytes[4] === 102 && bytes[5] === 116 && bytes[6] === 121 && bytes[7] === 112) {
      const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
      if (brand === "avif" || brand === "avis")
        return "avif";
    }
    return "bin";
  }
  async function sniffImageExtFromBlob(blob) {
    const buf = await blob.slice(0, 16).arrayBuffer();
    return sniffImageExtFromBytes(new Uint8Array(buf));
  }
  function needsImageTranscode(currentExt, pref) {
    if (pref !== "jpg" && pref !== "webp")
      return false;
    const normalized = currentExt === "jpeg" ? "jpg" : currentExt;
    return normalized !== pref;
  }
  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((out) => {
        if (!out || out.size === 0) {
          reject(new Error(`canvas.toBlob returned empty ${mime}`));
          return;
        }
        resolve(out);
      }, mime, quality);
    });
  }
  function decodeViaImageElement(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image;
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("image decode failed"));
      };
      img.src = url;
    });
  }
  async function transcodeImageBlob(blob, target) {
    const mime = target === "jpg" ? "image/jpeg" : "image/webp";
    const quality = target === "jpg" ? JPEG_QUALITY : WEBP_QUALITY;
    let width = 0;
    let height = 0;
    let bitmap = null;
    let img = null;
    if (typeof createImageBitmap === "function") {
      bitmap = await createImageBitmap(blob);
      width = bitmap.width;
      height = bitmap.height;
    } else {
      img = await decodeViaImageElement(blob);
      width = img.naturalWidth;
      height = img.naturalHeight;
    }
    if (!width || !height) {
      bitmap?.close();
      throw new Error("invalid image dimensions");
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: target !== "jpg" });
    if (!ctx) {
      bitmap?.close();
      throw new Error("canvas 2d unavailable");
    }
    if (target === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(bitmap ?? img, 0, 0);
    bitmap?.close();
    const out = await canvasToBlob(canvas, mime, quality);
    return { blob: out, ext: target };
  }

  // src/downloader.ts
  class ConcurrentQueue {
    maxConcurrency;
    activeCount = 0;
    pending = [];
    listeners = new Set;
    constructor(maxConcurrency = 3) {
      this.maxConcurrency = Math.max(1, Math.min(6, maxConcurrency));
    }
    setMaxConcurrency(n) {
      this.maxConcurrency = Math.max(1, Math.min(6, Math.round(n)));
      this.drain();
    }
    onChange(cb) {
      this.listeners.add(cb);
      return () => this.listeners.delete(cb);
    }
    notify() {
      for (const cb of this.listeners) {
        try {
          cb(this.activeCount, this.pending.length);
        } catch {}
      }
    }
    enqueue(task) {
      return new Promise((resolve, reject) => {
        const run = () => {
          this.activeCount++;
          this.notify();
          task().then(resolve, reject).finally(() => {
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
    drain() {
      while (this.activeCount < this.maxConcurrency && this.pending.length > 0) {
        const next = this.pending.shift();
        if (next)
          next();
      }
    }
    get active() {
      return this.activeCount;
    }
    get queued() {
      return this.pending.length;
    }
  }
  async function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  class DownloadService {
    queue;
    compat;
    history;
    resolver;
    getSettings;
    constructor(compat, history, resolver, getSettings) {
      this.compat = compat;
      this.history = history;
      this.resolver = resolver;
      this.getSettings = getSettings;
      this.queue = new ConcurrentQueue(getSettings().maxConcurrency);
    }
    async fetchWithRetry(url, onProgress, retries = 2) {
      const engine = this.getSettings().downloadEngine;
      let lastError;
      for (let attempt = 0;attempt <= retries; attempt++) {
        try {
          const res = await this.compat.fetchBinary(url, engine, onProgress);
          if (!res.blob || res.blob.size === 0) {
            throw new Error(`Empty response body for ${url}`);
          }
          return res;
        } catch (err) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          if (/HTTP 4(03|04|10)\b/.test(msg) || attempt === retries) {
            throw err;
          }
          await sleep(350 * (attempt + 1));
        }
      }
      throw lastError instanceof Error ? lastError : new Error(String(lastError));
    }
    async downloadPhoto(req) {
      return this.queue.enqueue(async () => {
        const settings = this.getSettings();
        const candidates = buildPhotoFallbackChain(req.url, settings.imageFormat);
        const wantsTranscode = settings.imageFormat === "jpg" || settings.imageFormat === "webp";
        let lastError = null;
        for (const candidate of candidates) {
          try {
            if (settings.downloadEngine === "gm_download" && this.compat.hasGmDownload && !wantsTranscode) {
              const mediaName2 = extractMediaNameFromUrl(candidate.url);
              const ext2 = extensionFromMimeOrUrl(null, candidate.url);
              const filename2 = renderFilename(settings.filenameTemplate, {
                site: "x",
                author: req.author,
                authorName: req.authorName,
                authorId: req.authorId,
                tweetId: req.tweetId,
                mediaId: req.mediaId || mediaName2,
                mediaName: mediaName2,
                index: req.index ?? 1,
                type: req.kind,
                date: req.createdAt || new Date,
                timezone: settings.dateTimezone,
                width: req.width,
                height: req.height,
                isSample: candidate.isSample,
                ext: ext2
              });
              await this.compat.saveViaGmDownload(candidate.url, filename2, settings.gmDownloadSaveAs, req.onProgress);
              const key2 = extractMediaKeyFromUrl(candidate.url) || mediaName2;
              if (!candidate.isSample) {
                this.history.markImage(key2, req.tweetId);
              }
              return {
                filename: filename2,
                finalUrl: candidate.url,
                isSample: candidate.isSample,
                bytes: 0
              };
            }
            const result = await this.fetchWithRetry(candidate.url, req.onProgress, 1);
            const mediaName = extractMediaNameFromUrl(candidate.url);
            const sniffed = await sniffImageExtFromBlob(result.blob);
            let blob = result.blob;
            let ext = sniffed !== "bin" ? sniffed : extensionFromMimeOrUrl(result.contentType, candidate.url);
            if ((settings.imageFormat === "jpg" || settings.imageFormat === "webp") && needsImageTranscode(ext, settings.imageFormat)) {
              try {
                const converted = await transcodeImageBlob(blob, settings.imageFormat);
                blob = converted.blob;
                ext = converted.ext;
              } catch {}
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
              date: result.lastModified || req.createdAt || new Date,
              timezone: settings.dateTimezone,
              width: req.width,
              height: req.height,
              isSample: candidate.isSample,
              ext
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
              bytes: blob.size
            };
          } catch (err) {
            lastError = err;
          }
        }
        throw lastError instanceof Error ? lastError : new Error("All photo fallback URLs failed");
      });
    }
    async resolveAndDownloadVideo(params) {
      const settings = this.getSettings();
      let mediaUrl = null;
      let author = params.authorHint || "unknown";
      let authorName;
      let authorId;
      let mediaKind = "video";
      let mediaId;
      let index = (params.videoIndex ?? 0) + 1;
      let createdAt;
      let resolvedTweetId = params.tweetId;
      const gifMp4 = deriveGifMp4Url(params.posterUrl);
      if (gifMp4) {
        mediaUrl = gifMp4;
        mediaKind = "animated_gif";
      }
      if (!mediaUrl && params.tweetId) {
        const record = await this.resolver.resolveTweet(params.tweetId, {
          enableSyndicationFallback: settings.enableSyndicationFallback
        });
        if (record) {
          const matched = this.resolver.matchMediaInRecord(record, params.posterUrl, params.videoIndex ?? 0);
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
      if (!mediaUrl && params.directVideoUrl && /^https?:\/\//i.test(params.directVideoUrl)) {
        mediaUrl = params.directVideoUrl;
      }
      if (!mediaUrl) {
        throw new Error("Unable to resolve video stream URL (tweet may be protected, deleted, or not yet loaded).");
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
        onProgress: params.onProgress
      });
    }
    async downloadVideoDirect(req) {
      return this.queue.enqueue(async () => {
        const settings = this.getSettings();
        const mediaName = extractMediaNameFromUrl(req.url);
        const historyKey = req.typeIndex && req.typeIndex > 0 ? `${req.tweetId}-${req.typeIndex}` : req.tweetId;
        if (settings.downloadEngine === "gm_download" && this.compat.hasGmDownload) {
          const ext2 = extensionFromMimeOrUrl("video/mp4", req.url);
          const filename2 = renderFilename(settings.filenameTemplate, {
            site: "x",
            author: req.author,
            authorName: req.authorName,
            authorId: req.authorId,
            tweetId: req.tweetId,
            mediaId: req.mediaId || mediaName,
            mediaName,
            index: req.index ?? 1,
            type: req.kind,
            date: req.createdAt || new Date,
            timezone: settings.dateTimezone,
            ext: ext2
          });
          await this.compat.saveViaGmDownload(req.url, filename2, settings.gmDownloadSaveAs, req.onProgress);
          this.history.markVideo(historyKey, req.tweetId);
          return { filename: filename2, finalUrl: req.url, isSample: false, bytes: 0 };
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
          date: result.lastModified || req.createdAt || new Date,
          timezone: settings.dateTimezone,
          ext
        });
        this.compat.saveBlobToDisk(result.blob, filename, req.url);
        this.history.markVideo(historyKey, req.tweetId);
        return {
          filename,
          finalUrl: req.url,
          isSample: false,
          bytes: result.blob.size
        };
      });
    }
    async resolveDirectUrl(params) {
      const settings = this.getSettings();
      if (params.kind === "photo" || params.kind === "banner") {
        const chain = buildPhotoFallbackChain(params.url, settings.imageFormat);
        return chain[0]?.url || params.url;
      }
      const gifMp4 = deriveGifMp4Url(params.url);
      if (gifMp4)
        return gifMp4;
      if (params.tweetId) {
        const record = await this.resolver.resolveTweet(params.tweetId, {
          enableSyndicationFallback: settings.enableSyndicationFallback
        });
        if (record) {
          const matched = this.resolver.matchMediaInRecord(record, params.url, params.videoIndex ?? 0);
          if (matched) {
            const best = selectVideoVariant(matched.variants, settings.videoQuality);
            return best?.url || matched.downloadUrl;
          }
        }
      }
      return params.url;
    }
    async downloadAllFromTweet(tweetId, authorHint, domFallbackPhotos, onItemDone, options) {
      const settings = this.getSettings();
      let record = null;
      if (tweetId) {
        if (options?.skipNetworkIfPhotosPresent && domFallbackPhotos && domFallbackPhotos.length > 0) {
          record = this.resolver.getCachedTweet(tweetId) ?? null;
        } else {
          record = await this.resolver.resolveTweet(tweetId, {
            enableSyndicationFallback: settings.enableSyndicationFallback
          });
        }
      }
      const items = [];
      if (record && record.medias.length > 0) {
        for (const item of record.medias) {
          if (!isMediaKindEnabled(settings, item.type))
            continue;
          items.push(() => this.downloadMediaItem(record, item));
        }
      } else if (domFallbackPhotos && domFallbackPhotos.length > 0) {
        domFallbackPhotos.forEach((photoUrl, idx) => {
          items.push(() => this.downloadPhoto({
            kind: "photo",
            tweetId: tweetId || "0",
            author: authorHint || "unknown",
            url: photoUrl,
            index: idx + 1
          }));
        });
      }
      if (items.length === 0) {
        throw new Error("No downloadable media found for this post.");
      }
      let completed = 0;
      let succeeded = 0;
      let failed = 0;
      await Promise.all(items.map((fn) => fn().then(() => {
        succeeded++;
      }).catch(() => {
        failed++;
      }).finally(() => {
        completed++;
        onItemDone?.(completed, items.length);
      })));
      return { succeeded, failed, total: items.length };
    }
    downloadMediaItem(record, item) {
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
          height: item.height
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
        height: item.height
      });
    }
  }

  // src/history.ts
  class HistoryManager {
    images = new Set;
    videos = new Set;
    tweets = new Set;
    dirty = false;
    flushTimer = null;
    initialized = false;
    storage;
    constructor(storage) {
      this.storage = storage;
    }
    async init() {
      if (this.initialized)
        return;
      this.initialized = true;
      const saved = await this.storage.getValue(STORAGE_KEYS.history, {
        images: [],
        videos: [],
        tweets: []
      });
      if (Array.isArray(saved.images))
        saved.images.forEach((x) => this.images.add(String(x)));
      if (Array.isArray(saved.videos))
        saved.videos.forEach((x) => this.videos.add(String(x)));
      if (Array.isArray(saved.tweets))
        saved.tweets.forEach((x) => this.tweets.add(String(x)));
      await this.migrateFromAlttiriIfPresent();
      if (typeof window !== "undefined") {
        window.addEventListener("pagehide", () => void this.flushNow());
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "hidden") {
            this.flushNow();
          }
        });
      }
    }
    async migrateFromAlttiriIfPresent() {
      if (typeof localStorage === "undefined")
        return;
      const alreadyMigrated = await this.storage.getValue(STORAGE_KEYS.migratedAlttiri, false);
      if (alreadyMigrated)
        return;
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
      } catch {}
      if (importedAny) {
        await this.flushNow();
      }
      await this.storage.setValue(STORAGE_KEYS.migratedAlttiri, true);
    }
    hasImage(mediaKey, tweetId, mode) {
      if (mode === "tweet" && tweetId) {
        return this.tweets.has(tweetId) || this.images.has(mediaKey);
      }
      return this.images.has(mediaKey);
    }
    hasVideo(videoKey, tweetId, mode) {
      if (mode === "tweet" && tweetId) {
        return this.tweets.has(tweetId) || this.videos.has(videoKey) || this.videos.has(tweetId);
      }
      return this.videos.has(videoKey) || (tweetId ? this.videos.has(tweetId) : false);
    }
    markImage(mediaKey, tweetId) {
      let changed = false;
      if (mediaKey && !this.images.has(mediaKey)) {
        this.images.add(mediaKey);
        changed = true;
      }
      if (tweetId && !this.tweets.has(tweetId)) {
        this.tweets.add(tweetId);
        changed = true;
      }
      if (changed)
        this.scheduleFlush();
    }
    markVideo(videoKey, tweetId) {
      let changed = false;
      if (videoKey && !this.videos.has(videoKey)) {
        this.videos.add(videoKey);
        changed = true;
      }
      if (tweetId && !this.tweets.has(tweetId)) {
        this.tweets.add(tweetId);
        changed = true;
      }
      if (changed)
        this.scheduleFlush();
    }
    getStats() {
      return {
        images: this.images.size,
        videos: this.videos.size,
        tweets: this.tweets.size,
        total: this.images.size + this.videos.size
      };
    }
    exportPayload() {
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        images: Array.from(this.images),
        videos: Array.from(this.videos),
        tweets: Array.from(this.tweets)
      };
    }
    parseImportObject(raw) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new Error("Expected a JSON object");
      }
      const obj = raw;
      if (Array.isArray(obj.images) || Array.isArray(obj.videos) || Array.isArray(obj.tweets)) {
        return {
          images: Array.isArray(obj.images) ? obj.images.map(String) : [],
          videos: Array.isArray(obj.videos) ? obj.videos.map(String) : [],
          tweets: Array.isArray(obj.tweets) ? obj.tweets.map(String) : []
        };
      }
      const hasAlttiriKeys = Object.keys(obj).some((k) => k.startsWith("ujs-twitter-click-n-save"));
      if (hasAlttiriKeys) {
        const imgs = obj[ALTTIRI_LS_KEYS.downloadedImageNames];
        const imgTweets = obj[ALTTIRI_LS_KEYS.downloadedImageTweetIds];
        const vids = obj[ALTTIRI_LS_KEYS.downloadedVideoTweetIds];
        return {
          images: Array.isArray(imgs) ? imgs.map(String) : [],
          videos: Array.isArray(vids) ? vids.map(String) : [],
          tweets: Array.isArray(imgTweets) ? imgTweets.map(String) : []
        };
      }
      throw new Error("Unrecognized history JSON schema");
    }
    async replaceFromJson(raw) {
      const parsed = this.parseImportObject(raw);
      this.images = new Set(parsed.images);
      this.videos = new Set(parsed.videos);
      this.tweets = new Set(parsed.tweets);
      await this.flushNow();
      return this.getStats();
    }
    async mergeFromJson(raw) {
      const parsed = this.parseImportObject(raw);
      parsed.images.forEach((x) => this.images.add(x));
      parsed.videos.forEach((x) => this.videos.add(x));
      parsed.tweets.forEach((x) => this.tweets.add(x));
      await this.flushNow();
      return this.getStats();
    }
    async clear() {
      this.images.clear();
      this.videos.clear();
      this.tweets.clear();
      await this.flushNow();
    }
    scheduleFlush() {
      this.dirty = true;
      if (this.flushTimer !== null)
        return;
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        this.flushNow();
      }, 350);
    }
    async flushNow() {
      if (this.flushTimer !== null) {
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
      }
      this.dirty = false;
      await this.storage.setValue(STORAGE_KEYS.history, {
        images: Array.from(this.images),
        videos: Array.from(this.videos),
        tweets: Array.from(this.tweets)
      });
    }
  }

  // src/interceptor.ts
  function parseGraphQLEndpoint(rawUrl, baseOrigin = "https://x.com") {
    try {
      const u = new URL(rawUrl, baseOrigin);
      const m = u.pathname.match(/^(\/i\/api)?\/graphql\/([^/]+)\/([^/?]+)/);
      if (!m)
        return null;
      const [, legacyPrefix, queryId, operation] = m;
      if (!queryId || !operation)
        return null;
      const style = legacyPrefix ? "legacy" : "relay";
      return {
        operation,
        queryId,
        style,
        baseUrl: `${u.origin}${legacyPrefix ? "/i/api/graphql" : "/graphql"}`,
        features: u.searchParams.get("features") || undefined,
        fieldToggles: u.searchParams.get("fieldToggles") || undefined,
        variables: u.searchParams.get("variables") || undefined
      };
    } catch {
      return null;
    }
  }
  var NET_CAPTURE_EVENT = "xms:net-capture";
  var NON_TWEET_URL_SUBSTRINGS = [
    "/i/api/2/notifications/",
    "/i/api/2/badge_count/",
    "/i/api/1.1/jot/",
    "/i/api/1.1/hashflags",
    "/i/api/1.1/account/",
    "/i/api/1.1/dm/",
    "/i/api/1.1/onboarding/",
    "/i/api/1.1/live_pipeline/",
    "/i/api/1.1/branch/",
    "/i/api/1.1/strato/"
  ];
  var NON_TWEET_GRAPHQL_OPERATIONS = new Set([
    "Viewer",
    "UserByScreenName",
    "UserByRestId",
    "UsersByRestIds",
    "SidebarUserRecommendations",
    "FavoriteTweet",
    "UnfavoriteTweet",
    "CreateRetweet",
    "DeleteRetweet",
    "CreateBookmark",
    "DeleteBookmark",
    "DataSaverMode",
    "NotificationsBadgeCount",
    "UnreadCount",
    "NotificationsTimeline",
    "getAltTextPromptPreference",
    "useFetchProductSubscriptionsQuery"
  ]);
  function isNonTweetEndpoint(url, learnedEndpoint) {
    for (let i = 0;i < NON_TWEET_URL_SUBSTRINGS.length; i++) {
      if (url.indexOf(NON_TWEET_URL_SUBSTRINGS[i]) !== -1) {
        return true;
      }
    }
    const endpoint = learnedEndpoint !== undefined ? learnedEndpoint : url.indexOf("/graphql/") !== -1 ? parseGraphQLEndpoint(url) : null;
    if (endpoint && NON_TWEET_GRAPHQL_OPERATIONS.has(endpoint.operation)) {
      return true;
    }
    return false;
  }
  function shouldParseRawPayload(url, rawText, learnedEndpoint) {
    if (typeof rawText !== "string" || rawText.length < 2)
      return false;
    if (isNonTweetEndpoint(url, learnedEndpoint))
      return false;
    return rawText.indexOf('"rest_id"') !== -1 || rawText.indexOf('"media_entities') !== -1 || rawText.indexOf('"extended_entities"') !== -1 || rawText.indexOf('"video_info"') !== -1;
  }
  function buildPageHookSource(eventName) {
    return `(function(){
    if (window.__xmsNetPatched) return;
    window.__xmsNetPatched = true;
    var EVENT = ${JSON.stringify(eventName)};
    var SKIP_URLS = ${JSON.stringify(NON_TWEET_URL_SUBSTRINGS)};
    function matchUrl(u) {
      return typeof u === "string" && (
        u.indexOf("/graphql/") !== -1 ||
        u.indexOf("/i/api/2/") !== -1 ||
        u.indexOf("/i/api/1.1/") !== -1
      );
    }
    function isNonTweetUrl(u) {
      for (var i = 0; i < SKIP_URLS.length; i++) {
        if (u.indexOf(SKIP_URLS[i]) !== -1) return true;
      }
      return false;
    }
    function emit(url, text, auth) {
      try {
        if (typeof text !== "string") return;
        document.documentElement.dispatchEvent(new CustomEvent(EVENT, {
          bubbles: true,
          detail: JSON.stringify({ url: url, auth: auth || null }) + "\\n" + text
        }));
      } catch (e) {}
    }
    function urlOf(input) {
      try {
        if (typeof input === "string") return input;
        if (input && typeof input.url === "string") return input.url;
        if (input && typeof input.href === "string") return input.href;
        return String(input || "");
      } catch (e) {
        return "";
      }
    }
    function readAuth(init) {
      try {
        if (!init || !init.headers) return null;
        var h = init.headers;
        if (typeof h.get === "function") return h.get("authorization");
        if (Array.isArray(h)) {
          for (var i = 0; i < h.length; i++) {
            if (h[i] && String(h[i][0]).toLowerCase() === "authorization") return h[i][1];
          }
          return null;
        }
        return h.authorization || h.Authorization || null;
      } catch (e) {
        return null;
      }
    }
    var origFetch = window.fetch;
    if (typeof origFetch === "function") {
      window.fetch = function() {
        var ret = origFetch.apply(this, arguments);
        try {
          var url = urlOf(arguments[0]);
          var auth = readAuth(arguments[1]);
          if (url && matchUrl(url) && ret && typeof ret.then === "function") {
            if (isNonTweetUrl(url)) {
              if (auth) emit(url, "", auth);
            } else {
              ret.then(function(res) {
                try {
                  if (!res || !res.ok || typeof res.clone !== "function") return;
                  var ct = "";
                  try { ct = (res.headers && res.headers.get("content-type")) || ""; } catch (e) {}
                  if (ct.indexOf("json") === -1) return;
                  res.clone().text().then(function(text) {
                    if (text) emit(url, text, auth);
                  }).catch(function(){});
                } catch (e) {}
              }).catch(function(){});
            }
          }
        } catch (e) {}
        return ret;
      };
    }
    var XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
    if (XHR && XHR.open && XHR.send) {
      var origOpen = XHR.open;
      var origSend = XHR.send;
      XHR.open = function() {
        try { this.__xmsU = urlOf(arguments[1]); } catch (e) {}
        return origOpen.apply(this, arguments);
      };
      XHR.send = function() {
        try {
          var url = this.__xmsU;
          if (url && matchUrl(url) && !isNonTweetUrl(url)) {
            this.addEventListener("load", function() {
              try {
                var rt = this.responseType;
                if (rt && rt !== "" && rt !== "text") return;
                if (this.status >= 200 && this.status < 300) {
                  var text = this.responseText;
                  if (text && text.charAt(0) === "{") emit(url, text, null);
                }
              } catch (e) {}
            });
          }
        } catch (e) {}
        return origSend.apply(this, arguments);
      };
    }
  })();`;
  }

  class NetworkInterceptor {
    compat;
    cache;
    maxQueueSize;
    active = false;
    interceptedCount = 0;
    endpoints = new Map;
    capturedAuthorization = null;
    onTweetsCaptured;
    pendingQueue = [];
    idleScheduled = false;
    setOnTweetsCaptured(callback) {
      this.onTweetsCaptured = callback;
    }
    constructor(compat, cache, maxQueueSize = 32) {
      this.compat = compat;
      this.cache = cache;
      this.maxQueueSize = Math.max(1, maxQueueSize);
    }
    start() {
      if (this.active)
        return;
      this.active = true;
      document.addEventListener(NET_CAPTURE_EVENT, (ev) => {
        try {
          const raw = ev.detail;
          if (typeof raw === "string") {
            const nlIdx = raw.indexOf(`
`);
            if (nlIdx !== -1) {
              const meta = JSON.parse(raw.slice(0, nlIdx));
              if (!meta || typeof meta !== "object" || typeof meta.url !== "string")
                return;
              const auth = typeof meta.auth === "string" ? meta.auth : undefined;
              const endpoint = this.recordRequestMetadata(meta.url, auth);
              if (isNonTweetEndpoint(meta.url, endpoint))
                return;
              this.enqueueRawText(meta.url, raw.slice(nlIdx + 1), endpoint);
              return;
            }
            const detail = JSON.parse(raw);
            if (!detail || typeof detail !== "object" || typeof detail.url !== "string")
              return;
            this.handleCapturedPayload(detail.url, detail.json, typeof detail.auth === "string" ? detail.auth : undefined);
            return;
          }
          if (raw && typeof raw === "object") {
            const detail = raw;
            if (typeof detail.url !== "string")
              return;
            const auth = typeof detail.auth === "string" ? detail.auth : undefined;
            if (typeof detail.text === "string") {
              this.handleCapturedRawText(detail.url, detail.text, auth);
            } else {
              this.handleCapturedPayload(detail.url, detail.json, auth);
            }
          }
        } catch {}
      }, true);
      this.installPageHook();
    }
    installPageHook() {
      const code = buildPageHookSource(NET_CAPTURE_EVENT);
      if (this.injectViaGmAddElement(code))
        return;
      if (this.evalInPage(code))
        return;
      if (this.injectScriptTag(code))
        return;
      const observer = new MutationObserver(() => {
        if (this.injectScriptTag(code)) {
          observer.disconnect();
        }
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(() => observer.disconnect(), 15000);
    }
    injectViaGmAddElement(code) {
      try {
        const gm = globalThis;
        const add = gm.GM?.addElement?.bind(gm.GM) || gm.GM_addElement;
        if (typeof add !== "function")
          return false;
        add("script", { textContent: code });
        return true;
      } catch {
        return false;
      }
    }
    evalInPage(code) {
      const pageWin = this.compat.getPageWindow();
      try {
        if (typeof pageWin.Function === "function") {
          new pageWin.Function(code)();
          return true;
        }
      } catch {}
      try {
        if (typeof pageWin.eval === "function") {
          pageWin.eval(code);
          return true;
        }
      } catch {}
      return false;
    }
    injectScriptTag(code) {
      try {
        const script = document.createElement("script");
        const nonce = document.querySelector("script[nonce]")?.getAttribute("nonce");
        if (nonce)
          script.setAttribute("nonce", nonce);
        script.textContent = code;
        const parent = document.documentElement || document.head || document.body;
        if (!parent)
          return false;
        parent.appendChild(script);
        script.remove();
        return true;
      } catch {
        return false;
      }
    }
    recordRequestMetadata(url, auth) {
      if (auth && auth.startsWith("Bearer ")) {
        this.capturedAuthorization = auth;
      }
      return this.learnEndpointFromUrl(url);
    }
    ingestParsedTweets(json) {
      const tweets = extractTweetsFromGraphQL(json);
      if (tweets.length > 0) {
        this.cache.putMany(tweets);
        this.interceptedCount++;
        try {
          this.onTweetsCaptured?.(tweets);
        } catch {}
      }
    }
    handleCapturedRawText(url, rawText, auth) {
      const endpoint = this.recordRequestMetadata(url, auth);
      return this.enqueueRawText(url, rawText, endpoint);
    }
    enqueueRawText(url, rawText, endpoint) {
      if (!shouldParseRawPayload(url, rawText, endpoint)) {
        return false;
      }
      if (this.pendingQueue.length >= this.maxQueueSize) {
        this.pendingQueue.shift();
      }
      this.pendingQueue.push({ url, rawText });
      this.scheduleQueueDrain();
      return true;
    }
    scheduleQueueDrain() {
      if (this.idleScheduled || this.pendingQueue.length === 0)
        return;
      this.idleScheduled = true;
      const run = (deadline) => {
        this.idleScheduled = false;
        this.drainQueue(deadline);
      };
      const ric = globalThis.requestIdleCallback;
      if (typeof ric === "function") {
        ric(run, { timeout: 100 });
      } else {
        setTimeout(() => run(), 0);
      }
    }
    drainQueue(deadline) {
      let processed = 0;
      while (this.pendingQueue.length > 0) {
        if (processed > 0) {
          if (!deadline || typeof deadline.timeRemaining !== "function" || deadline.timeRemaining() <= 4) {
            break;
          }
        }
        const item = this.pendingQueue.shift();
        processed++;
        try {
          const json = JSON.parse(item.rawText);
          this.ingestParsedTweets(json);
        } catch {}
      }
      if (this.pendingQueue.length > 0) {
        this.scheduleQueueDrain();
      }
    }
    handleCapturedPayload(url, json, auth) {
      this.recordRequestMetadata(url, auth);
      this.ingestParsedTweets(json);
    }
    learnEndpointFromUrl(rawUrl) {
      const baseOrigin = typeof location !== "undefined" ? location.origin : "https://x.com";
      const parsed = parseGraphQLEndpoint(rawUrl, baseOrigin);
      if (parsed) {
        this.endpoints.set(parsed.operation, parsed);
      }
      return parsed;
    }
    getPendingCount() {
      return this.pendingQueue.length;
    }
    getEndpoint(operation) {
      return this.endpoints.get(operation);
    }
    getCapturedAuthorization() {
      return this.capturedAuthorization;
    }
    getStats() {
      return {
        active: this.active,
        interceptedResponses: this.interceptedCount,
        capturedQueryIds: Array.from(this.endpoints.keys())
      };
    }
  }

  // src/theme.ts
  function classifyXBackgroundColor(bgColor) {
    if (!bgColor)
      return "dark";
    const m = bgColor.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (!m) {
      if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches) {
        return "light";
      }
      return "dark";
    }
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (luminance > 150)
      return "light";
    if (b - r >= 12 && b >= 32)
      return "dim";
    return "dark";
  }

  class ThemeObserver {
    preference;
    current = "dark";
    observer = null;
    listeners = new Set;
    constructor(initialPref) {
      this.preference = initialPref;
    }
    start() {
      this.recompute();
      if (typeof MutationObserver === "undefined")
        return;
      const target = document.body || document.documentElement;
      if (!target)
        return;
      this.observer = new MutationObserver(() => this.recompute());
      this.observer.observe(target, {
        attributes: true,
        attributeFilter: ["style", "class", "data-theme"]
      });
      if (document.documentElement && document.documentElement !== target) {
        this.observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["style", "class", "data-theme"]
        });
      }
    }
    setPreference(pref) {
      this.preference = pref;
      this.recompute();
    }
    getTheme() {
      return this.current;
    }
    onChange(cb) {
      this.listeners.add(cb);
      return () => this.listeners.delete(cb);
    }
    recompute() {
      let next;
      if (this.preference !== "auto") {
        next = this.preference;
      } else if (typeof document !== "undefined" && typeof getComputedStyle === "function") {
        const bodyBg = document.body ? getComputedStyle(document.body).backgroundColor : "";
        const htmlBg = document.documentElement ? getComputedStyle(document.documentElement).backgroundColor : "";
        const effectiveBg = bodyBg && bodyBg !== "rgba(0, 0, 0, 0)" && bodyBg !== "transparent" ? bodyBg : htmlBg;
        next = classifyXBackgroundColor(effectiveBg);
      } else {
        next = "dark";
      }
      if (next !== this.current) {
        this.current = next;
        for (const cb of this.listeners) {
          try {
            cb(next);
          } catch {}
        }
      }
      return this.current;
    }
    destroy() {
      this.observer?.disconnect();
      this.observer = null;
    }
  }

  // src/ui.ts
  var SKIP_INERT_TAGS = new Set(["HEAD", "SCRIPT", "STYLE", "LINK", "META", "TITLE", "BASE", "NOSCRIPT"]);

  class UiController {
    callbacks;
    host = null;
    shadow = null;
    rootEl = null;
    modalBackdrop = null;
    modalToastRegion = null;
    fabBtn = null;
    fabBadge = null;
    toastStack = null;
    modalMounted = false;
    activeTab = "general";
    isOpen = false;
    confirmClearPending = false;
    confirmResetPending = false;
    confirmReplacePending = false;
    theme = "dark";
    locale = "zh-CN";
    queueCount = 0;
    previousActiveElement = null;
    inertSnapshots = [];
    toasts = new Map;
    constructor(callbacks) {
      this.callbacks = callbacks;
    }
    mount(initialTheme) {
      if (this.host)
        return;
      this.theme = initialTheme;
      this.locale = resolveLocale(this.callbacks.getSettings().locale);
      const host = document.createElement("div");
      host.id = "xms-shadow-host";
      host.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;margin:0;padding:0;border:0;overflow:visible;pointer-events:none;z-index:2147483000;";
      const shadow = host.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = getShadowStyles();
      shadow.appendChild(style);
      const root = document.createElement("div");
      root.className = "root";
      root.dataset.theme = this.theme;
      shadow.appendChild(root);
      const fab = document.createElement("button");
      fab.type = "button";
      fab.className = "fab";
      fab.style.pointerEvents = "auto";
      fab.innerHTML = `<span class="fab-icon">${ICONS.settings}</span><span class="fab-badge">0</span>`;
      fab.addEventListener("click", () => this.openModal());
      root.appendChild(fab);
      const toastStack = document.createElement("div");
      toastStack.className = "toast-stack";
      toastStack.setAttribute("role", "status");
      toastStack.setAttribute("aria-live", "polite");
      root.appendChild(toastStack);
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      backdrop.style.pointerEvents = "auto";
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop)
          this.closeModal();
      });
      root.appendChild(backdrop);
      document.documentElement.appendChild(host);
      this.host = host;
      this.shadow = shadow;
      this.rootEl = root;
      this.modalBackdrop = backdrop;
      this.fabBtn = fab;
      this.fabBadge = fab.querySelector(".fab-badge");
      this.toastStack = toastStack;
      this.updateFabAriaLabel();
      this.syncFabVisibility();
      document.addEventListener("keydown", (e) => {
        if (!this.isOpen || e.key !== "Tab")
          return;
        const focusables = this.getModalFocusables();
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = this.shadow?.activeElement || null;
        if (e.shiftKey) {
          if (!active || active === first || !focusables.includes(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !focusables.includes(active)) {
          e.preventDefault();
          first.focus();
        }
      }, true);
      document.addEventListener("focusin", (e) => {
        if (!this.isOpen || !this.modalBackdrop)
          return;
        const path = typeof e.composedPath === "function" ? e.composedPath() : [e.target];
        if (path.includes(this.modalBackdrop))
          return;
        const focusables = this.getModalFocusables();
        focusables[0]?.focus();
      });
      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.isOpen) {
          e.preventDefault();
          this.closeModal();
        } else if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key === "s" || e.key === "S")) {
          e.preventDefault();
          this.toggleModal();
        }
      });
    }
    msg(key) {
      return t(this.locale, key);
    }
    getModalFocusables() {
      if (!this.modalBackdrop)
        return [];
      const selector = 'a[href], button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), summary, [tabindex]:not([tabindex="-1"])';
      return Array.from(this.modalBackdrop.querySelectorAll(selector)).filter((el) => {
        if (el.tabIndex < 0 || el.getAttribute("tabindex") === "-1")
          return false;
        if (el.closest("[hidden], [inert]"))
          return false;
        const closedDetails = el.closest("details:not([open])");
        if (closedDetails) {
          const directSummary = closedDetails.querySelector(":scope > summary");
          if (!directSummary || !directSummary.contains(el))
            return false;
        }
        return el.getClientRects().length > 0;
      });
    }
    captureActiveElement() {
      const active = document.activeElement;
      if (!active)
        return null;
      if (active === this.host && this.shadow?.activeElement instanceof HTMLElement) {
        return this.shadow.activeElement;
      }
      return active;
    }
    applyBackgroundInert() {
      this.restoreBackgroundInert();
      const targets = [];
      const hostParent = this.host?.parentElement;
      if (hostParent) {
        for (const child of Array.from(hostParent.children)) {
          if (child === this.host)
            continue;
          if (!(child instanceof HTMLElement))
            continue;
          if (SKIP_INERT_TAGS.has(child.tagName.toUpperCase()))
            continue;
          targets.push(child);
        }
      }
      if (this.fabBtn)
        targets.push(this.fabBtn);
      if (this.toastStack)
        targets.push(this.toastStack);
      for (const el of targets) {
        const inertEl = el;
        this.inertSnapshots.push({
          el,
          hadAttr: el.hasAttribute("inert"),
          prop: Boolean(inertEl.inert)
        });
        inertEl.inert = true;
        el.setAttribute("inert", "");
      }
    }
    restoreBackgroundInert() {
      for (let i = this.inertSnapshots.length - 1;i >= 0; i--) {
        const snap = this.inertSnapshots[i];
        const inertEl = snap.el;
        if (!snap.hadAttr) {
          snap.el.removeAttribute("inert");
        } else {
          snap.el.setAttribute("inert", "");
        }
        inertEl.inert = snap.prop;
      }
      this.inertSnapshots = [];
    }
    updateFabAriaLabel() {
      if (!this.fabBtn)
        return;
      const label = this.queueCount > 0 ? this.msg("fabActiveDownloads").replace("{count}", String(this.queueCount)) : this.msg("menuOpenSettings");
      this.fabBtn.setAttribute("aria-label", label);
    }
    setTheme(theme) {
      this.theme = theme;
      if (this.rootEl) {
        this.rootEl.dataset.theme = theme;
      }
    }
    refreshLocale() {
      this.locale = resolveLocale(this.callbacks.getSettings().locale);
      this.updateFabAriaLabel();
      if (this.modalMounted) {
        this.syncModalLocale();
        this.syncModalStatsAndDiagnostics();
        this.syncLightboxShortcutDisplay(this.callbacks.getSettings().lightboxShortcut);
        this.syncConfirmButtons();
      }
    }
    syncFabVisibility() {
      if (!this.fabBtn)
        return;
      const show = this.callbacks.getSettings().showFloatingTrigger;
      this.fabBtn.classList.toggle("hidden", !show);
    }
    setQueueCount(totalBusy) {
      this.queueCount = Math.max(0, Math.round(totalBusy));
      if (this.fabBadge) {
        this.fabBadge.textContent = String(this.queueCount);
        this.fabBadge.classList.toggle("active", this.queueCount > 0);
      }
      this.updateFabAriaLabel();
    }
    toggleModal() {
      if (this.isOpen) {
        this.closeModal();
      } else {
        this.openModal();
      }
    }
    openModal() {
      if (!this.modalBackdrop)
        return;
      if (!this.isOpen) {
        this.previousActiveElement = this.captureActiveElement();
      }
      this.isOpen = true;
      this.confirmClearPending = false;
      this.confirmResetPending = false;
      this.confirmReplacePending = false;
      this.locale = resolveLocale(this.callbacks.getSettings().locale);
      this.syncModal();
      this.modalBackdrop.classList.add("open");
      this.applyBackgroundInert();
      const focusTarget = this.modalBackdrop.querySelector('.tab[aria-selected="true"]') || this.modalBackdrop.querySelector(".icon-btn");
      focusTarget?.focus();
    }
    closeModal() {
      if (!this.modalBackdrop)
        return;
      const wasOpen = this.isOpen;
      this.isOpen = false;
      this.confirmClearPending = false;
      this.confirmResetPending = false;
      this.confirmReplacePending = false;
      for (const [id, entry] of [...this.toasts.entries()]) {
        if (entry.inModal)
          this.dismissToast(id);
      }
      this.modalBackdrop.classList.remove("open");
      this.restoreBackgroundInert();
      const opener = this.previousActiveElement;
      this.previousActiveElement = null;
      if (!wasOpen)
        return;
      const canFocusOpener = opener && opener.isConnected && opener !== document.body && opener !== document.documentElement && !(opener === this.fabBtn && this.fabBtn?.classList.contains("hidden"));
      if (canFocusOpener) {
        opener.focus();
      } else if (this.fabBtn && !this.fabBtn.classList.contains("hidden")) {
        this.fabBtn.focus();
      }
    }
    showToast(toast) {
      const useModalRegion = Boolean(toast.inModal && this.isOpen && this.modalToastRegion);
      const container = useModalRegion ? this.modalToastRegion : this.toastStack;
      if (!container)
        return;
      for (const [id, entry2] of [...this.toasts.entries()]) {
        if (id !== toast.id && entry2.inModal === useModalRegion) {
          this.dismissToast(id);
        }
      }
      const existing = this.toasts.get(toast.id);
      if (existing) {
        if (existing.timer)
          clearTimeout(existing.timer);
        existing.toast = toast;
        existing.inModal = useModalRegion;
        if (existing.el.parentElement !== container) {
          container.appendChild(existing.el);
        }
        this.updateToastEl(existing.el, toast, useModalRegion);
        this.startToastTimer(existing);
        return;
      }
      const el = document.createElement("div");
      el.className = "toast";
      const entry = {
        el,
        toast,
        timer: null,
        remainingMs: null,
        startedAt: null,
        hovered: false,
        focused: false,
        inModal: useModalRegion
      };
      el.addEventListener("mouseenter", () => {
        entry.hovered = true;
        this.pauseToastTimer(entry);
      });
      el.addEventListener("mouseleave", () => {
        entry.hovered = false;
        this.resumeToastTimer(entry);
      });
      el.addEventListener("focusin", () => {
        entry.focused = true;
        this.pauseToastTimer(entry);
      });
      el.addEventListener("focusout", (e) => {
        const next = e.relatedTarget;
        if (next && el.contains(next))
          return;
        entry.focused = false;
        this.resumeToastTimer(entry);
      });
      el.addEventListener("keydown", (e) => {
        if (e.key !== "Escape")
          return;
        e.preventDefault();
        e.stopPropagation();
        const wasInModal = entry.inModal;
        this.dismissToast(toast.id);
        if (wasInModal && this.isOpen) {
          this.modalBackdrop?.querySelector('[data-action="reset"]')?.focus();
        }
      });
      this.updateToastEl(el, toast, useModalRegion);
      container.appendChild(el);
      this.toasts.set(toast.id, entry);
      this.startToastTimer(entry);
    }
    dismissToast(id) {
      const entry = this.toasts.get(id);
      if (!entry)
        return;
      if (entry.timer)
        clearTimeout(entry.timer);
      entry.el.remove();
      this.toasts.delete(id);
    }
    getToastDurationMs(toast) {
      if (toast.kind === "progress" || toast.retry)
        return null;
      return toast.durationMs ?? (toast.kind === "error" ? 5500 : 2800);
    }
    scheduleToastDismiss(toast, delayMs) {
      const ms = delayMs ?? this.getToastDurationMs(toast);
      if (ms === null)
        return null;
      return setTimeout(() => this.dismissToast(toast.id), Math.max(0, ms));
    }
    startToastTimer(entry) {
      if (entry.timer)
        clearTimeout(entry.timer);
      entry.timer = null;
      const ms = this.getToastDurationMs(entry.toast);
      entry.remainingMs = ms;
      entry.startedAt = null;
      if (ms === null || entry.hovered || entry.focused)
        return;
      entry.startedAt = Date.now();
      entry.timer = this.scheduleToastDismiss(entry.toast, ms);
    }
    pauseToastTimer(entry) {
      if (!entry.timer || entry.remainingMs === null || entry.startedAt === null)
        return;
      clearTimeout(entry.timer);
      entry.timer = null;
      const elapsed = Date.now() - entry.startedAt;
      entry.remainingMs = Math.max(0, entry.remainingMs - elapsed);
      entry.startedAt = null;
    }
    resumeToastTimer(entry) {
      if (entry.hovered || entry.focused || entry.timer || entry.remainingMs === null)
        return;
      entry.startedAt = Date.now();
      entry.timer = this.scheduleToastDismiss(entry.toast, entry.remainingMs);
    }
    updateToastEl(el, toast, inModal) {
      el.dataset.kind = toast.kind;
      el.dataset.interactive = toast.retry ? "true" : "false";
      if (toast.kind === "error") {
        el.setAttribute("role", "alert");
      } else {
        el.removeAttribute("role");
      }
      el.innerHTML = "";
      const row = document.createElement("div");
      row.className = "toast-row";
      const icon = document.createElement("span");
      icon.className = "toast-icon";
      icon.setAttribute("aria-hidden", "true");
      if (toast.kind === "progress") {
        icon.classList.add("toast-icon-progress");
      } else if (toast.kind === "success") {
        icon.innerHTML = ICONS.check;
      } else if (toast.kind === "warning") {
        icon.innerHTML = ICONS.warning;
      } else if (toast.kind === "error") {
        icon.innerHTML = ICONS.error;
      } else {
        icon.innerHTML = ICONS.info;
      }
      row.appendChild(icon);
      const title = document.createElement("div");
      title.className = "toast-title";
      title.textContent = toast.title;
      row.appendChild(title);
      if (toast.retry) {
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "toast-retry";
        retryBtn.textContent = toast.actionLabel || this.msg("retry");
        retryBtn.addEventListener("click", () => {
          this.dismissToast(toast.id);
          toast.retry?.();
        });
        row.appendChild(retryBtn);
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "toast-close";
        closeBtn.setAttribute("aria-label", this.msg("dismissNotification"));
        closeBtn.innerHTML = ICONS.close;
        closeBtn.addEventListener("click", () => {
          this.dismissToast(toast.id);
          if (inModal && this.isOpen) {
            this.modalBackdrop?.querySelector('[data-action="reset"]')?.focus();
          }
        });
        row.appendChild(closeBtn);
      }
      el.appendChild(row);
    }
    ensureModalMounted() {
      if (this.modalMounted || !this.modalBackdrop)
        return;
      const s = this.callbacks.getSettings();
      const stats = this.callbacks.getHistoryStats();
      const diag = this.callbacks.getDiagnostics();
      const tabs = [
        { id: "general", labelKey: "tabGeneral" },
        { id: "download", labelKey: "tabDownload" },
        { id: "filename", labelKey: "tabFilename" },
        { id: "history", labelKey: "tabHistory" }
      ];
      this.modalBackdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" data-i18n-aria="settingsTitle" aria-label="${this.escapeAttr(this.msg("settingsTitle"))}">
        <div class="modal-header">
          <div class="header-title-row">
            <h2 class="modal-title" data-i18n="settingsTitle">${this.escapeHtml(this.msg("settingsTitle"))}</h2>
            <span class="modal-product" data-i18n="appName">${this.escapeHtml(this.msg("appName"))}</span>
          </div>
          <button type="button" class="icon-btn" data-action="close" data-i18n-aria="close" aria-label="${this.escapeAttr(this.msg("close"))}">
            ${ICONS.close}
          </button>
        </div>

        <div class="tabs" role="tablist">
          ${tabs.map((tab) => `
            <button
              type="button"
              class="tab"
              role="tab"
              id="xms-tab-${tab.id}"
              data-tab="${tab.id}"
              data-i18n="${tab.labelKey}"
              aria-controls="xms-panel-${tab.id}"
              aria-selected="${tab.id === this.activeTab ? "true" : "false"}"
              tabindex="${tab.id === this.activeTab ? "0" : "-1"}"
            >${this.escapeHtml(this.msg(tab.labelKey))}</button>`).join("")}
        </div>

        <div class="modal-body">
          ${this.renderAppearancePanel(s)}
          ${this.renderSavePanel(s)}
          ${this.renderFilenamePanel(s)}
          ${this.renderHistoryPanel(s, stats, diag)}
        </div>

        <div class="modal-toast-region" data-role="modal-toast-region" role="status" aria-live="polite"></div>

        <div class="modal-footer">
          <button type="button" class="btn" data-action="reset">${this.escapeHtml(this.msg("resetDefaults"))}</button>
          <span class="footer-hint" data-role="footer-hint">${this.escapeHtml(this.msg("settingsSubtitle"))} · Alt+S</span>
        </div>
      </div>
    `;
      this.modalToastRegion = this.modalBackdrop.querySelector('[data-role="modal-toast-region"]');
      this.modalMounted = true;
      this.bindModalEvents();
    }
    syncModal() {
      this.ensureModalMounted();
      this.syncModalTab();
      this.syncModalLocale();
      this.syncModalSettings();
      this.syncModalStatsAndDiagnostics();
      this.syncConfirmButtons();
    }
    syncModalTab() {
      if (!this.modalBackdrop)
        return;
      this.modalBackdrop.querySelectorAll(".tab").forEach((tabBtn) => {
        const selected = tabBtn.dataset.tab === this.activeTab;
        tabBtn.setAttribute("aria-selected", selected ? "true" : "false");
        tabBtn.tabIndex = selected ? 0 : -1;
      });
      this.modalBackdrop.querySelectorAll(".tab-panel").forEach((panel) => {
        panel.classList.toggle("active", panel.dataset.panel === this.activeTab);
      });
    }
    syncModalLocale() {
      if (!this.modalBackdrop)
        return;
      this.modalBackdrop.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.dataset.i18n;
        if (key)
          el.textContent = this.msg(key);
      });
      this.modalBackdrop.querySelectorAll("[data-i18n-aria]").forEach((el) => {
        const key = el.dataset.i18nAria;
        if (key)
          el.setAttribute("aria-label", this.msg(key));
      });
      const footerHint = this.modalBackdrop.querySelector('[data-role="footer-hint"]');
      if (footerHint) {
        footerHint.textContent = `${this.msg("settingsSubtitle")} · Alt+S`;
      }
    }
    syncModalSettings() {
      if (!this.modalBackdrop)
        return;
      const s = this.callbacks.getSettings();
      const callout = this.modalBackdrop.querySelector('[data-role="fab-hidden-callout"]');
      if (callout) {
        callout.hidden = s.showFloatingTrigger;
      }
      this.modalBackdrop.querySelectorAll("[data-setting]").forEach((input) => {
        const key = input.dataset.setting;
        if (!key)
          return;
        const val = s[key];
        if (input instanceof HTMLInputElement && input.type === "checkbox") {
          input.checked = Boolean(val);
        } else if (input instanceof HTMLInputElement && input.type === "range") {
          const num = Number(val);
          input.value = String(num);
          input.style.setProperty("--range-pct", this.rangeFill(num, Number(input.min || 0), Number(input.max || 100)));
          const badge = input.parentElement?.querySelector(".range-val");
          if (badge)
            badge.textContent = String(num);
        } else {
          const strVal = String(val);
          if (input.value !== strVal) {
            input.value = strVal;
          }
        }
      });
      this.modalBackdrop.querySelectorAll("[data-corner]").forEach((btn) => {
        btn.setAttribute("aria-pressed", btn.dataset.corner === s.buttonCorner ? "true" : "false");
      });
      const preview = this.modalBackdrop.querySelector('[data-role="pos-preview"]');
      if (preview) {
        preview.dataset.previewCorner = s.buttonCorner;
        preview.style.setProperty("--preview-ox", String(s.buttonOffsetX));
        preview.style.setProperty("--preview-oy", String(s.buttonOffsetY));
      }
      const gmSaveAs = this.modalBackdrop.querySelector('[data-role="gm-save-as"]');
      gmSaveAs?.toggleAttribute("hidden", s.downloadEngine !== "gm_download");
      this.updateFilenamePreview();
      this.syncLightboxShortcutDisplay(s.lightboxShortcut);
    }
    syncModalStatsAndDiagnostics() {
      if (!this.modalBackdrop)
        return;
      const stats = this.callbacks.getHistoryStats();
      const diag = this.callbacks.getDiagnostics();
      const imgStat = this.modalBackdrop.querySelector('[data-stat="images"]');
      if (imgStat)
        imgStat.textContent = String(stats.images);
      const vidStat = this.modalBackdrop.querySelector('[data-stat="videos"]');
      if (vidStat)
        vidStat.textContent = String(stats.videos);
      const capabilities = [];
      if (diag.hasGmXhr)
        capabilities.push("GM_xhr");
      if (diag.hasGmDownload)
        capabilities.push("GM_download");
      if (diag.hasClipboard)
        capabilities.push("GM_clipboard");
      if (capabilities.length === 0)
        capabilities.push("Web APIs");
      const queryIds = diag.capturedQueryIds.length > 0 ? diag.capturedQueryIds.slice(0, 4).join(", ") : this.msg("diagFallbackReady");
      const setDiag = (name, text) => {
        const el = this.modalBackdrop?.querySelector(`[data-diag="${name}"]`);
        if (el)
          el.textContent = text;
      };
      setDiag("version", `v${APP_VERSION}`);
      setDiag("manager", diag.manager);
      setDiag("cachedTweets", String(diag.cachedTweets));
      setDiag("storage", diag.storageBackend.toUpperCase());
      setDiag("queryIds", queryIds);
      setDiag("capabilities", capabilities.join(" · "));
      const interceptorEl = this.modalBackdrop.querySelector('[data-diag="interceptor"]');
      if (interceptorEl) {
        interceptorEl.textContent = `${diag.interceptorActive ? this.msg("diagActive") : this.msg("diagInactive")} (${diag.interceptedResponses})`;
        interceptorEl.classList.toggle("diag-ok", diag.interceptorActive);
      }
    }
    syncConfirmButtons() {
      if (!this.modalBackdrop)
        return;
      const resetBtn = this.modalBackdrop.querySelector('[data-action="reset"]');
      if (resetBtn) {
        resetBtn.textContent = this.confirmResetPending ? this.msg("resetConfirm") : this.msg("resetDefaults");
        resetBtn.classList.toggle("btn-danger", this.confirmResetPending);
      }
      const importBtn = this.modalBackdrop.querySelector('[data-action="import"]');
      if (importBtn) {
        importBtn.textContent = this.confirmReplacePending ? this.msg("importReplaceConfirm") : this.msg("importHistory");
      }
      const clearBtn = this.modalBackdrop.querySelector('[data-action="clear"]');
      if (clearBtn) {
        clearBtn.textContent = this.confirmClearPending ? this.msg("clearHistoryConfirm") : this.msg("clearHistory");
      }
    }
    syncLightboxShortcutDisplay(shortcut) {
      const keysEl = this.modalBackdrop?.querySelector('[data-role="lightbox-shortcut-keys"]');
      if (!keysEl)
        return;
      keysEl.innerHTML = this.renderLightboxShortcutKeysHtml(shortcut);
    }
    renderLightboxShortcutKeysHtml(shortcut) {
      if (shortcut === "off") {
        return `<kbd>${this.escapeHtml(this.msg("shortcutOffBadge"))}</kbd>`;
      }
      if (shortcut === "alt+shift+s") {
        return "<kbd>Alt</kbd><kbd>Shift</kbd><kbd>S</kbd>";
      }
      if (shortcut === "ctrl+shift+s") {
        return "<kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>S</kbd>";
      }
      return "<kbd>S</kbd>";
    }
    renderAppearancePanel(s) {
      return `
      <div class="tab-panel ${this.activeTab === "general" ? "active" : ""}" id="xms-panel-general" role="tabpanel" aria-labelledby="xms-tab-general" data-panel="general">
        <div class="callout" data-role="fab-hidden-callout" ${s.showFloatingTrigger ? "hidden" : ""}>
          <span data-i18n="shortcutFabHidden">${this.escapeHtml(this.msg("shortcutFabHidden"))}</span>
          <button type="button" class="btn btn-primary" data-action="show-fab" data-i18n="showFabAgain">${this.escapeHtml(this.msg("showFabAgain"))}</button>
        </div>
        <label class="field">
          <span class="field-label" data-i18n="language">${this.escapeHtml(this.msg("language"))}</span>
          <select data-setting="locale">
            <option value="auto" data-i18n="langAuto" ${s.locale === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("langAuto"))}</option>
            <option value="en" ${s.locale === "en" ? "selected" : ""}>English</option>
            <option value="zh-CN" ${s.locale === "zh-CN" ? "selected" : ""}>简体中文</option>
            <option value="zh-TW" ${s.locale === "zh-TW" ? "selected" : ""}>繁體中文</option>
            <option value="ja" ${s.locale === "ja" ? "selected" : ""}>日本語</option>
            <option value="ko" ${s.locale === "ko" ? "selected" : ""}>한국어</option>
          </select>
        </label>

        <div class="field">
          <span class="field-label" data-i18n="buttonCorner">${this.escapeHtml(this.msg("buttonCorner"))}</span>
          <span class="field-hint" data-i18n="buttonCornerHint">${this.escapeHtml(this.msg("buttonCornerHint"))}</span>
          <div class="position-row">
            ${this.renderPositionPreview(s)}
            <div class="offset-sliders">
              <label class="field">
                <span class="field-label" data-i18n="buttonOffsetX">${this.escapeHtml(this.msg("buttonOffsetX"))}</span>
                <div class="range-row">
                  <input type="range" min="${BUTTON_OFFSET_MIN}" max="${BUTTON_OFFSET_MAX}" step="1" data-setting="buttonOffsetX" style="--range-pct:${this.rangeFill(s.buttonOffsetX, BUTTON_OFFSET_MIN, BUTTON_OFFSET_MAX)}" value="${s.buttonOffsetX}" />
                  <span class="range-val" data-role="offset-x-val">${s.buttonOffsetX}</span>
                </div>
              </label>
              <label class="field">
                <span class="field-label" data-i18n="buttonOffsetY">${this.escapeHtml(this.msg("buttonOffsetY"))}</span>
                <div class="range-row">
                  <input type="range" min="${BUTTON_OFFSET_MIN}" max="${BUTTON_OFFSET_MAX}" step="1" data-setting="buttonOffsetY" style="--range-pct:${this.rangeFill(s.buttonOffsetY, BUTTON_OFFSET_MIN, BUTTON_OFFSET_MAX)}" value="${s.buttonOffsetY}" />
                  <span class="range-val" data-role="offset-y-val">${s.buttonOffsetY}</span>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div class="field">
          <span class="field-label" data-i18n="mediaTypesHeading">${this.escapeHtml(this.msg("mediaTypesHeading"))}</span>
          <span class="field-hint" data-i18n="mediaTypesHint">${this.escapeHtml(this.msg("mediaTypesHint"))}</span>
          <div class="toggle-list">
            ${this.renderToggle("enablePhotos", "enablePhotos", s.enablePhotos)}
            ${this.renderToggle("enableVideos", "enableVideos", s.enableVideos)}
            ${this.renderToggle("enableGifs", "enableGifs", s.enableGifs)}
            ${this.renderToggle("showSaveAllBar", "showSaveAllBar", s.showSaveAllBar)}
          </div>
        </div>

        <details class="fold">
          <summary data-i18n="appearanceMore">${this.escapeHtml(this.msg("appearanceMore"))}</summary>
          <div class="fold-body">
            <div class="field-grid">
              <label class="field">
                <span class="field-label" data-i18n="theme">${this.escapeHtml(this.msg("theme"))}</span>
                <select data-setting="theme">
                  <option value="auto" data-i18n="themeAuto" ${s.theme === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("themeAuto"))}</option>
                  <option value="light" data-i18n="themeLight" ${s.theme === "light" ? "selected" : ""}>${this.escapeHtml(this.msg("themeLight"))}</option>
                  <option value="dim" data-i18n="themeDim" ${s.theme === "dim" ? "selected" : ""}>${this.escapeHtml(this.msg("themeDim"))}</option>
                  <option value="dark" data-i18n="themeDark" ${s.theme === "dark" ? "selected" : ""}>${this.escapeHtml(this.msg("themeDark"))}</option>
                </select>
              </label>
              <label class="field">
                <span class="field-label" data-i18n="buttonSize">${this.escapeHtml(this.msg("buttonSize"))}</span>
                <select data-setting="buttonSize">
                  <option value="standard" data-i18n="sizeStandard" ${s.buttonSize === "standard" ? "selected" : ""}>${this.escapeHtml(this.msg("sizeStandard"))}</option>
                  <option value="compact" data-i18n="sizeCompact" ${s.buttonSize === "compact" ? "selected" : ""}>${this.escapeHtml(this.msg("sizeCompact"))}</option>
                </select>
              </label>
            </div>
            <label class="field">
              <span class="field-label" data-i18n="buttonVisibility">${this.escapeHtml(this.msg("buttonVisibility"))}</span>
              <select data-setting="buttonVisibility">
                <option value="always" data-i18n="visAlways" ${s.buttonVisibility === "always" ? "selected" : ""}>${this.escapeHtml(this.msg("visAlways"))}</option>
                <option value="auto" data-i18n="visAuto" ${s.buttonVisibility === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("visAuto"))}</option>
                <option value="hover" data-i18n="visHover" ${s.buttonVisibility === "hover" ? "selected" : ""}>${this.escapeHtml(this.msg("visHover"))}</option>
              </select>
            </label>
            <div class="toggle-list">
              ${this.renderToggle("showMediaTypeBadge", "showMediaTypeBadge", s.showMediaTypeBadge)}
              ${this.renderToggle("showFloatingTrigger", "showFloatingTrigger", s.showFloatingTrigger)}
            </div>
          </div>
        </details>
      </div>
    `;
    }
    renderSavePanel(s) {
      return `
      <div class="tab-panel ${this.activeTab === "download" ? "active" : ""}" id="xms-panel-download" role="tabpanel" aria-labelledby="xms-tab-download" data-panel="download">
        <div class="field-grid">
          <label class="field">
            <span class="field-label" data-i18n="imageFormat">${this.escapeHtml(this.msg("imageFormat"))}</span>
            <select data-setting="imageFormat">
              <option value="original" data-i18n="fmtOriginal" ${s.imageFormat === "original" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtOriginal"))}</option>
              <option value="jpg" data-i18n="fmtJpg" ${s.imageFormat === "jpg" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtJpg"))}</option>
              <option value="webp" data-i18n="fmtWebp" ${s.imageFormat === "webp" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtWebp"))}</option>
            </select>
            <span class="field-hint" data-i18n="imageFormatHint">${this.escapeHtml(this.msg("imageFormatHint"))}</span>
          </label>
          <label class="field">
            <span class="field-label" data-i18n="videoQuality">${this.escapeHtml(this.msg("videoQuality"))}</span>
            <select data-setting="videoQuality">
              <option value="highest" data-i18n="vidHighest" ${s.videoQuality === "highest" ? "selected" : ""}>${this.escapeHtml(this.msg("vidHighest"))}</option>
              <option value="balanced" data-i18n="vidBalanced" ${s.videoQuality === "balanced" ? "selected" : ""}>${this.escapeHtml(this.msg("vidBalanced"))}</option>
            </select>
          </label>
        </div>

        <label class="field">
          <span class="field-label" data-i18n="maxConcurrency">${this.escapeHtml(this.msg("maxConcurrency"))}</span>
          <div class="range-row">
            <input type="range" min="1" max="6" step="1" data-setting="maxConcurrency" style="--range-pct:${this.rangeFill(s.maxConcurrency, 1, 6)}" value="${s.maxConcurrency}" />
            <span class="range-val" data-role="concurrency-val">${s.maxConcurrency}</span>
          </div>
        </label>

        <div class="field">
          <span class="field-label" data-i18n="shortcutsHeading">${this.escapeHtml(this.msg("shortcutsHeading"))}</span>
          ${this.renderShortcutList(s)}
          <label class="field">
            <span class="field-label" data-i18n="lightboxShortcut">${this.escapeHtml(this.msg("lightboxShortcut"))}</span>
            <select data-setting="lightboxShortcut">
              <option value="s" data-i18n="shortcutOptionS" ${s.lightboxShortcut === "s" ? "selected" : ""}>${this.escapeHtml(this.msg("shortcutOptionS"))}</option>
              <option value="alt+shift+s" data-i18n="shortcutOptionAltShiftS" ${s.lightboxShortcut === "alt+shift+s" ? "selected" : ""}>${this.escapeHtml(this.msg("shortcutOptionAltShiftS"))}</option>
              <option value="ctrl+shift+s" data-i18n="shortcutOptionCtrlShiftS" ${s.lightboxShortcut === "ctrl+shift+s" ? "selected" : ""}>${this.escapeHtml(this.msg("shortcutOptionCtrlShiftS"))}</option>
              <option value="off" data-i18n="shortcutOptionOff" ${s.lightboxShortcut === "off" ? "selected" : ""}>${this.escapeHtml(this.msg("shortcutOptionOff"))}</option>
            </select>
          </label>
          <div class="toggle-list">
            ${this.renderToggle("shiftClickCopiesUrl", "shiftClickCopiesUrl", s.shiftClickCopiesUrl)}
            ${this.renderToggle("rightClickCopiesUrl", "rightClickCopiesUrl", s.rightClickCopiesUrl)}
          </div>
        </div>

        <details class="fold">
          <summary data-i18n="advancedHeading">${this.escapeHtml(this.msg("advancedHeading"))}</summary>
          <div class="fold-body">
            <label class="field">
              <span class="field-label" data-i18n="downloadEngine">${this.escapeHtml(this.msg("downloadEngine"))}</span>
              <select data-setting="downloadEngine">
                <option value="auto" data-i18n="engineAuto" ${s.downloadEngine === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("engineAuto"))}</option>
                <option value="gm_xhr" data-i18n="engineGmXhr" ${s.downloadEngine === "gm_xhr" ? "selected" : ""}>${this.escapeHtml(this.msg("engineGmXhr"))}</option>
                <option value="fetch" data-i18n="engineFetch" ${s.downloadEngine === "fetch" ? "selected" : ""}>${this.escapeHtml(this.msg("engineFetch"))}</option>
                <option value="gm_download" data-i18n="engineGmDownload" ${s.downloadEngine === "gm_download" ? "selected" : ""}>${this.escapeHtml(this.msg("engineGmDownload"))}</option>
              </select>
            </label>
            <div class="toggle-list" data-role="gm-save-as" ${s.downloadEngine !== "gm_download" ? "hidden" : ""}>
              ${this.renderToggle("gmDownloadSaveAs", "gmDownloadSaveAs", s.gmDownloadSaveAs)}
            </div>
            <div class="toggle-list">
              ${this.renderToggle("enableSyndicationFallback", "enableSyndicationFallback", s.enableSyndicationFallback)}
            </div>
            <div class="section-heading" data-i18n="enhancementsHeading">${this.escapeHtml(this.msg("enhancementsHeading"))}</div>
            <span class="field-hint" data-i18n="enhancementsHint">${this.escapeHtml(this.msg("enhancementsHint"))}</span>
            <div class="toggle-list">
              ${this.renderToggle("directLinks", "directLinks", s.directLinks)}
              ${this.renderToggle("expandCarouselGrid", "expandCarouselGrid", s.expandCarouselGrid)}
              ${this.renderToggle("highlightVisitedLinks", "highlightVisitedLinks", s.highlightVisitedLinks)}
              ${this.renderToggle("cleanPageTitle", "cleanPageTitle", s.cleanPageTitle)}
            </div>
          </div>
        </details>
      </div>
    `;
    }
    renderFilenamePanel(s) {
      const previewName = this.computePreviewFilename(s);
      const presetButtons = FILENAME_PRESETS.map((p) => {
        const active = s.filenameTemplate === p.template;
        return `<button type="button" class="chip${active ? " active" : ""}" aria-pressed="${active ? "true" : "false"}" data-preset="${this.escapeAttr(p.template)}" data-i18n="${p.labelKey}">${this.escapeHtml(this.msg(p.labelKey))}</button>`;
      }).join("");
      const tokenButtons = TEMPLATE_TOKEN_DEFS.map((def) => `<button type="button" class="chip token-chip" data-token="${def.token}" title="${this.escapeAttr(def.token)}"><span class="token-label" data-i18n="${def.labelKey}">${this.escapeHtml(this.msg(def.labelKey))}</span><span class="token-code">${def.token}</span></button>`).join("");
      return `
      <div class="tab-panel ${this.activeTab === "filename" ? "active" : ""}" id="xms-panel-filename" role="tabpanel" aria-labelledby="xms-tab-filename" data-panel="filename">
        <div class="field">
          <span class="field-label" data-i18n="presets">${this.escapeHtml(this.msg("presets"))}</span>
          <div class="chip-row">${presetButtons}</div>
        </div>

        <label class="field">
          <span class="field-label" data-i18n="templateLabel">${this.escapeHtml(this.msg("templateLabel"))}</span>
          <input type="text" data-setting="filenameTemplate" value="${this.escapeAttr(s.filenameTemplate)}" />
          <span class="field-hint" data-i18n="templateHint">${this.escapeHtml(this.msg("templateHint"))}</span>
        </label>

        <div class="chip-row">${tokenButtons}</div>

        <div class="field">
          <span class="field-label" data-i18n="previewLabel">${this.escapeHtml(this.msg("previewLabel"))}</span>
          <div class="preview-box" data-role="filename-preview">${this.escapeHtml(previewName)}</div>
        </div>

        <label class="field">
          <span class="field-label" data-i18n="dateTimezone">${this.escapeHtml(this.msg("dateTimezone"))}</span>
          <select data-setting="dateTimezone">
            <option value="utc" data-i18n="tzUtc" ${s.dateTimezone === "utc" ? "selected" : ""}>${this.escapeHtml(this.msg("tzUtc"))}</option>
            <option value="local" data-i18n="tzLocal" ${s.dateTimezone === "local" ? "selected" : ""}>${this.escapeHtml(this.msg("tzLocal"))}</option>
          </select>
        </label>
      </div>
    `;
    }
    renderHistoryPanel(s, stats, diag) {
      const capabilities = [];
      if (diag.hasGmXhr)
        capabilities.push("GM_xhr");
      if (diag.hasGmDownload)
        capabilities.push("GM_download");
      if (diag.hasClipboard)
        capabilities.push("GM_clipboard");
      if (capabilities.length === 0)
        capabilities.push("Web APIs");
      const queryIds = diag.capturedQueryIds.length > 0 ? diag.capturedQueryIds.slice(0, 4).join(", ") : this.msg("diagFallbackReady");
      return `
      <div class="tab-panel ${this.activeTab === "history" ? "active" : ""}" id="xms-panel-history" role="tabpanel" aria-labelledby="xms-tab-history" data-panel="history">
        <div class="stats-grid">
          <div class="stat-card" data-kind="images">
            <span class="stat-icon" aria-hidden="true">${ICONS.image}</span>
            <span class="stat-copy">
              <span class="stat-label" data-i18n="statImages">${this.escapeHtml(this.msg("statImages"))}</span>
              <span class="stat-value" data-stat="images">${stats.images}</span>
            </span>
          </div>
          <div class="stat-card" data-kind="videos">
            <span class="stat-icon" aria-hidden="true">${ICONS.video}</span>
            <span class="stat-copy">
              <span class="stat-label" data-i18n="statVideos">${this.escapeHtml(this.msg("statVideos"))}</span>
              <span class="stat-value" data-stat="videos">${stats.videos}</span>
            </span>
          </div>
        </div>

        <label class="field">
          <span class="field-label" data-i18n="historyMode">${this.escapeHtml(this.msg("historyMode"))}</span>
          <select data-setting="historyMode">
            <option value="media" data-i18n="histByMedia" ${s.historyMode === "media" ? "selected" : ""}>${this.escapeHtml(this.msg("histByMedia"))}</option>
            <option value="tweet" data-i18n="histByTweet" ${s.historyMode === "tweet" ? "selected" : ""}>${this.escapeHtml(this.msg("histByTweet"))}</option>
          </select>
        </label>

        <div class="field">
          <span class="field-label" data-i18n="historyActions">${this.escapeHtml(this.msg("historyActions"))}</span>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" data-action="export" data-i18n="exportHistory">${this.escapeHtml(this.msg("exportHistory"))}</button>
            <button type="button" class="btn" data-action="import">${this.escapeHtml(this.msg("importHistory"))}</button>
            <button type="button" class="btn" data-action="merge" data-i18n="mergeHistory">${this.escapeHtml(this.msg("mergeHistory"))}</button>
            <button type="button" class="btn btn-danger" data-action="clear">${this.escapeHtml(this.msg("clearHistory"))}</button>
          </div>
          <span class="field-hint" data-i18n="historyCompatibleHint">${this.escapeHtml(this.msg("historyCompatibleHint"))}</span>
        </div>

        <details class="fold">
          <summary data-i18n="diagnosticsHeading">${this.escapeHtml(this.msg("diagnosticsHeading"))}</summary>
          <div class="fold-body">
            <div class="diag-table">
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagVersion">${this.escapeHtml(this.msg("diagVersion"))}</span>
                <span class="diag-val" data-diag="version">v${this.escapeHtml(APP_VERSION)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagManager">${this.escapeHtml(this.msg("diagManager"))}</span>
                <span class="diag-val" data-diag="manager">${this.escapeHtml(diag.manager)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="statCachedTweets">${this.escapeHtml(this.msg("statCachedTweets"))}</span>
                <span class="diag-val" data-diag="cachedTweets">${diag.cachedTweets}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="statStorage">${this.escapeHtml(this.msg("statStorage"))}</span>
                <span class="diag-val" data-diag="storage">${this.escapeHtml(diag.storageBackend.toUpperCase())}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagInterceptor">${this.escapeHtml(this.msg("diagInterceptor"))}</span>
                <span class="diag-val ${diag.interceptorActive ? "diag-ok" : ""}" data-diag="interceptor">
                  ${this.escapeHtml(diag.interceptorActive ? this.msg("diagActive") : this.msg("diagInactive"))} (${diag.interceptedResponses})
                </span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagQueryIds">${this.escapeHtml(this.msg("diagQueryIds"))}</span>
                <span class="diag-val" data-diag="queryIds">${this.escapeHtml(queryIds)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagCapabilities">${this.escapeHtml(this.msg("diagCapabilities"))}</span>
                <span class="diag-val" data-diag="capabilities">${this.escapeHtml(capabilities.join(" · "))}</span>
              </div>
            </div>
          </div>
        </details>
      </div>
    `;
    }
    renderPositionPreview(s) {
      return `
      <div
        class="pos-preview"
        data-role="pos-preview"
        data-preview-corner="${s.buttonCorner}"
        style="--preview-ox:${s.buttonOffsetX};--preview-oy:${s.buttonOffsetY}"
      >
        <div class="pos-preview-stage" aria-hidden="true">
          <span class="pos-preview-btn">${ICONS.download}</span>
        </div>
        <div class="corner-picker" role="group" data-i18n-aria="buttonCorner" aria-label="${this.escapeAttr(this.msg("buttonCorner"))}">
          ${this.renderCornerCell("top-left", s.buttonCorner, "cornerTopLeft")}
          ${this.renderCornerCell("top-right", s.buttonCorner, "cornerTopRight")}
          ${this.renderCornerCell("bottom-left", s.buttonCorner, "cornerBottomLeft")}
          ${this.renderCornerCell("bottom-right", s.buttonCorner, "cornerBottomRight")}
        </div>
      </div>
    `;
    }
    renderShortcutList(s) {
      return `
      <div class="shortcut-list">
        <div class="shortcut-row">
          <span class="shortcut-keys"><kbd>Alt</kbd><kbd>S</kbd></span>
          <span data-i18n="shortcutSettings">${this.escapeHtml(this.msg("shortcutSettings"))}</span>
        </div>
        <div class="shortcut-row">
          <span class="shortcut-keys" data-role="lightbox-shortcut-keys">${this.renderLightboxShortcutKeysHtml(s.lightboxShortcut)}</span>
          <span data-i18n="shortcutLightbox">${this.escapeHtml(this.msg("shortcutLightbox"))}</span>
        </div>
        <div class="shortcut-row">
          <span class="shortcut-keys"><kbd>Shift</kbd><kbd data-i18n="shortcutShiftKeyOrClick">${this.escapeHtml(this.msg("shortcutShiftKeyOrClick"))}</kbd></span>
          <span data-i18n="shortcutShiftClick">${this.escapeHtml(this.msg("shortcutShiftClick"))}</span>
        </div>
      </div>
    `;
    }
    renderToggle(key, labelKey, checked) {
      return `
      <label class="toggle-row">
        <span class="toggle-text" data-i18n="${labelKey}">${this.escapeHtml(this.msg(labelKey))}</span>
        <span class="switch">
          <input type="checkbox" data-setting="${key}" ${checked ? "checked" : ""} />
          <span class="switch-track"></span>
        </span>
      </label>
    `;
    }
    renderCornerCell(corner, current, labelKey) {
      const pressed = corner === current;
      return `<button type="button" class="corner-cell" data-corner="${corner}" data-i18n-aria="${labelKey}" aria-pressed="${pressed ? "true" : "false"}" aria-label="${this.escapeAttr(this.msg(labelKey))}"></button>`;
    }
    bindModalEvents() {
      if (!this.modalBackdrop)
        return;
      const tabs = Array.from(this.modalBackdrop.querySelectorAll(".tab"));
      const activateTab = (tabBtn) => {
        this.activeTab = tabBtn.dataset.tab || "general";
        this.confirmClearPending = false;
        this.confirmResetPending = false;
        this.confirmReplacePending = false;
        this.syncModalTab();
        this.syncConfirmButtons();
        if (this.activeTab === "history") {
          this.syncModalStatsAndDiagnostics();
        }
        tabBtn.focus();
      };
      tabs.forEach((tabBtn, index) => {
        tabBtn.tabIndex = tabBtn.getAttribute("aria-selected") === "true" ? 0 : -1;
        tabBtn.addEventListener("click", () => activateTab(tabBtn));
        tabBtn.addEventListener("keydown", (event) => {
          let nextIndex = null;
          if (event.key === "ArrowRight")
            nextIndex = (index + 1) % tabs.length;
          else if (event.key === "ArrowLeft")
            nextIndex = (index - 1 + tabs.length) % tabs.length;
          else if (event.key === "Home")
            nextIndex = 0;
          else if (event.key === "End")
            nextIndex = tabs.length - 1;
          if (nextIndex === null)
            return;
          event.preventDefault();
          activateTab(tabs[nextIndex]);
        });
      });
      this.modalBackdrop.querySelectorAll('[data-action="close"]').forEach((el) => {
        el.addEventListener("click", () => this.closeModal());
      });
      this.modalBackdrop.querySelector('[data-action="show-fab"]')?.addEventListener("click", () => {
        this.callbacks.updateSettings({ showFloatingTrigger: true });
        this.syncFabVisibility();
        this.syncModalSettings();
        this.modalBackdrop?.querySelector('select[data-setting="locale"]')?.focus();
      });
      this.modalBackdrop.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
        if (!this.confirmResetPending) {
          this.confirmResetPending = true;
          this.syncConfirmButtons();
          return;
        }
        this.confirmResetPending = false;
        const previous = { ...this.callbacks.getSettings() };
        this.callbacks.resetSettings();
        this.syncModal();
        this.showToast({
          id: "xms-reset",
          kind: "info",
          title: this.msg("resetDone"),
          actionLabel: this.msg("undo"),
          inModal: true,
          retry: () => {
            this.callbacks.updateSettings(previous);
            this.refreshLocale();
            this.syncFabVisibility();
            this.syncModal();
            this.modalBackdrop?.querySelector('[data-action="reset"]')?.focus();
          }
        });
      });
      this.modalBackdrop.querySelectorAll("[data-setting]").forEach((input) => {
        const key = input.dataset.setting;
        const evName = input.type === "text" || input.type === "range" ? "input" : "change";
        input.addEventListener(evName, () => {
          let value;
          if (input instanceof HTMLInputElement && input.type === "checkbox") {
            value = input.checked;
          } else if (input instanceof HTMLInputElement && input.type === "range") {
            value = Number(input.value);
            input.style.setProperty("--range-pct", this.rangeFill(Number(input.value), Number(input.min || 0), Number(input.max || 100)));
            const badge = input.parentElement?.querySelector(".range-val");
            if (badge)
              badge.textContent = String(value);
          } else {
            value = input.value;
          }
          this.callbacks.updateSettings({ [key]: value });
          if (key === "locale") {
            this.refreshLocale();
          } else if (key === "filenameTemplate" || key === "dateTimezone" || key === "imageFormat") {
            this.updateFilenamePreview();
          } else if (key === "showFloatingTrigger") {
            this.syncFabVisibility();
            const callout = this.modalBackdrop?.querySelector('[data-role="fab-hidden-callout"]');
            if (callout)
              callout.hidden = Boolean(value);
          } else if (key === "buttonOffsetX" || key === "buttonOffsetY") {
            this.syncPositionPreview();
          } else if (key === "downloadEngine") {
            const extra = this.modalBackdrop?.querySelector('[data-role="gm-save-as"]');
            extra?.toggleAttribute("hidden", value !== "gm_download");
          } else if (key === "lightboxShortcut") {
            this.syncLightboxShortcutDisplay(this.callbacks.getSettings().lightboxShortcut);
          }
        });
      });
      this.modalBackdrop.querySelectorAll("[data-corner]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const corner = btn.dataset.corner;
          this.callbacks.updateSettings({ buttonCorner: corner });
          this.modalBackdrop?.querySelectorAll("[data-corner]").forEach((el) => {
            el.setAttribute("aria-pressed", el === btn ? "true" : "false");
          });
          const preview = this.modalBackdrop?.querySelector("[data-role='pos-preview']");
          if (preview)
            preview.dataset.previewCorner = corner;
        });
      });
      this.modalBackdrop.querySelectorAll("[data-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tmpl = btn.dataset.preset || DEFAULT_SETTINGS.filenameTemplate;
          this.callbacks.updateSettings({ filenameTemplate: tmpl });
          const input = this.modalBackdrop?.querySelector('input[data-setting="filenameTemplate"]');
          if (input)
            input.value = tmpl;
          this.updateFilenamePreview();
        });
      });
      this.modalBackdrop.querySelectorAll("[data-token]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tok = btn.dataset.token || "";
          const input = this.modalBackdrop?.querySelector('input[data-setting="filenameTemplate"]');
          if (!input)
            return;
          const start = input.selectionStart ?? input.value.length;
          const end = input.selectionEnd ?? input.value.length;
          const next = input.value.slice(0, start) + tok + input.value.slice(end);
          input.value = next;
          input.focus();
          input.setSelectionRange(start + tok.length, start + tok.length);
          this.callbacks.updateSettings({ filenameTemplate: next });
          this.updateFilenamePreview();
        });
      });
      this.modalBackdrop.querySelector('[data-action="export"]')?.addEventListener("click", () => {
        this.callbacks.onExportHistory();
      });
      this.modalBackdrop.querySelector('[data-action="import"]')?.addEventListener("click", () => {
        if (!this.confirmReplacePending) {
          this.confirmReplacePending = true;
          this.syncConfirmButtons();
          return;
        }
        this.confirmReplacePending = false;
        this.syncConfirmButtons();
        this.pickJsonFile("replace");
      });
      this.modalBackdrop.querySelector('[data-action="merge"]')?.addEventListener("click", () => {
        this.pickJsonFile("merge");
      });
      const clearBtn = this.modalBackdrop.querySelector('[data-action="clear"]');
      clearBtn?.addEventListener("click", async () => {
        if (!this.confirmClearPending) {
          this.confirmClearPending = true;
          this.syncConfirmButtons();
          return;
        }
        this.confirmClearPending = false;
        await this.callbacks.onClearHistory();
        this.syncModalStatsAndDiagnostics();
        this.syncConfirmButtons();
      });
    }
    syncPositionPreview() {
      const preview = this.modalBackdrop?.querySelector("[data-role='pos-preview']");
      if (!preview)
        return;
      const s = this.callbacks.getSettings();
      preview.style.setProperty("--preview-ox", String(s.buttonOffsetX));
      preview.style.setProperty("--preview-oy", String(s.buttonOffsetY));
    }
    rangeFill(value, min, max) {
      const ratio = max === min ? 0 : (value - min) / (max - min);
      return `${Math.min(100, Math.max(0, Math.round(ratio * 100)))}%`;
    }
    pickJsonFile(mode) {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.style.display = "none";
      document.body.appendChild(input);
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        input.remove();
        if (!file)
          return;
        await this.callbacks.onImportHistory(file, mode);
        if (this.isOpen) {
          this.syncModalStatsAndDiagnostics();
          this.syncConfirmButtons();
        }
      });
      input.click();
    }
    updateFilenamePreview() {
      const s = this.callbacks.getSettings();
      const previewEl = this.modalBackdrop?.querySelector('[data-role="filename-preview"]');
      if (previewEl) {
        previewEl.textContent = this.computePreviewFilename(s);
      }
      this.modalBackdrop?.querySelectorAll("[data-preset]").forEach((btn) => {
        const active = btn.dataset.preset === s.filenameTemplate;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
    computePreviewFilename(s) {
      return renderFilename(s.filenameTemplate || DEFAULT_SETTINGS.filenameTemplate, {
        site: "x",
        author: "SpaceX",
        authorName: "SpaceX Official",
        authorId: "2126661000000000001",
        tweetId: "2126661268379426976",
        mediaId: "2126661200000000001",
        mediaName: "HYNrHZ_XUAAtPhd",
        index: 1,
        type: "photo",
        date: "2026-11-28T15:55:00Z",
        timezone: s.dateTimezone,
        ext: s.imageFormat === "webp" ? "webp" : "jpg"
      });
    }
    escapeHtml(str) {
      return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    escapeAttr(str) {
      return this.escapeHtml(str).replace(/'/g, "&#39;");
    }
  }

  // src/main.ts
  class XMediaSaverApp {
    compat = new CompatLayer;
    cache = new TweetCache(2000);
    interceptor = new NetworkInterceptor(this.compat, this.cache);
    history = new HistoryManager(this.compat);
    resolver = new MediaResolver(this.compat, this.cache, this.interceptor);
    settings = { ...DEFAULT_SETTINGS };
    themeObserver;
    downloader;
    ui;
    domEngine;
    boot() {
      this.interceptor.start();
      const initDataPromise = this.loadState();
      const mountWhenReady = () => {
        initDataPromise.then(() => this.mountApp());
      };
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mountWhenReady, { once: true });
      } else {
        mountWhenReady();
      }
    }
    async loadState() {
      const saved = await this.compat.getValue(STORAGE_KEYS.settings, {});
      this.settings = { ...DEFAULT_SETTINGS, ...saved };
      this.settings.buttonOffsetX = clampButtonOffset(this.settings.buttonOffsetX, DEFAULT_SETTINGS.buttonOffsetX);
      this.settings.buttonOffsetY = clampButtonOffset(this.settings.buttonOffsetY, DEFAULT_SETTINGS.buttonOffsetY);
      this.settings.lightboxShortcut = normalizeLightboxShortcut(this.settings.lightboxShortcut, DEFAULT_SETTINGS.lightboxShortcut);
      await this.history.init();
    }
    mountApp() {
      this.themeObserver = new ThemeObserver(this.settings.theme);
      this.themeObserver.start();
      this.downloader = new DownloadService(this.compat, this.history, this.resolver, () => this.settings);
      this.ui = new UiController({
        getSettings: () => this.settings,
        updateSettings: (patch) => this.updateSettings(patch),
        resetSettings: () => this.resetSettings(),
        getHistoryStats: () => this.history.getStats(),
        getDiagnostics: () => this.getDiagnostics(),
        onExportHistory: () => this.exportHistory(),
        onImportHistory: (file, mode) => this.importHistory(file, mode),
        onClearHistory: () => this.clearHistory()
      });
      const initialTheme = this.themeObserver.getTheme();
      document.documentElement.dataset.xmsTheme = initialTheme;
      this.ui.mount(initialTheme);
      this.themeObserver.onChange((nextTheme) => {
        document.documentElement.dataset.xmsTheme = nextTheme;
        this.ui.setTheme(nextTheme);
      });
      this.downloader.queue.onChange((active, queued) => {
        this.ui.setQueueCount(active + queued);
      });
      this.domEngine = new DomEngine({
        compat: this.compat,
        history: this.history,
        cache: this.cache,
        downloader: this.downloader,
        ui: this.ui,
        getSettings: () => this.settings
      });
      this.interceptor.setOnTweetsCaptured((tweets) => this.domEngine?.refreshButtonsFromCache(tweets));
      this.domEngine.start();
      const locale = resolveLocale(this.settings.locale);
      this.compat.registerMenuCommand(t(locale, "menuOpenSettings"), () => {
        this.ui.openModal();
      });
      window.__XMS__ = {
        version: APP_VERSION,
        openSettings: () => this.ui.openModal(),
        closeSettings: () => this.ui.closeModal(),
        getDiagnostics: () => this.getDiagnostics(),
        getHistoryStats: () => this.history.getStats(),
        getSettings: () => ({ ...this.settings }),
        updateSettings: (patch) => this.updateSettings(patch),
        ingestGraphQL: (url, json) => this.interceptor.handleCapturedPayload(url, json),
        recomputeTheme: () => this.themeObserver.recompute()
      };
    }
    updateSettings(patch) {
      this.settings = { ...this.settings, ...patch };
      if (patch.buttonOffsetX !== undefined) {
        this.settings.buttonOffsetX = clampButtonOffset(patch.buttonOffsetX, DEFAULT_SETTINGS.buttonOffsetX);
      }
      if (patch.buttonOffsetY !== undefined) {
        this.settings.buttonOffsetY = clampButtonOffset(patch.buttonOffsetY, DEFAULT_SETTINGS.buttonOffsetY);
      }
      if (patch.lightboxShortcut !== undefined) {
        this.settings.lightboxShortcut = normalizeLightboxShortcut(patch.lightboxShortcut, DEFAULT_SETTINGS.lightboxShortcut);
      }
      this.compat.setValue(STORAGE_KEYS.settings, this.settings);
      if (patch.theme !== undefined) {
        this.themeObserver.setPreference(this.settings.theme);
        const resolvedTheme = this.themeObserver.getTheme();
        document.documentElement.dataset.xmsTheme = resolvedTheme;
        this.ui.setTheme(resolvedTheme);
      }
      if (patch.maxConcurrency !== undefined) {
        this.downloader.queue.setMaxConcurrency(this.settings.maxConcurrency);
      }
      this.domEngine.applySettingsToDocument();
    }
    resetSettings() {
      this.updateSettings({ ...DEFAULT_SETTINGS });
      this.ui.refreshLocale();
      this.ui.syncFabVisibility();
    }
    getDiagnostics() {
      const net = this.interceptor.getStats();
      return {
        version: APP_VERSION,
        manager: this.compat.managerName,
        storageBackend: this.compat.storageBackend,
        hasGmXhr: this.compat.hasGmXhr,
        hasGmDownload: this.compat.hasGmDownload,
        hasClipboard: this.compat.hasGmClipboard,
        interceptorActive: net.active,
        interceptedResponses: net.interceptedResponses,
        cachedTweets: this.cache.size,
        capturedQueryIds: net.capturedQueryIds,
        resolvedTheme: this.themeObserver ? this.themeObserver.getTheme() : "dark"
      };
    }
    exportHistory() {
      const locale = resolveLocale(this.settings.locale);
      const payload = this.history.exportPayload();
      const { dateCompact } = formatDateParts(new Date, this.settings.dateTimezone);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      this.compat.saveBlobToDisk(blob, `x-media-saver-history-${dateCompact}.json`);
      this.ui.showToast({
        id: "hist-export",
        kind: "success",
        title: t(locale, "toastHistoryExported"),
        inModal: true
      });
    }
    async importHistory(file, mode) {
      const locale = resolveLocale(this.settings.locale);
      try {
        const json = JSON.parse(await file.text());
        if (mode === "replace") {
          await this.history.replaceFromJson(json);
          this.ui.showToast({
            id: "hist-import",
            kind: "success",
            title: t(locale, "toastHistoryImported"),
            inModal: true
          });
        } else {
          await this.history.mergeFromJson(json);
          this.ui.showToast({
            id: "hist-merge",
            kind: "success",
            title: t(locale, "toastHistoryMerged"),
            inModal: true
          });
        }
      } catch {
        this.ui.showToast({
          id: "hist-err",
          kind: "error",
          title: t(locale, "toastInvalidFile"),
          inModal: true
        });
      }
    }
    async clearHistory() {
      const locale = resolveLocale(this.settings.locale);
      await this.history.clear();
      this.ui.showToast({
        id: "hist-clear",
        kind: "info",
        title: t(locale, "toastHistoryCleared"),
        inModal: true
      });
    }
  }
  var globalGuard = window;
  if (!globalGuard.__XMS_BOOTED__) {
    globalGuard.__XMS_BOOTED__ = true;
    new XMediaSaverApp().boot();
  }
})();

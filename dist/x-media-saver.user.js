// ==UserScript==
// @name         X Media Saver
// @name:zh-CN   X (Twitter) 图片视频一键下载保存
// @name:zh-TW   X (Twitter) 圖片影片一鍵下載儲存
// @name:ja      X (Twitter) 画像・動画ダウンローダー
// @name:ko      X (Twitter) 이미지·동영상 다운로더
// @namespace    https://github.com/Shirolin/x-media-saver
// @version      1.0.9
// @description  Download Twitter / X images, videos, GIFs, and galleries in one click. Original or local JPG/WebP, highest-bitrate MP4, batch Save All.
// @description:zh-CN 一键下载 Twitter / X（推特）图片、视频、GIF 和组图。原图或本机转 JPG/WebP，最高码率 MP4，支持批量保存。
// @description:zh-TW 一鍵下載 Twitter / X（推特）圖片、影片、GIF 與組圖。原圖或本機轉 JPG/WebP，最高位元率 MP4，支援批次儲存。
// @description:ja    Twitter / X の画像・動画・GIF・ギャラリーをワンクリック保存。原寸または JPG/WebP、最高ビットレート MP4、一括保存。
// @description:ko    Twitter / X 이미지, 동영상, GIF, 갤러리를 원클릭 저장. 원본 또는 로컬 JPG/WebP, 최고 비트레이트 MP4, 일괄 저장.
// @author       Shirolin
// @license      MIT
// @homepageURL  https://github.com/Shirolin/x-media-saver
// @supportURL   https://github.com/Shirolin/x-media-saver/issues
// @icon         https://raw.githubusercontent.com/Shirolin/x-media-saver/main/docs/images/icon.svg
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
        const blob = new Blob(chunks, {
          type: contentType.split(";")[0] || "application/octet-stream"
        });
        return {
          blob,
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
            onload: (res) => {
              const status = Number(res.status ?? 0);
              if (status < 200 || status >= 300) {
                reject(new Error(`HTTP ${status}`));
                return;
              }
              try {
                resolve(JSON.parse(res.responseText));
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
  var APP_VERSION = "1.0.9";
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
  var TEMPLATE_TOKENS = [
    "{site}",
    "{author}",
    "{date}",
    "{dateCompact}",
    "{time}",
    "{tweetId}",
    "{index}",
    "{mediaName}",
    "{mediaId}",
    "{type}",
    "{sample}",
    "{ext}"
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
  var DEFAULT_SETTINGS = {
    theme: "auto",
    locale: "auto",
    buttonCorner: "top-right",
    buttonOffsetX: 10,
    buttonOffsetY: 10,
    buttonVisibility: "auto",
    buttonSize: "standard",
    enablePhotos: true,
    enableVideos: true,
    enableGifs: true,
    showSaveAllBar: true,
    showFloatingTrigger: true,
    showMediaTypeBadge: true,
    shiftClickCopiesUrl: true,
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
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    historyCheck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21a9 9 0 1 0-9-9"/><path d="M3 12v4h4"/><path d="m9 12 2 2 4-4"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 9-6 6"/><path d="m9 9 6 6"/><circle cx="12" cy="12" r="9"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 8 4.5-8 4.5-8-4.5Z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 16.5 8 4.5 8-4.5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
  };

  // src/i18n.ts
  var zhCN = {
    appName: "X Media Saver",
    menuOpenSettings: "打开 X Media Saver 设置",
    settingsTitle: "X Media Saver",
    settingsSubtitle: "修改即时生效",
    close: "关闭",
    resetDefaults: "恢复默认",
    resetDone: "已恢复默认设置",
    tabGeneral: "常规与外观",
    tabFilename: "命名模板",
    tabDownload: "下载与兼容",
    tabHistory: "历史与诊断",
    theme: "界面主题",
    themeAuto: "跟随 X 主题",
    themeLight: "浅色",
    themeDim: "暗蓝 (Dim)",
    themeDark: "纯黑 (Dark)",
    language: "界面语言",
    langAuto: "自动检测",
    buttonCorner: "下载按钮位置",
    buttonCornerHint: "换角落或加大边距，避免和其他脚本重叠。",
    cornerTopRight: "右上角",
    cornerTopLeft: "左上角",
    cornerBottomRight: "右下角",
    cornerBottomLeft: "左下角",
    buttonOffsetX: "水平边距",
    buttonOffsetY: "垂直边距",
    buttonVisibility: "按钮显示方式",
    visAuto: "智能（桌面悬停 / 触屏常显）",
    visHover: "悬停媒体时显示",
    visAlways: "始终淡显",
    buttonSize: "按钮尺寸",
    sizeStandard: "标准 (34px)",
    sizeCompact: "紧凑 (28px)",
    mediaTypesHeading: "识别的媒体类型",
    mediaTypesHint: "关闭后不再显示对应下载按钮。",
    enablePhotos: "图片",
    enableVideos: "视频",
    enableGifs: "GIF",
    showSaveAllBar: "多图/视频推文显示「保存全部」快捷按钮",
    showFloatingTrigger: "右下角显示悬浮设置入口",
    showMediaTypeBadge: "按钮显示媒体类型角标 (GIF / MP4 / 数量)",
    shiftClickCopiesUrl: "按住 Shift 点击（或右键）复制原图/视频直链",
    presets: "推荐预设",
    presetOrdered: "有序增强（推荐）",
    presetClassic: "Click'n'Save 经典",
    presetCompact: "极简紧凑",
    presetDateFirst: "日期优先",
    templateLabel: "自定义文件名模板",
    templateHint: "点击下方变量快速插入；非法路径字符将自动清洗",
    previewLabel: "实时文件名预览",
    dateTimezone: "日期时区",
    tzUtc: "UTC 标准时间（跨时区一致）",
    tzLocal: "本地时间",
    imageFormat: "图片保存格式",
    imageFormatHint: "JPG / WebP 会在本地转码。",
    fmtOriginal: "保持原始格式（不转码）",
    fmtJpg: "统一转为 JPG",
    fmtWebp: "统一转为 WebP",
    downloadEngine: "下载通道",
    engineAuto: "自动优选（推荐：GM XHR → Fetch）",
    engineGmXhr: "仅 GM_xmlhttpRequest（绕过 Firefox 严格拦截）",
    engineFetch: "原生 Fetch 流式下载",
    engineGmDownload: "GM_download（调用浏览器原生下载器）",
    gmDownloadSaveAs: "使用 GM_download 时弹出「另存为」路径框",
    maxConcurrency: "最大并发下载数",
    videoQuality: "视频画质偏好",
    vidHighest: "最高码率 MP4",
    vidBalanced: "均衡码率 (≤720p 优先)",
    enableSyndicationFallback: "GraphQL 失效时启用公开 Syndication 兜底接口",
    historyMode: "已下载去重粒度",
    histByMedia: "按单个媒体（推荐）",
    histByTweet: "按整条推文",
    enhancementsHeading: "附加增强功能",
    directLinks: "还原推文中的 t.co 短链为直链",
    expandCarouselGrid: "将多图横向轮播展开为 2 列网格",
    highlightVisitedLinks: "高亮已访问的外部链接",
    cleanPageTitle: "优化推文详情页浏览器标题",
    statImages: "已保存图片",
    statVideos: "已保存视频/GIF",
    statCachedTweets: "本次会话已捕获推文",
    statStorage: "当前存储引擎",
    historyActions: "历史记录管理",
    exportHistory: "导出 JSON",
    importHistory: "覆盖导入",
    mergeHistory: "合并导入",
    clearHistory: "清空历史",
    clearHistoryConfirm: "再次点击确认清空",
    historyCompatibleHint: "支持导入本脚本与原版 Twitter Click'n'Save 导出的 JSON 记录。",
    diagnosticsHeading: "运行时兼容性诊断",
    diagManager: "脚本管理器",
    diagInterceptor: "被动网络捕获",
    diagQueryIds: "已自动学习接口",
    diagCapabilities: "可用能力",
    diagActive: "运行中",
    diagInactive: "未启用",
    btnDownloadImage: "保存原图（Shift+点击复制直链）",
    btnDownloadVideo: "保存视频（Shift+点击复制直链）",
    btnDownloadGif: "保存 GIF (MP4)",
    btnDownloadAll: "保存该推文全部媒体",
    btnDownloadedBefore: "历史记录中已保存（点击重新下载）",
    btnDownloadedNow: "刚刚已保存",
    toastCopied: "已复制直链",
    toastCopyFailed: "复制直链失败",
    toastSaved: "保存成功",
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
    menuOpenSettings: "Open X Media Saver Settings",
    settingsTitle: "X Media Saver",
    settingsSubtitle: "Changes apply immediately",
    close: "Close",
    resetDefaults: "Reset defaults",
    resetDone: "Settings restored to defaults",
    tabGeneral: "General & UI",
    tabFilename: "Filename",
    tabDownload: "Download & Compat",
    tabHistory: "History & Diagnostics",
    theme: "Panel theme",
    themeAuto: "Match X theme",
    themeLight: "Light",
    themeDim: "Dim",
    themeDark: "Lights Out (Dark)",
    language: "Language",
    langAuto: "Auto-detect",
    buttonCorner: "Download button position",
    buttonCornerHint: "Pick a corner or inset so it does not overlap other scripts.",
    cornerTopRight: "Top-right",
    cornerTopLeft: "Top-left",
    cornerBottomRight: "Bottom-right",
    cornerBottomLeft: "Bottom-left",
    buttonOffsetX: "Horizontal inset",
    buttonOffsetY: "Vertical inset",
    buttonVisibility: "Button visibility",
    visAuto: "Smart (hover on desktop / visible on touch)",
    visHover: "Reveal on hover",
    visAlways: "Always subtle",
    buttonSize: "Button size",
    sizeStandard: "Standard (34px)",
    sizeCompact: "Compact (28px)",
    mediaTypesHeading: "Recognized media types",
    mediaTypesHint: "Turn a type off to hide its download button.",
    enablePhotos: "Photos",
    enableVideos: "Videos",
    enableGifs: "GIFs",
    showSaveAllBar: 'Show "Save All" button in tweet action bar',
    showFloatingTrigger: "Show floating settings launcher (bottom-right)",
    showMediaTypeBadge: "Show media type badges (GIF / MP4 / count)",
    shiftClickCopiesUrl: "Shift+Click (or right-click) copies direct URL",
    presets: "Presets",
    presetOrdered: "Ordered (Recommended)",
    presetClassic: "Click'n'Save Classic",
    presetCompact: "Compact",
    presetDateFirst: "Date First",
    templateLabel: "Filename template",
    templateHint: "Click a token to insert; illegal path characters are sanitized automatically",
    previewLabel: "Live preview",
    dateTimezone: "Date timezone",
    tzUtc: "UTC (consistent across timezones)",
    tzLocal: "Local time",
    imageFormat: "Saved image format",
    imageFormatHint: "JPG / WebP are re-encoded locally.",
    fmtOriginal: "Keep original (no transcode)",
    fmtJpg: "Convert all photos to JPG",
    fmtWebp: "Convert all photos to WebP",
    downloadEngine: "Download transport",
    engineAuto: "Auto (GM XHR → Fetch fallback)",
    engineGmXhr: "GM_xmlhttpRequest (bypasses Firefox Strict ETP)",
    engineFetch: "Native Fetch streaming",
    engineGmDownload: "GM_download (native download manager)",
    gmDownloadSaveAs: 'Prompt "Save As" dialog when using GM_download',
    maxConcurrency: "Max concurrent downloads",
    videoQuality: "Video quality",
    vidHighest: "Highest bitrate MP4",
    vidBalanced: "Balanced (≤720p preferred)",
    enableSyndicationFallback: "Enable public Syndication fallback when GraphQL fails",
    historyMode: "History deduplication granularity",
    histByMedia: "Per media item (recommended)",
    histByTweet: "Per tweet ID",
    enhancementsHeading: "Optional X enhancements",
    directLinks: "Expand t.co short links into direct URLs",
    expandCarouselGrid: "Expand multimedia carousel into a 2-column grid",
    highlightVisitedLinks: "Highlight visited external links",
    cleanPageTitle: "Clean tweet page browser title",
    statImages: "Saved Images",
    statVideos: "Saved Videos/GIFs",
    statCachedTweets: "Session Tweets Cached",
    statStorage: "Storage Backend",
    historyActions: "History Backup",
    exportHistory: "Export JSON",
    importHistory: "Replace Import",
    mergeHistory: "Merge Import",
    clearHistory: "Clear History",
    clearHistoryConfirm: "Click again to confirm",
    historyCompatibleHint: "Compatible with both X Media Saver and Twitter Click'n'Save JSON exports.",
    diagnosticsHeading: "Runtime Diagnostics",
    diagManager: "Userscript Manager",
    diagInterceptor: "Passive Network Capture",
    diagQueryIds: "Auto-learned Endpoints",
    diagCapabilities: "Available Grants",
    diagActive: "Active",
    diagInactive: "Inactive",
    btnDownloadImage: "Save original image (Shift+Click to copy URL)",
    btnDownloadVideo: "Save video (Shift+Click to copy URL)",
    btnDownloadGif: "Save GIF (MP4)",
    btnDownloadAll: "Save all media in this post",
    btnDownloadedBefore: "Already saved in history (click to download again)",
    btnDownloadedNow: "Saved just now",
    toastCopied: "Copied direct URL",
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
    menuOpenSettings: "X Media Saver 設定を開く",
    settingsTitle: "X Media Saver",
    settingsSubtitle: "変更はすぐに反映されます",
    close: "閉じる",
    resetDefaults: "初期値に戻す",
    resetDone: "設定を初期値に戻しました",
    tabGeneral: "一般・外観",
    tabFilename: "ファイル名",
    tabDownload: "ダウンロード・互換",
    tabHistory: "履歴・診断",
    theme: "テーマ",
    themeAuto: "X のテーマに連動",
    themeLight: "ライト",
    themeDim: "ダークブルー (Dim)",
    themeDark: "ブラック (Dark)",
    language: "表示言語",
    langAuto: "自動検出",
    buttonCorner: "ダウンロードボタン位置",
    buttonCornerHint: "四隅や余白を変えて、他のスクリプトと重ならないようにします。",
    cornerTopRight: "右上",
    cornerTopLeft: "左上",
    cornerBottomRight: "右下",
    cornerBottomLeft: "左下",
    buttonOffsetX: "水平余白",
    buttonOffsetY: "垂直余白",
    buttonVisibility: "ボタン表示モード",
    visAuto: "自動（PCホバー / タッチ常時）",
    visHover: "ホバー時のみ表示",
    visAlways: "常に控えめに表示",
    buttonSize: "ボタンサイズ",
    sizeStandard: "標準 (34px)",
    sizeCompact: "コンパクト (28px)",
    mediaTypesHeading: "対象メディア",
    mediaTypesHint: "オフにすると、その種類のボタンは出ません。",
    enablePhotos: "画像",
    enableVideos: "動画",
    enableGifs: "GIF",
    showSaveAllBar: "ツイート下部に「すべて保存」ボタンを表示",
    showFloatingTrigger: "右下に設定フローティングボタンを表示",
    showMediaTypeBadge: "メディア種別バッジを表示 (GIF / MP4 / 枚数)",
    shiftClickCopiesUrl: "Shift+クリック（または右クリック）で直リンクをコピー",
    presets: "プリセット",
    presetOrdered: "連番付き（推奨）",
    presetClassic: "Click'n'Save クラシック",
    presetCompact: "コンパクト",
    presetDateFirst: "日付優先",
    templateLabel: "ファイル名テンプレート",
    templateHint: "変数チップをクリックして挿入できます。禁止文字は自動除去されます",
    previewLabel: "リアルタイムプレビュー",
    dateTimezone: "日付のタイムゾーン",
    tzUtc: "UTC（タイムゾーン非依存）",
    tzLocal: "ローカル時刻",
    imageFormat: "保存する画像形式",
    imageFormatHint: "JPG / WebP はローカルで再エンコードします。",
    fmtOriginal: "オリジナルのまま（変換しない）",
    fmtJpg: "すべて JPG に変換",
    fmtWebp: "すべて WebP に変換",
    downloadEngine: "ダウンロード方式",
    engineAuto: "自動選択（GM XHR → Fetch）",
    engineGmXhr: "GM_xmlhttpRequest（Firefox 厳格保護回避）",
    engineFetch: "標準 Fetch ストリーミング",
    engineGmDownload: "GM_download（ブラウザ標準ダウンローダー）",
    gmDownloadSaveAs: "GM_download 使用時に保存先ダイアログを表示",
    maxConcurrency: "最大同時ダウンロード数",
    videoQuality: "動画品質",
    vidHighest: "最高ビットレート MP4",
    vidBalanced: "バランス (720p 以下優先)",
    enableSyndicationFallback: "GraphQL 失敗時に公開 Syndication API を使用",
    historyMode: "保存済み判定の単位",
    histByMedia: "メディア単位（推奨）",
    histByTweet: "ツイート ID 単位",
    enhancementsHeading: "補助機能",
    directLinks: "t.co 短縮リンクを直リンクに展開",
    expandCarouselGrid: "複数メディアカルーセルを 2 列グリッド展開",
    highlightVisitedLinks: "訪問済み外部リンクを強調表示",
    cleanPageTitle: "ツイート詳細のページタイトルを整理",
    statImages: "保存済み画像",
    statVideos: "保存済み動画/GIF",
    statCachedTweets: "取得済みツイート",
    statStorage: "ストレージ",
    historyActions: "履歴バックアップ",
    exportHistory: "JSON エクスポート",
    importHistory: "上書きインポート",
    mergeHistory: "マージインポート",
    clearHistory: "履歴を消去",
    clearHistoryConfirm: "もう一度クリックで確定",
    historyCompatibleHint: "本スクリプトおよび Twitter Click'n'Save の JSON 形式に対応しています。",
    diagnosticsHeading: "ランタイム診断",
    diagManager: "スクリプトマネージャー",
    diagInterceptor: "ネットワーク自動取得",
    diagQueryIds: "学習済みエンドポイント",
    diagCapabilities: "利用可能な権限",
    diagActive: "有効",
    diagInactive: "無効",
    btnDownloadImage: "オリジナル画像を保存 (Shift+クリックでURLコピー)",
    btnDownloadVideo: "動画を保存 (Shift+クリックでURLコピー)",
    btnDownloadGif: "GIF (MP4) を保存",
    btnDownloadAll: "この投稿の全メディアを保存",
    btnDownloadedBefore: "保存済み（クリックで再保存）",
    btnDownloadedNow: "保存完了",
    toastCopied: "直リンクをコピーしました",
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
    menuOpenSettings: "開啟 X Media Saver 設定",
    settingsTitle: "X Media Saver",
    settingsSubtitle: "修改立即生效",
    close: "關閉",
    resetDefaults: "還原預設",
    resetDone: "已還原為預設設定",
    tabGeneral: "一般與外觀",
    tabFilename: "命名範本",
    tabDownload: "下載與相容",
    tabHistory: "歷史與診斷",
    theme: "介面主題",
    themeAuto: "跟隨 X 主題",
    themeLight: "淺色",
    themeDim: "暗藍 (Dim)",
    themeDark: "純黑 (Dark)",
    language: "介面語言",
    langAuto: "自動偵測",
    buttonCorner: "下載按鈕位置",
    buttonCornerHint: "換角落或加大邊距，避免和其他腳本重疊。",
    cornerTopRight: "右上角",
    cornerTopLeft: "左上角",
    cornerBottomRight: "右下角",
    cornerBottomLeft: "左下角",
    buttonOffsetX: "水平邊距",
    buttonOffsetY: "垂直邊距",
    buttonVisibility: "按鈕顯示方式",
    visAuto: "智慧（桌面懸停 / 觸控常顯）",
    visHover: "懸停媒體時顯示",
    visAlways: "始終淡顯",
    buttonSize: "按鈕尺寸",
    sizeStandard: "標準 (34px)",
    sizeCompact: "緊湊 (28px)",
    mediaTypesHeading: "辨識的媒體類型",
    mediaTypesHint: "關閉後不再顯示對應下載按鈕。",
    enablePhotos: "圖片",
    enableVideos: "影片",
    enableGifs: "GIF",
    showSaveAllBar: "多圖/影片推文顯示「全部儲存」快捷按鈕",
    showFloatingTrigger: "右下角顯示懸浮設定入口",
    showMediaTypeBadge: "按鈕顯示媒體類型角標 (GIF / MP4 / 數量)",
    shiftClickCopiesUrl: "按住 Shift 點選（或右鍵）複製原圖/影片直連",
    presets: "推薦預設",
    presetOrdered: "有序增強（建議）",
    presetClassic: "Click'n'Save 經典",
    presetCompact: "極簡緊湊",
    presetDateFirst: "日期優先",
    templateLabel: "自訂檔名範本",
    templateHint: "點選下方變數快速插入；非法路徑字元將自動清洗",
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
    engineAuto: "自動優選（建議：GM XHR → Fetch）",
    engineGmXhr: "僅 GM_xmlhttpRequest（略過 Firefox 嚴格攔截）",
    engineFetch: "原生 Fetch 串流下載",
    engineGmDownload: "GM_download（呼叫瀏覽器原生下載器）",
    gmDownloadSaveAs: "使用 GM_download 時彈出「另存新檔」路徑框",
    maxConcurrency: "最大並行下載數",
    videoQuality: "影片畫質偏好",
    vidHighest: "最高位元率 MP4",
    vidBalanced: "均衡位元率 (≤720p 優先)",
    enableSyndicationFallback: "GraphQL 失效時啟用公開 Syndication 備援介面",
    historyMode: "已下載去重粒度",
    histByMedia: "依單一媒體（建議）",
    histByTweet: "依整則推文",
    enhancementsHeading: "附加增強功能",
    directLinks: "還原推文中的 t.co 短網址為直連",
    expandCarouselGrid: "將多圖橫向輪播展開為 2 欄網格",
    highlightVisitedLinks: "醒目提示已造訪的外部連結",
    cleanPageTitle: "優化推文詳情頁瀏覽器標題",
    statImages: "已儲存圖片",
    statVideos: "已儲存影片/GIF",
    statCachedTweets: "本次工作階段已擷取推文",
    statStorage: "目前儲存引擎",
    historyActions: "歷史紀錄管理",
    exportHistory: "匯出 JSON",
    importHistory: "覆蓋匯入",
    mergeHistory: "合併匯入",
    clearHistory: "清空歷史",
    clearHistoryConfirm: "再次點選確認清空",
    historyCompatibleHint: "支援匯入本腳本與原版 Twitter Click'n'Save 匯出的 JSON 紀錄。",
    diagnosticsHeading: "執行階段相容性診斷",
    diagManager: "腳本管理器",
    diagInterceptor: "被動網路擷取",
    diagQueryIds: "已自動學習介面",
    diagCapabilities: "可用能力",
    diagActive: "執行中",
    diagInactive: "未啟用",
    btnDownloadImage: "儲存原圖（Shift+點選複製直連）",
    btnDownloadVideo: "儲存影片（Shift+點選複製直連）",
    btnDownloadGif: "儲存 GIF (MP4)",
    btnDownloadAll: "儲存該推文全部媒體",
    btnDownloadedBefore: "歷史紀錄中已儲存（點選重新下載）",
    btnDownloadedNow: "剛剛已儲存",
    toastCopied: "已複製直連",
    toastCopyFailed: "複製直連失敗",
    toastSaved: "儲存成功",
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
    menuOpenSettings: "X Media Saver 설정 열기",
    settingsTitle: "X Media Saver",
    settingsSubtitle: "변경 사항이 바로 적용됩니다",
    close: "닫기",
    resetDefaults: "기본값으로 되돌리기",
    resetDone: "설정을 기본값으로 되돌렸습니다",
    tabGeneral: "일반 및 모양",
    tabFilename: "파일 이름",
    tabDownload: "다운로드 및 호환",
    tabHistory: "기록 및 진단",
    theme: "패널 테마",
    themeAuto: "X 테마 따르기",
    themeLight: "라이트",
    themeDim: "어두운 파랑 (Dim)",
    themeDark: "블랙 (Dark)",
    language: "언어",
    langAuto: "자동 감지",
    buttonCorner: "다운로드 버튼 위치",
    buttonCornerHint: "모서리나 여백을 바꿔 다른 스크립트와 겹치지 않게 하세요.",
    cornerTopRight: "오른쪽 위",
    cornerTopLeft: "왼쪽 위",
    cornerBottomRight: "오른쪽 아래",
    cornerBottomLeft: "왼쪽 아래",
    buttonOffsetX: "가로 여백",
    buttonOffsetY: "세로 여백",
    buttonVisibility: "버튼 표시 방식",
    visAuto: "스마트 (데스크톱은 호버 / 터치는 항상 표시)",
    visHover: "미디어에 올렸을 때 표시",
    visAlways: "항상 은은하게 표시",
    buttonSize: "버튼 크기",
    sizeStandard: "표준 (34px)",
    sizeCompact: "작게 (28px)",
    mediaTypesHeading: "인식할 미디어 종류",
    mediaTypesHint: "끄면 해당 종류의 다운로드 버튼이 나오지 않습니다.",
    enablePhotos: "이미지",
    enableVideos: "동영상",
    enableGifs: "GIF",
    showSaveAllBar: "여러 장/동영상 게시물에 「모두 저장」 버튼 표시",
    showFloatingTrigger: "오른쪽 아래에 설정 플로팅 버튼 표시",
    showMediaTypeBadge: "버튼에 미디어 종류 배지 표시 (GIF / MP4 / 개수)",
    shiftClickCopiesUrl: "Shift+클릭(또는 우클릭)으로 원본 이미지/동영상 직링크 복사",
    presets: "추천 프리셋",
    presetOrdered: "순서 강화 (권장)",
    presetClassic: "Click'n'Save 클래식",
    presetCompact: "최소 구성",
    presetDateFirst: "날짜 우선",
    templateLabel: "사용자 지정 파일 이름 템플릿",
    templateHint: "아래 변수를 클릭해 삽입합니다. 경로에 쓸 수 없는 문자는 자동으로 제거됩니다",
    previewLabel: "실시간 파일 이름 미리보기",
    dateTimezone: "날짜 시간대",
    tzUtc: "UTC (시간대와 관계없이 동일)",
    tzLocal: "로컬 시간",
    imageFormat: "이미지 저장 형식",
    imageFormatHint: "JPG / WebP는 기기에서 다시 인코딩합니다.",
    fmtOriginal: "원본 유지 (변환 없음)",
    fmtJpg: "모두 JPG로 변환",
    fmtWebp: "모두 WebP로 변환",
    downloadEngine: "다운로드 방식",
    engineAuto: "자동 선택 (권장: GM XHR → Fetch)",
    engineGmXhr: "GM_xmlhttpRequest만 (Firefox 엄격 차단 우회)",
    engineFetch: "네이티브 Fetch 스트리밍",
    engineGmDownload: "GM_download (브라우저 기본 다운로더)",
    gmDownloadSaveAs: "GM_download 사용 시 「다른 이름으로 저장」 대화상자 표시",
    maxConcurrency: "최대 동시 다운로드 수",
    videoQuality: "동영상 화질",
    vidHighest: "최고 비트레이트 MP4",
    vidBalanced: "균형 (720p 이하 우선)",
    enableSyndicationFallback: "GraphQL 실패 시 공개 Syndication 대체 API 사용",
    historyMode: "중복 저장 판정 단위",
    histByMedia: "미디어 항목별 (권장)",
    histByTweet: "게시물 ID별",
    enhancementsHeading: "추가 기능",
    directLinks: "게시물의 t.co 짧은 링크를 직링크로 펼치기",
    expandCarouselGrid: "여러 장 가로 캐러셀을 2열 격자로 펼치기",
    highlightVisitedLinks: "방문한 외부 링크 강조",
    cleanPageTitle: "게시물 상세 페이지 브라우저 제목 정리",
    statImages: "저장한 이미지",
    statVideos: "저장한 동영상/GIF",
    statCachedTweets: "이 세션에서 수집한 게시물",
    statStorage: "현재 저장소",
    historyActions: "기록 관리",
    exportHistory: "JSON 내보내기",
    importHistory: "덮어써서 가져오기",
    mergeHistory: "병합해서 가져오기",
    clearHistory: "기록 지우기",
    clearHistoryConfirm: "한 번 더 클릭해 확인",
    historyCompatibleHint: "이 스크립트와 Twitter Click'n'Save에서 내보낸 JSON을 가져올 수 있습니다.",
    diagnosticsHeading: "런타임 호환성 진단",
    diagManager: "스크립트 관리자",
    diagInterceptor: "수동 네트워크 캡처",
    diagQueryIds: "자동 학습한 엔드포인트",
    diagCapabilities: "사용 가능한 권한",
    diagActive: "실행 중",
    diagInactive: "꺼짐",
    btnDownloadImage: "원본 이미지 저장 (Shift+클릭으로 직링크 복사)",
    btnDownloadVideo: "동영상 저장 (Shift+클릭으로 직링크 복사)",
    btnDownloadGif: "GIF (MP4) 저장",
    btnDownloadAll: "이 게시물의 모든 미디어 저장",
    btnDownloadedBefore: "기록에 이미 저장됨 (클릭하면 다시 다운로드)",
    btnDownloadedNow: "방금 저장됨",
    toastCopied: "직링크를 복사했습니다",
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
  function normalizePhotoUrl(url, size = "orig", forceJpg = false) {
    try {
      const u = new URL(url);
      if (!u.pathname.includes("/media/"))
        return url;
      const extMatch = u.pathname.match(/^(.*\/media\/[^/.:]+)\.(jpg|jpeg|png|webp|avif)(?::[a-z0-9_]+)?$/i);
      if (extMatch) {
        const basePath = extMatch[1];
        let fmt = extMatch[2].toLowerCase();
        if (fmt === "jpeg")
          fmt = "jpg";
        if (forceJpg && fmt === "webp")
          fmt = "jpg";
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
      return { screenName: "unknown", displayName: "unknown" };
    }
    const screenName = userResult?.core?.screen_name || userResult?.legacy?.screen_name || userResult?.screen_name || "unknown";
    const displayName = userResult?.core?.name || userResult?.legacy?.name || userResult?.name || screenName;
    return { screenName: String(screenName), displayName: String(displayName) };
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
      result.push({
        mediaId,
        mediaKey,
        type: kind,
        index: i + 1,
        typeIndex,
        previewUrl,
        downloadUrl: downloadUrl || previewUrl,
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
    if (node.__typename === "TweetWithVisibilityResults" && node.tweet) {
      return node.tweet;
    }
    if (node.tweet && typeof node.tweet === "object" && (node.tweet.legacy || node.tweet.rest_id)) {
      return node.tweet;
    }
    if (node.legacy && (node.rest_id || node.legacy.id_str)) {
      return node;
    }
    return null;
  }
  function extractTweetRecord(rawNode) {
    const node = unwrapTweetNode(rawNode);
    if (!node)
      return null;
    const legacy = node.legacy;
    const tweetId = String(node.rest_id || legacy?.id_str || "");
    if (!tweetId || !/^\d+$/.test(tweetId))
      return null;
    const userRes = node.core?.user_results?.result;
    const { screenName, displayName } = extractUserNames(userRes);
    let rawMedias = [];
    if (Array.isArray(legacy?.extended_entities?.media) && legacy.extended_entities.media.length > 0) {
      rawMedias = legacy.extended_entities.media;
    } else if (Array.isArray(legacy?.entities?.media) && legacy.entities.media.length > 0) {
      rawMedias = legacy.entities.media;
    } else {
      rawMedias = extractUnifiedCardMedias(node);
    }
    const medias = parseMediaEntities(rawMedias);
    const quotedNode = unwrapTweetNode(node.quoted_status_result?.result);
    const quotedTweetId = quotedNode ? String(quotedNode.rest_id || quotedNode.legacy?.id_str || "") : undefined;
    return {
      tweetId,
      author: screenName,
      authorName: displayName,
      createdAt: legacy?.created_at ? String(legacy.created_at) : undefined,
      fullText: legacy?.full_text ? String(legacy.full_text) : undefined,
      medias,
      quotedTweetId: quotedTweetId || undefined,
      cachedAt: Date.now()
    };
  }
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
          walk(obj[i], depth + 1);
        }
        return;
      }
      const record = extractTweetRecord(obj);
      if (record) {
        const existing = found.get(record.tweetId);
        if (!existing || record.medias.length > existing.medias.length || existing.author === "unknown" && record.author !== "unknown") {
          found.set(record.tweetId, record);
        }
      }
      const keys = Object.keys(obj);
      for (let i = 0;i < keys.length; i++) {
        const val = obj[keys[i]];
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
    function parseOne(t) {
      if (!t || typeof t !== "object")
        return null;
      const tweetId = String(t.id_str || t.id || "");
      if (!tweetId)
        return null;
      const author = String(t.user?.screen_name || "unknown");
      const authorName = String(t.user?.name || author);
      const rawMedias = Array.isArray(t.mediaDetails) ? t.mediaDetails : Array.isArray(t.photos) ? t.photos.map((p, i) => ({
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
        createdAt: t.created_at ? String(t.created_at) : undefined,
        fullText: t.text ? String(t.text) : undefined,
        medias,
        quotedTweetId: t.quoted_tweet?.id_str ? String(t.quoted_tweet.id_str) : undefined,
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
        const article = innerElem.closest('article, [data-testid="tweet"]');
        return {
          tweetId: info.tweetId,
          author: info.author,
          url: directAnchor.href,
          tweetElement: article,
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
      const url = new URL(`${host}/i/api/graphql/${queryId}/TweetResultByRestId`);
      url.searchParams.set("variables", JSON.stringify({
        tweetId,
        withCommunity: false,
        includePromotedContent: false,
        withVoice: false
      }));
      url.searchParams.set("features", learned?.features || JSON.stringify(DEFAULT_GRAPHQL_FEATURES));
      url.searchParams.set("fieldToggles", learned?.fieldToggles || JSON.stringify(DEFAULT_FIELD_TOGGLES));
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
          const byMediaId = videos.find((m) => m.mediaId === posterKey || extractMediaKeyFromUrl(m.previewUrl) === posterKey);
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
  --xms-warn: #f59e0b;
  --xms-error: #f4212e;
}

html[data-xms-size="compact"] {
  --xms-btn-size: 28px;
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
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #ffffff;
  background: rgba(0, 0, 0, 0.58);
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

/* Always-subtle visibility mode */
html[data-xms-visibility="always"] .xms-btn {
  opacity: 0.78;
  transform: scale(1);
}

/* Touch / coarse pointer auto-visibility */
@media (hover: none), (pointer: coarse) {
  html[data-xms-visibility="auto"] .xms-btn {
    opacity: 0.88;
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

.xms-btn[data-state="saved-before"] {
  background: rgba(29, 155, 240, 0.86);
  border-color: rgba(255, 255, 255, 0.35);
}

.xms-btn[data-state="saved-now"] {
  background: rgba(0, 186, 124, 0.92);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn[data-state="warning"] {
  background: rgba(245, 158, 11, 0.92);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn[data-state="error"] {
  background: rgba(244, 33, 46, 0.92);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn-icon {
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

/* Circular SVG progress ring */
.xms-ring {
  position: absolute;
  inset: -2px;
  width: calc(100% + 4px);
  height: calc(100% + 4px);
  pointer-events: none;
  opacity: 0;
  transform: rotate(-90deg);
  transition: opacity 120ms ease;
}

.xms-btn[data-state="downloading"] .xms-ring,
.xms-btn[data-state="queued"] .xms-ring {
  opacity: 1;
}

.xms-ring-track {
  fill: none;
  stroke: rgba(255, 255, 255, 0.2);
  stroke-width: 2.5;
}

.xms-ring-fill {
  fill: none;
  stroke: var(--xms-accent);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-dasharray: 94.25;
  stroke-dashoffset: var(--xms-ring-offset, 94.25);
  transition: stroke-dashoffset 120ms linear;
}

.xms-btn[data-state="queued"] .xms-ring-fill {
  stroke-dashoffset: 68;
  animation: xms-spin 1s linear infinite;
  transform-origin: center;
}

@keyframes xms-spin {
  to {
    transform: rotate(360deg);
  }
}

/* Same 20×20 slot as bookmark/share. Count is a corner glyph, not extra width. */
.xms-save-all-btn {
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  margin: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  user-select: none;
  flex: none;
  vertical-align: middle;
  position: relative;
}

.xms-save-all-icon {
  position: relative;
  display: block;
  width: 20px;
  height: 20px;
}

.xms-save-all-icon::before {
  content: "";
  position: absolute;
  inset: -7px;
  border-radius: 9999px;
  background: transparent;
  pointer-events: none;
}

.xms-save-all-btn svg {
  width: 20px;
  height: 20px;
  display: block;
}

.xms-save-all-count {
  position: absolute;
  right: -1px;
  bottom: -1px;
  z-index: 1;
  box-sizing: border-box;
  min-width: 10px;
  height: 10px;
  padding: 0 2px;
  border-radius: 999px;
  font-size: 8px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 10px;
  text-align: center;
  color: inherit;
  background: currentColor;
  -webkit-text-fill-color: #fff;
  pointer-events: none;
}

.xms-save-all-btn[data-digits="2"] .xms-save-all-count {
  font-size: 7px;
  min-width: 12px;
}

.xms-save-all-btn:hover {
  color: var(--xms-accent);
}

.xms-save-all-btn:hover .xms-save-all-icon::before {
  background: rgba(29, 155, 240, 0.1);
}

.xms-save-all-btn:focus {
  outline: none;
}

.xms-save-all-btn:focus-visible .xms-save-all-icon::before {
  background: rgba(29, 155, 240, 0.1);
}

.xms-save-all-btn[data-state="downloading"] {
  color: var(--xms-accent);
}

.xms-save-all-btn[data-state="saved-now"] {
  color: var(--xms-success);
}

html[data-xms-save-all="false"] .xms-save-all-btn {
  display: none !important;
}

/* Optional live enhancement: Highlight visited external links */
html[data-xms-visited="true"] a[href^="http"]:visited {
  color: #f59e0b !important;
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
  .xms-ring,
  .xms-ring-fill,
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

.root {
  --accent: #1d9bf0;
  --accent-hover: #1a8cd8;
  --accent-soft: rgba(29, 155, 240, 0.12);
  --success: #00ba7c;
  --success-soft: rgba(0, 186, 124, 0.15);
  --warn: #ffd400;
  --danger: #f4212e;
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
  --text: #e7e9ea;
  --muted: #71767b;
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
  --text: #f7f9f9;
  --muted: #8b98a5;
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
  --text: #0f1419;
  --muted: #536471;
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
  border: 1px solid var(--border);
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

.fab-label {
  display: none;
}

.fab:hover {
  transform: scale(1.04);
  border-color: var(--accent);
  background: var(--surface-hover);
}

.fab:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.fab-icon {
  width: 17px;
  height: 17px;
  display: inline-flex;
  color: var(--accent);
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
  background: var(--accent);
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

/* Toast Stack */
.toast-stack {
  position: fixed;
  right: 16px;
  bottom: 68px;
  z-index: 2147483001;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(320px, calc(100vw - 32px));
  pointer-events: none;
}

.toast {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 14px 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  background: var(--bg);
  color: var(--text);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
  animation: toast-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.toast[data-kind="success"] { border-left-color: var(--success); }
.toast[data-kind="warning"] { border-left-color: var(--warn); }
.toast[data-kind="error"] { border-left-color: var(--danger); }

@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.toast-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.toast-title {
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}

.toast-dot {
  display: none;
}

.toast-detail {
  font-size: 12px;
  color: var(--muted);
  word-break: break-all;
}

.toast-bar {
  height: 3px;
  border-radius: 9999px;
  background: var(--surface-hover);
  overflow: hidden;
  margin-top: 4px;
}

.toast-bar-fill {
  height: 100%;
  background: var(--accent);
  transition: width 140ms linear;
}

.toast-retry {
  all: unset;
  cursor: pointer;
  padding: 3px 9px;
  border-radius: 9999px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-soft);
}
.toast-retry:hover {
  background: var(--accent);
  color: #fff;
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

.header-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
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

.version-pill {
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
  padding: 0;
  background: none;
}

.modal-subtitle {
  display: none;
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
  background: var(--accent);
}

/* Panel Body */
.modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}

.tab-panel {
  display: none;
  flex-direction: column;
  gap: 16px;
}

.tab-panel.active {
  display: flex;
}

.section-heading {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
  margin: 4px 0 -4px;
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

.corner-picker {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  width: 120px;
  height: 88px;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  background: var(--border);
}

.corner-cell {
  position: relative;
  border: 0;
  padding: 0;
  background: var(--surface);
  cursor: pointer;
  transition: background-color 120ms ease;
}

.corner-cell:hover {
  background: var(--surface-hover);
}

.corner-cell[aria-pressed="true"] {
  background: rgba(29, 155, 240, 0.28);
}

.corner-cell:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
  z-index: 1;
}

.corner-dot {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--muted);
}

.corner-cell[aria-pressed="true"] .corner-dot {
  background: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.corner-cell[data-corner="top-left"] .corner-dot { top: 8px; left: 8px; }
.corner-cell[data-corner="top-right"] .corner-dot { top: 8px; right: 8px; }
.corner-cell[data-corner="bottom-left"] .corner-dot { bottom: 8px; left: 8px; }
.corner-cell[data-corner="bottom-right"] .corner-dot { bottom: 8px; right: 8px; }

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
  border: 1px solid var(--border);
  background: var(--input-bg);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  outline: none;
  text-overflow: ellipsis;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

select:hover,
input[type="text"]:hover {
  border-color: var(--border-strong);
}

select:focus,
input[type="text"]:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-soft);
}

.root[data-theme="light"] select,
.root[data-theme="light"] input[type="text"] {
  background: #ffffff;
  border-color: #cfd9de;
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
  background: #71767b;
  transition: background-color 150ms ease;
}

.root[data-theme="light"] .switch-track {
  background: #cfd9de;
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
  background: var(--accent);
}

.switch input:checked + .switch-track::after {
  transform: translateX(18px);
}

.switch input:focus-visible + .switch-track {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* Chips & Presets */
.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  padding: 6px 12px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
}

.chip:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.chip.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
  font-weight: 600;
}

.token-chip {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  padding: 4px 8px;
}

.preview-box {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  color: var(--accent);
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
  accent-color: var(--accent);
  background: var(--border-strong);
  border-radius: 9999px;
  -webkit-appearance: none;
  appearance: none;
}

.range-row input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--accent);
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1px rgba(29, 155, 240, 0.35);
  cursor: pointer;
}

.range-val {
  min-width: 28px;
  text-align: center;
  font-weight: 700;
  font-size: 13px;
  color: var(--accent);
}

/* Stats & Diagnostics */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.stat-card {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.stat-label {
  font-size: 12px;
  color: var(--muted);
}

.stat-value {
  font-size: 18px;
  font-weight: 700;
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
  border: 1px solid var(--border-strong);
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
  border-color: var(--accent);
}

.btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
}

.btn-primary:hover {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
  color: #ffffff;
}

.btn-danger {
  color: var(--danger);
  border-color: rgba(244, 33, 46, 0.35);
  background: var(--danger-soft);
}

.btn-danger:hover {
  background: var(--danger);
  border-color: var(--danger);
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
  color: var(--success);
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

.btn-text {
  all: unset;
  cursor: pointer;
  font-size: 14px;
  font-weight: 700;
  color: var(--accent);
  padding: 8px 4px;
  border-radius: 8px;
}

.btn-text:hover {
  text-decoration: underline;
}

.footer-hint {
  font-size: 13px;
  color: var(--muted);
}

@media (prefers-reduced-motion: reduce) {
  .modal, .toast, .fab, .switch-track::after {
    animation: none !important;
    transition: none !important;
  }
}
`;
  }

  // src/dom-engine.ts
  var MEDIA_URL_RE = /\/(?:media|profile_banners|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//;
  var SKIP_IMAGE_URLS = new Set([
    "https://pbs.twimg.com/media/GxJIrSUagAAK-ZP?format=jpg&name=240x240"
  ]);
  var RING_CIRCUMFERENCE = 94.25;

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
            }
            continue;
          }
          const added = m.addedNodes;
          for (let j = 0;j < added.length; j++) {
            const node = added[j];
            if (node.nodeType === Node.ELEMENT_NODE) {
              this.enqueueRoot(node);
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
      const buttons = document.querySelectorAll(".xms-btn");
      for (let i = 0;i < buttons.length; i++) {
        const btn = buttons[i];
        const meta = this.buttonMeta.get(btn);
        const kind = meta?.kind ?? btn.dataset.kind;
        if (!kind || !isMediaKindEnabled(settings, kind)) {
          btn.remove();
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
    findMediaContainer(elem) {
      const tweetPhoto = elem.closest('[data-testid="tweetPhoto"]');
      if (tweetPhoto)
        return tweetPhoto;
      const videoComp = elem.closest('[data-testid="videoComponent"]');
      if (videoComp?.parentElement)
        return videoComp.parentElement;
      let node = elem.parentElement;
      let fallback = null;
      for (let depth = 0;node && depth < 8 && node !== document.body; depth++, node = node.parentElement) {
        if (node.tagName === "ARTICLE")
          break;
        const cls = typeof node.className === "string" ? node.className : "";
        if (cls.includes("contents"))
          continue;
        if (cls.includes("relative") && (cls.includes("overflow-hidden") || cls.includes("overflow-clip"))) {
          return node;
        }
        if (!fallback)
          fallback = node;
      }
      const mediaAnchor = elem.closest('a[href*="/photo/"], a[href*="/video/"], a[href*="/status/"]');
      if (mediaAnchor && mediaAnchor.contains(elem) && mediaAnchor.querySelector("img, video")) {
        return mediaAnchor;
      }
      return fallback || elem.parentElement || elem;
    }
    handleVideoElement(video) {
      if (this.processedMedia.has(video))
        return;
      this.processedMedia.add(video);
      const poster = video.getAttribute("poster") || "";
      const directSrc = video.currentSrc || video.getAttribute("src") || "";
      const mediaKey = extractMediaKeyFromUrl(poster) || extractMediaKeyFromUrl(directSrc);
      const ctx = resolveDomTweetContext(video);
      const scope = ctx.tweetElement || video.parentElement || document.body;
      const container = this.findMediaContainer(video);
      const isGif = poster.includes("tweet_video_thumb") || directSrc.includes("/tweet_video/") || Boolean(container.querySelector('[aria-label="GIF"], [data-testid="gifBadge"]'));
      const kind = isGif ? "animated_gif" : "video";
      if (!isMediaKindEnabled(this.getSettings(), kind))
        return;
      const existing = this.findExistingButtonForMediaKey(scope, mediaKey);
      if (existing) {
        const meta = this.buttonMeta.get(existing);
        if (meta && (meta.kind === "video" || meta.kind === "animated_gif")) {
          return;
        }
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
      }, alreadySaved, isGif ? "GIF" : "MP4");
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
      const container = this.findMediaContainer(img);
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
      }, alreadySaved, badge);
    }
    mountButton(container, meta, alreadySaved, badgeText) {
      if (!isMediaKindEnabled(this.getSettings(), meta.kind))
        return null;
      container.dataset.xmsWrapper = "true";
      const prevBtn = container.querySelector(":scope > .xms-btn");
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
      const initialState = alreadySaved ? "saved-before" : "idle";
      const locale = resolveLocale(this.getSettings().locale);
      const labelKey = alreadySaved ? "btnDownloadedBefore" : meta.kind === "multi" ? "btnDownloadAll" : meta.kind === "animated_gif" ? "btnDownloadGif" : meta.kind === "video" ? "btnDownloadVideo" : "btnDownloadImage";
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
      const actionBar = article.querySelector('[data-engagement-action="share"]')?.parentElement || article.querySelector('[role="group"]:last-of-type');
      if (!actionBar || actionBar.querySelector(".xms-save-all-btn"))
        return;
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
    setButtonState(btn, state, progressPercent, tooltip) {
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
      const ringFill = btn.querySelector(".xms-ring-fill");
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
        if (!this.getSettings().shiftClickCopiesUrl)
          return;
        const target = ev.target;
        const mediaBtn = target?.closest(".xms-btn");
        if (!mediaBtn)
          return;
        ev.preventDefault();
        ev.stopPropagation();
        this.handleCopyDirectUrl(mediaBtn);
      }, true);
      window.addEventListener("keydown", (ev) => {
        if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey)
          return;
        if (ev.key !== "s" && ev.key !== "S")
          return;
        const active = document.activeElement;
        if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) {
          return;
        }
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
          id: `copy-${Date.now()}`,
          kind: ok ? "success" : "error",
          title: t(locale, ok ? "toastCopied" : "toastCopyFailed"),
          detail: directUrl
        });
      } catch (err) {
        this.ui.showToast({
          id: `copy-err-${Date.now()}`,
          kind: "error",
          title: t(locale, "toastCopyFailed"),
          detail: err instanceof Error ? err.message : String(err)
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
        const freshCtx = resolveDomTweetContext(btn);
        if (freshCtx.tweetId)
          meta.tweetId = freshCtx.tweetId;
        if (freshCtx.author)
          meta.author = freshCtx.author;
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
          const matchedPhoto = cachedTweet?.medias.find((m) => extractMediaKeyFromUrl(m.previewUrl) === meta.mediaKey || extractMediaKeyFromUrl(m.downloadUrl) === meta.mediaKey);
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
            }
          });
        }
        if (outcome.isSample) {
          this.setButtonState(btn, "warning", 100, t(locale, "toastSampleFallback"));
          this.ui.showToast({
            id: `warn-${Date.now()}`,
            kind: "warning",
            title: t(locale, "toastSampleFallback"),
            detail: outcome.filename
          });
        } else {
          this.setButtonState(btn, "saved-now", 100, `${t(locale, "btnDownloadedNow")}: ${outcome.filename}`);
          this.ui.showToast({
            id: `saved-${outcome.filename}`,
            kind: "success",
            title: t(locale, "toastSaved"),
            detail: outcome.filename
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
        title: t(locale, "toastBatchStart"),
        progress: 10
      });
      try {
        const res = await this.downloader.downloadAllFromTweet(meta.tweetId || "", meta.author, [meta.url], (done, total) => {
          const pct = Math.round(done / total * 100);
          this.setButtonState(btn, "downloading", pct, `${done}/${total}`);
          this.ui.showToast({
            id: toastId,
            kind: "progress",
            title: `${t(locale, "toastBatchStart")} (${done}/${total})`,
            progress: pct
          });
        });
        this.setButtonState(btn, res.failed > 0 ? "warning" : "saved-now", 100);
        this.ui.showToast({
          id: toastId,
          kind: res.failed > 0 ? "warning" : "success",
          title: `${t(locale, "toastBatchDone")} (${res.succeeded}/${res.total})`
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.setButtonState(btn, "error", 0, msg);
        this.ui.showToast({
          id: toastId,
          kind: "error",
          title: t(locale, "toastDownloadFailed"),
          detail: msg,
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
        title: `${t(locale, "toastBatchStart")} @${ctx.author || ""}`.trim(),
        progress: 5
      });
      try {
        const res = await this.downloader.downloadAllFromTweet(ctx.tweetId || "", ctx.author, ownPhotos, (done, total) => {
          const pct = Math.round(done / total * 100);
          this.ui.showToast({
            id: toastId,
            kind: "progress",
            title: `${t(locale, "toastBatchStart")} (${done}/${total})`,
            progress: pct
          });
        }, { skipNetworkIfPhotosPresent: !hasVideoInDom });
        saveAllBtn.dataset.state = "saved-now";
        this.ui.showToast({
          id: toastId,
          kind: res.failed > 0 ? "warning" : "success",
          title: `${t(locale, "toastBatchDone")} (${res.succeeded}/${res.total})`
        });
      } catch (err) {
        saveAllBtn.dataset.state = "idle";
        this.ui.showToast({
          id: toastId,
          kind: "error",
          title: t(locale, "toastDownloadFailed"),
          detail: err instanceof Error ? err.message : String(err)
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
              const mediaName = extractMediaNameFromUrl(candidate.url);
              const ext = extensionFromMimeOrUrl(null, candidate.url);
              const filename = renderFilename(settings.filenameTemplate, {
                site: "x",
                author: req.author,
                authorName: req.authorName,
                tweetId: req.tweetId,
                mediaId: req.mediaId || mediaName,
                mediaName,
                index: req.index ?? 1,
                type: req.kind,
                date: req.createdAt || new Date,
                timezone: settings.dateTimezone,
                width: req.width,
                height: req.height,
                isSample: candidate.isSample,
                ext
              });
              await this.compat.saveViaGmDownload(candidate.url, filename, settings.gmDownloadSaveAs, req.onProgress);
              const key = extractMediaKeyFromUrl(candidate.url) || mediaName;
              if (!candidate.isSample) {
                this.history.markImage(key, req.tweetId);
              }
              return {
                filename,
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
          const ext = extensionFromMimeOrUrl("video/mp4", req.url);
          const filename = renderFilename(settings.filenameTemplate, {
            site: "x",
            author: req.author,
            authorName: req.authorName,
            tweetId: req.tweetId,
            mediaId: req.mediaId || mediaName,
            mediaName,
            index: req.index ?? 1,
            type: req.kind,
            date: req.createdAt || new Date,
            timezone: settings.dateTimezone,
            ext
          });
          await this.compat.saveViaGmDownload(req.url, filename, settings.gmDownloadSaveAs, req.onProgress);
          this.history.markVideo(historyKey, req.tweetId);
          return { filename, finalUrl: req.url, isSample: false, bytes: 0 };
        }
        const result = await this.fetchWithRetry(req.url, req.onProgress, 2);
        const ext = extensionFromMimeOrUrl(result.contentType || "video/mp4", req.url);
        const filename = renderFilename(settings.filenameTemplate, {
          site: "x",
          author: req.author,
          authorName: req.authorName,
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
  var NET_CAPTURE_EVENT = "xms:net-capture";
  function buildPageHookSource(eventName) {
    return `(function(){
    if (window.__xmsNetPatched) return;
    window.__xmsNetPatched = true;
    var EVENT = ${JSON.stringify(eventName)};
    function matchUrl(u) {
      return typeof u === "string" && (
        u.indexOf("/i/api/graphql/") !== -1 ||
        u.indexOf("/i/api/2/") !== -1 ||
        u.indexOf("/i/api/1.1/") !== -1
      );
    }
    function emit(url, json, auth) {
      try {
        document.documentElement.dispatchEvent(new CustomEvent(EVENT, {
          bubbles: true,
          detail: JSON.stringify({ url: url, json: json, auth: auth || null })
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
            ret.then(function(res) {
              try {
                if (!res || !res.ok || typeof res.clone !== "function") return;
                var ct = "";
                try { ct = (res.headers && res.headers.get("content-type")) || ""; } catch (e) {}
                if (ct.indexOf("json") === -1) return;
                res.clone().json().then(function(j) { emit(url, j, auth); }).catch(function(){});
              } catch (e) {}
            }).catch(function(){});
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
          if (url && matchUrl(url)) {
            this.addEventListener("load", function() {
              try {
                var rt = this.responseType;
                if (rt && rt !== "" && rt !== "text" && rt !== "json") return;
                if (this.status >= 200 && this.status < 300) {
                  var text = this.responseText;
                  if (text && text.charAt(0) === "{") emit(url, JSON.parse(text), null);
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
    active = false;
    interceptedCount = 0;
    endpoints = new Map;
    capturedAuthorization = null;
    constructor(compat, cache) {
      this.compat = compat;
      this.cache = cache;
    }
    start() {
      if (this.active)
        return;
      this.active = true;
      document.addEventListener(NET_CAPTURE_EVENT, (ev) => {
        try {
          const raw = ev.detail;
          const detail = typeof raw === "string" ? JSON.parse(raw) : raw;
          if (!detail || typeof detail !== "object")
            return;
          this.handleCapturedPayload(detail.url, detail.json, detail.auth || undefined);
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
    handleCapturedPayload(url, json, auth) {
      if (auth && auth.startsWith("Bearer ")) {
        this.capturedAuthorization = auth;
      }
      this.learnEndpointFromUrl(url);
      const tweets = extractTweetsFromGraphQL(json);
      if (tweets.length > 0) {
        this.cache.putMany(tweets);
        this.interceptedCount++;
      }
    }
    learnEndpointFromUrl(rawUrl) {
      try {
        const u = new URL(rawUrl, location.origin);
        const m = u.pathname.match(/\/i\/api\/graphql\/([^/]+)\/([^/?]+)/);
        if (!m)
          return;
        const [, queryId, operation] = m;
        if (queryId && operation) {
          this.endpoints.set(operation, {
            operation,
            queryId,
            features: u.searchParams.get("features") || undefined,
            fieldToggles: u.searchParams.get("fieldToggles") || undefined
          });
        }
      } catch {}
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
  class UiController {
    callbacks;
    host = null;
    shadow = null;
    rootEl = null;
    modalBackdrop = null;
    fabBtn = null;
    fabBadge = null;
    toastStack = null;
    activeTab = "general";
    isOpen = false;
    confirmClearPending = false;
    theme = "dark";
    locale = "zh-CN";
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
      fab.setAttribute("aria-label", this.msg("settingsTitle"));
      fab.innerHTML = `<span class="fab-icon">${ICONS.download}</span><span class="fab-label">XMS</span><span class="fab-badge">0</span>`;
      fab.addEventListener("click", () => this.openModal());
      root.appendChild(fab);
      const toastStack = document.createElement("div");
      toastStack.className = "toast-stack";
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
      this.syncFabVisibility();
      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.isOpen) {
          e.preventDefault();
          this.closeModal();
        } else if (e.altKey && (e.key === "s" || e.key === "S")) {
          e.preventDefault();
          this.toggleModal();
        }
      });
    }
    msg(key) {
      return t(this.locale, key);
    }
    setTheme(theme) {
      this.theme = theme;
      if (this.rootEl) {
        this.rootEl.dataset.theme = theme;
      }
    }
    refreshLocale() {
      this.locale = resolveLocale(this.callbacks.getSettings().locale);
      if (this.isOpen) {
        this.renderModalContent();
      }
    }
    syncFabVisibility() {
      if (!this.fabBtn)
        return;
      const show = this.callbacks.getSettings().showFloatingTrigger;
      this.fabBtn.classList.toggle("hidden", !show);
    }
    setQueueCount(totalBusy) {
      if (!this.fabBadge)
        return;
      this.fabBadge.textContent = String(totalBusy);
      this.fabBadge.classList.toggle("active", totalBusy > 0);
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
      this.isOpen = true;
      this.confirmClearPending = false;
      this.locale = resolveLocale(this.callbacks.getSettings().locale);
      this.renderModalContent();
      this.modalBackdrop.classList.add("open");
    }
    closeModal() {
      if (!this.modalBackdrop)
        return;
      this.isOpen = false;
      this.confirmClearPending = false;
      this.modalBackdrop.classList.remove("open");
    }
    showToast(toast) {
      if (!this.toastStack)
        return;
      const existing = this.toasts.get(toast.id);
      if (existing) {
        if (existing.timer)
          clearTimeout(existing.timer);
        this.updateToastEl(existing.el, toast);
        existing.timer = this.scheduleToastDismiss(toast);
        return;
      }
      const el = document.createElement("div");
      el.className = "toast";
      this.updateToastEl(el, toast);
      this.toastStack.appendChild(el);
      const timer = this.scheduleToastDismiss(toast);
      this.toasts.set(toast.id, { el, timer });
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
    scheduleToastDismiss(toast) {
      if (toast.kind === "progress")
        return null;
      const ms = toast.durationMs ?? (toast.kind === "error" ? 5500 : 2800);
      return setTimeout(() => this.dismissToast(toast.id), ms);
    }
    updateToastEl(el, toast) {
      el.dataset.kind = toast.kind;
      el.innerHTML = "";
      const row = document.createElement("div");
      row.className = "toast-row";
      const title = document.createElement("div");
      title.className = "toast-title";
      const dot = document.createElement("span");
      dot.className = "toast-dot";
      title.appendChild(dot);
      title.appendChild(document.createTextNode(toast.title));
      row.appendChild(title);
      if (toast.retry) {
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "toast-retry";
        retryBtn.textContent = this.msg("retry");
        retryBtn.addEventListener("click", () => {
          this.dismissToast(toast.id);
          toast.retry?.();
        });
        row.appendChild(retryBtn);
      }
      el.appendChild(row);
      if (toast.detail) {
        const detail = document.createElement("div");
        detail.className = "toast-detail";
        detail.textContent = toast.detail;
        el.appendChild(detail);
      }
      if (typeof toast.progress === "number") {
        const bar = document.createElement("div");
        bar.className = "toast-bar";
        const fill = document.createElement("div");
        fill.className = "toast-bar-fill";
        fill.style.width = `${Math.max(0, Math.min(100, toast.progress))}%`;
        bar.appendChild(fill);
        el.appendChild(bar);
      }
    }
    renderModalContent() {
      if (!this.modalBackdrop)
        return;
      const s = this.callbacks.getSettings();
      const stats = this.callbacks.getHistoryStats();
      const diag = this.callbacks.getDiagnostics();
      const previewName = this.computePreviewFilename(s);
      const tabs = [
        { id: "general", label: this.msg("tabGeneral") },
        { id: "filename", label: this.msg("tabFilename") },
        { id: "download", label: this.msg("tabDownload") },
        { id: "history", label: this.msg("tabHistory") }
      ];
      const presetButtons = FILENAME_PRESETS.map((p) => {
        const active = s.filenameTemplate === p.template ? " active" : "";
        return `<button type="button" class="chip${active}" data-preset="${this.escapeAttr(p.template)}">${this.escapeHtml(this.msg(p.labelKey))}</button>`;
      }).join("");
      const tokenButtons = TEMPLATE_TOKENS.map((tok) => `<button type="button" class="chip token-chip" data-token="${tok}">${tok}</button>`).join("");
      const capabilities = [];
      if (diag.hasGmXhr)
        capabilities.push("GM_xhr");
      if (diag.hasGmDownload)
        capabilities.push("GM_download");
      if (diag.hasClipboard)
        capabilities.push("GM_clipboard");
      if (capabilities.length === 0)
        capabilities.push("Web APIs");
      this.modalBackdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="${this.escapeAttr(this.msg("settingsTitle"))}">
        <div class="modal-header">
          <div class="header-title-wrap">
            <div class="header-title-row">
              <h2 class="modal-title">${this.escapeHtml(this.msg("settingsTitle"))}</h2>
              <span class="version-pill">v${this.escapeHtml(APP_VERSION)}</span>
            </div>
          </div>
          <button type="button" class="icon-btn" data-action="close" aria-label="${this.escapeAttr(this.msg("close"))}">
            ${ICONS.close}
          </button>
        </div>

        <div class="tabs" role="tablist">
          ${tabs.map((tab) => `
            <button
              type="button"
              class="tab"
              role="tab"
              data-tab="${tab.id}"
              aria-selected="${tab.id === this.activeTab ? "true" : "false"}"
            >${this.escapeHtml(tab.label)}</button>`).join("")}
        </div>

        <div class="modal-body">
          <!-- TAB 1: GENERAL & UI -->
          <div class="tab-panel ${this.activeTab === "general" ? "active" : ""}" data-panel="general">
            <div class="field-grid">
              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("theme"))}</span>
                <select data-setting="theme">
                  <option value="auto" ${s.theme === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("themeAuto"))}</option>
                  <option value="light" ${s.theme === "light" ? "selected" : ""}>${this.escapeHtml(this.msg("themeLight"))}</option>
                  <option value="dim" ${s.theme === "dim" ? "selected" : ""}>${this.escapeHtml(this.msg("themeDim"))}</option>
                  <option value="dark" ${s.theme === "dark" ? "selected" : ""}>${this.escapeHtml(this.msg("themeDark"))}</option>
                </select>
              </label>

              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("language"))}</span>
                <select data-setting="locale">
                  <option value="auto" ${s.locale === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("langAuto"))}</option>
                  <option value="en" ${s.locale === "en" ? "selected" : ""}>English</option>
                  <option value="zh-CN" ${s.locale === "zh-CN" ? "selected" : ""}>简体中文</option>
                  <option value="zh-TW" ${s.locale === "zh-TW" ? "selected" : ""}>繁體中文</option>
                  <option value="ja" ${s.locale === "ja" ? "selected" : ""}>日本語</option>
                  <option value="ko" ${s.locale === "ko" ? "selected" : ""}>한국어</option>
                </select>
              </label>
            </div>

            <div class="field">
              <span class="field-label">${this.escapeHtml(this.msg("buttonCorner"))}</span>
              <span class="field-hint">${this.escapeHtml(this.msg("buttonCornerHint"))}</span>
              <div class="position-row">
                <div class="corner-picker" role="radiogroup" aria-label="${this.escapeAttr(this.msg("buttonCorner"))}">
                  ${this.renderCornerCell("top-left", s.buttonCorner, this.msg("cornerTopLeft"))}
                  ${this.renderCornerCell("top-right", s.buttonCorner, this.msg("cornerTopRight"))}
                  ${this.renderCornerCell("bottom-left", s.buttonCorner, this.msg("cornerBottomLeft"))}
                  ${this.renderCornerCell("bottom-right", s.buttonCorner, this.msg("cornerBottomRight"))}
                </div>
                <div class="offset-sliders">
                  <label class="field">
                    <span class="field-label">${this.escapeHtml(this.msg("buttonOffsetX"))}</span>
                    <div class="range-row">
                      <input type="range" min="${BUTTON_OFFSET_MIN}" max="${BUTTON_OFFSET_MAX}" step="1" data-setting="buttonOffsetX" value="${s.buttonOffsetX}" />
                      <span class="range-val" data-role="offset-x-val">${s.buttonOffsetX}</span>
                    </div>
                  </label>
                  <label class="field">
                    <span class="field-label">${this.escapeHtml(this.msg("buttonOffsetY"))}</span>
                    <div class="range-row">
                      <input type="range" min="${BUTTON_OFFSET_MIN}" max="${BUTTON_OFFSET_MAX}" step="1" data-setting="buttonOffsetY" value="${s.buttonOffsetY}" />
                      <span class="range-val" data-role="offset-y-val">${s.buttonOffsetY}</span>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div class="field-grid">
              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("buttonSize"))}</span>
                <select data-setting="buttonSize">
                  <option value="standard" ${s.buttonSize === "standard" ? "selected" : ""}>${this.escapeHtml(this.msg("sizeStandard"))}</option>
                  <option value="compact" ${s.buttonSize === "compact" ? "selected" : ""}>${this.escapeHtml(this.msg("sizeCompact"))}</option>
                </select>
              </label>

              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("buttonVisibility"))}</span>
                <select data-setting="buttonVisibility">
                  <option value="auto" ${s.buttonVisibility === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("visAuto"))}</option>
                  <option value="hover" ${s.buttonVisibility === "hover" ? "selected" : ""}>${this.escapeHtml(this.msg("visHover"))}</option>
                  <option value="always" ${s.buttonVisibility === "always" ? "selected" : ""}>${this.escapeHtml(this.msg("visAlways"))}</option>
                </select>
              </label>
            </div>

            <div class="field">
              <span class="field-label">${this.escapeHtml(this.msg("mediaTypesHeading"))}</span>
              <span class="field-hint">${this.escapeHtml(this.msg("mediaTypesHint"))}</span>
              <div class="toggle-list">
                ${this.renderToggle("enablePhotos", this.msg("enablePhotos"), s.enablePhotos)}
                ${this.renderToggle("enableVideos", this.msg("enableVideos"), s.enableVideos)}
                ${this.renderToggle("enableGifs", this.msg("enableGifs"), s.enableGifs)}
                ${this.renderToggle("showSaveAllBar", this.msg("showSaveAllBar"), s.showSaveAllBar)}
              </div>
            </div>

            <div class="toggle-list">
              ${this.renderToggle("showMediaTypeBadge", this.msg("showMediaTypeBadge"), s.showMediaTypeBadge)}
              ${this.renderToggle("shiftClickCopiesUrl", this.msg("shiftClickCopiesUrl"), s.shiftClickCopiesUrl)}
              ${this.renderToggle("showFloatingTrigger", this.msg("showFloatingTrigger"), s.showFloatingTrigger)}
            </div>
          </div>

          <!-- TAB 2: FILENAME -->
          <div class="tab-panel ${this.activeTab === "filename" ? "active" : ""}" data-panel="filename">
            <div class="field">
              <span class="field-label">${this.escapeHtml(this.msg("presets"))}</span>
              <div class="chip-row">${presetButtons}</div>
            </div>

            <label class="field">
              <span class="field-label">${this.escapeHtml(this.msg("templateLabel"))}</span>
              <input type="text" data-setting="filenameTemplate" value="${this.escapeAttr(s.filenameTemplate)}" />
              <span class="field-hint">${this.escapeHtml(this.msg("templateHint"))}</span>
            </label>

            <div class="chip-row">${tokenButtons}</div>

            <div class="field">
              <span class="field-label">${this.escapeHtml(this.msg("previewLabel"))}</span>
              <div class="preview-box" data-role="filename-preview">${this.escapeHtml(previewName)}</div>
            </div>

            <div class="field-grid">
              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("dateTimezone"))}</span>
                <select data-setting="dateTimezone">
                  <option value="utc" ${s.dateTimezone === "utc" ? "selected" : ""}>${this.escapeHtml(this.msg("tzUtc"))}</option>
                  <option value="local" ${s.dateTimezone === "local" ? "selected" : ""}>${this.escapeHtml(this.msg("tzLocal"))}</option>
                </select>
              </label>

              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("imageFormat"))}</span>
                <select data-setting="imageFormat">
                  <option value="original" ${s.imageFormat === "original" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtOriginal"))}</option>
                  <option value="jpg" ${s.imageFormat === "jpg" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtJpg"))}</option>
                  <option value="webp" ${s.imageFormat === "webp" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtWebp"))}</option>
                </select>
              </label>
            </div>
            <span class="field-hint">${this.escapeHtml(this.msg("imageFormatHint"))}</span>
          </div>

          <!-- TAB 3: DOWNLOAD & COMPAT -->
          <div class="tab-panel ${this.activeTab === "download" ? "active" : ""}" data-panel="download">
            <label class="field">
              <span class="field-label">${this.escapeHtml(this.msg("downloadEngine"))}</span>
              <select data-setting="downloadEngine">
                <option value="auto" ${s.downloadEngine === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("engineAuto"))}</option>
                <option value="gm_xhr" ${s.downloadEngine === "gm_xhr" ? "selected" : ""}>${this.escapeHtml(this.msg("engineGmXhr"))}</option>
                <option value="fetch" ${s.downloadEngine === "fetch" ? "selected" : ""}>${this.escapeHtml(this.msg("engineFetch"))}</option>
                <option value="gm_download" ${s.downloadEngine === "gm_download" ? "selected" : ""}>${this.escapeHtml(this.msg("engineGmDownload"))}</option>
              </select>
            </label>

            <div class="field-grid">
              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("videoQuality"))}</span>
                <select data-setting="videoQuality">
                  <option value="highest" ${s.videoQuality === "highest" ? "selected" : ""}>${this.escapeHtml(this.msg("vidHighest"))}</option>
                  <option value="balanced" ${s.videoQuality === "balanced" ? "selected" : ""}>${this.escapeHtml(this.msg("vidBalanced"))}</option>
                </select>
              </label>

              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("historyMode"))}</span>
                <select data-setting="historyMode">
                  <option value="media" ${s.historyMode === "media" ? "selected" : ""}>${this.escapeHtml(this.msg("histByMedia"))}</option>
                  <option value="tweet" ${s.historyMode === "tweet" ? "selected" : ""}>${this.escapeHtml(this.msg("histByTweet"))}</option>
                </select>
              </label>
            </div>

            <label class="field">
              <span class="field-label">${this.escapeHtml(this.msg("maxConcurrency"))}</span>
              <div class="range-row">
                <input type="range" min="1" max="6" step="1" data-setting="maxConcurrency" value="${s.maxConcurrency}" />
                <span class="range-val" data-role="concurrency-val">${s.maxConcurrency}</span>
              </div>
            </label>

            <div class="toggle-list">
              ${this.renderToggle("gmDownloadSaveAs", this.msg("gmDownloadSaveAs"), s.gmDownloadSaveAs)}
              ${this.renderToggle("enableSyndicationFallback", this.msg("enableSyndicationFallback"), s.enableSyndicationFallback)}
            </div>

            <div class="section-heading">${this.escapeHtml(this.msg("enhancementsHeading"))}</div>
            <div class="toggle-list">
              ${this.renderToggle("directLinks", this.msg("directLinks"), s.directLinks)}
              ${this.renderToggle("expandCarouselGrid", this.msg("expandCarouselGrid"), s.expandCarouselGrid)}
              ${this.renderToggle("highlightVisitedLinks", this.msg("highlightVisitedLinks"), s.highlightVisitedLinks)}
              ${this.renderToggle("cleanPageTitle", this.msg("cleanPageTitle"), s.cleanPageTitle)}
            </div>
          </div>

          <!-- TAB 4: HISTORY & DIAGNOSTICS -->
          <div class="tab-panel ${this.activeTab === "history" ? "active" : ""}" data-panel="history">
            <div class="stats-grid">
              <div class="stat-card">
                <span class="stat-label">${this.escapeHtml(this.msg("statImages"))}</span>
                <span class="stat-value" data-stat="images">${stats.images}</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">${this.escapeHtml(this.msg("statVideos"))}</span>
                <span class="stat-value" data-stat="videos">${stats.videos}</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">${this.escapeHtml(this.msg("statCachedTweets"))}</span>
                <span class="stat-value">${diag.cachedTweets}</span>
              </div>
              <div class="stat-card">
                <span class="stat-label">${this.escapeHtml(this.msg("statStorage"))}</span>
                <span class="stat-value">${this.escapeHtml(diag.storageBackend.toUpperCase())}</span>
              </div>
            </div>

            <div class="field">
              <span class="field-label">${this.escapeHtml(this.msg("historyActions"))}</span>
              <div class="btn-row">
                <button type="button" class="btn btn-primary" data-action="export">${this.escapeHtml(this.msg("exportHistory"))}</button>
                <button type="button" class="btn" data-action="import">${this.escapeHtml(this.msg("importHistory"))}</button>
                <button type="button" class="btn" data-action="merge">${this.escapeHtml(this.msg("mergeHistory"))}</button>
                <button type="button" class="btn btn-danger" data-action="clear">${this.escapeHtml(this.msg("clearHistory"))}</button>
              </div>
              <span class="field-hint">${this.escapeHtml(this.msg("historyCompatibleHint"))}</span>
            </div>

            <div class="section-heading">${this.escapeHtml(this.msg("diagnosticsHeading"))}</div>
            <div class="diag-table">
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagManager"))}</span>
                <span class="diag-val">${this.escapeHtml(diag.manager)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagInterceptor"))}</span>
                <span class="diag-val ${diag.interceptorActive ? "diag-ok" : ""}">
                  ${this.escapeHtml(diag.interceptorActive ? this.msg("diagActive") : this.msg("diagInactive"))} (${diag.interceptedResponses})
                </span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagQueryIds"))}</span>
                <span class="diag-val">${this.escapeHtml(diag.capturedQueryIds.length > 0 ? diag.capturedQueryIds.slice(0, 4).join(", ") : "Fallback Ready")}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagCapabilities"))}</span>
                <span class="diag-val">${this.escapeHtml(capabilities.join(" · "))}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn-text" data-action="reset">${this.escapeHtml(this.msg("resetDefaults"))}</button>
          <span class="footer-hint">${this.escapeHtml(this.msg("settingsSubtitle"))}</span>
        </div>
      </div>
    `;
      this.bindModalEvents();
    }
    renderToggle(key, label, checked) {
      return `
      <label class="toggle-row">
        <span class="toggle-text">${this.escapeHtml(label)}</span>
        <span class="switch">
          <input type="checkbox" data-setting="${key}" ${checked ? "checked" : ""} />
          <span class="switch-track"></span>
        </span>
      </label>
    `;
    }
    renderCornerCell(corner, current, label) {
      const pressed = corner === current;
      return `<button type="button" class="corner-cell" data-corner="${corner}" aria-pressed="${pressed ? "true" : "false"}" aria-label="${this.escapeAttr(label)}"><span class="corner-dot"></span></button>`;
    }
    bindModalEvents() {
      if (!this.modalBackdrop)
        return;
      this.modalBackdrop.querySelectorAll(".tab").forEach((tabBtn) => {
        tabBtn.addEventListener("click", () => {
          this.activeTab = tabBtn.dataset.tab || "general";
          this.confirmClearPending = false;
          this.renderModalContent();
        });
      });
      this.modalBackdrop.querySelectorAll('[data-action="close"]').forEach((el) => {
        el.addEventListener("click", () => this.closeModal());
      });
      this.modalBackdrop.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
        this.callbacks.resetSettings();
        this.renderModalContent();
        this.showToast({
          id: "xms-reset",
          kind: "info",
          title: this.msg("resetDone")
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
        });
      });
      this.modalBackdrop.querySelectorAll("[data-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tmpl = btn.dataset.preset || DEFAULT_SETTINGS.filenameTemplate;
          this.callbacks.updateSettings({ filenameTemplate: tmpl });
          this.renderModalContent();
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
        this.pickJsonFile("replace");
      });
      this.modalBackdrop.querySelector('[data-action="merge"]')?.addEventListener("click", () => {
        this.pickJsonFile("merge");
      });
      const clearBtn = this.modalBackdrop.querySelector('[data-action="clear"]');
      clearBtn?.addEventListener("click", async () => {
        if (!this.confirmClearPending) {
          this.confirmClearPending = true;
          clearBtn.textContent = this.msg("clearHistoryConfirm");
          return;
        }
        this.confirmClearPending = false;
        await this.callbacks.onClearHistory();
        this.renderModalContent();
      });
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
        if (this.isOpen)
          this.renderModalContent();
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
        btn.classList.toggle("active", btn.dataset.preset === s.filenameTemplate);
      });
    }
    computePreviewFilename(s) {
      return renderFilename(s.filenameTemplate || DEFAULT_SETTINGS.filenameTemplate, {
        site: "x",
        author: "SpaceX",
        authorName: "SpaceX",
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
      this.ui.mount(this.themeObserver.getTheme());
      this.themeObserver.onChange((nextTheme) => {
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
      this.compat.setValue(STORAGE_KEYS.settings, this.settings);
      if (patch.theme !== undefined) {
        this.themeObserver.setPreference(this.settings.theme);
        this.ui.setTheme(this.themeObserver.getTheme());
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
        title: t(locale, "toastHistoryExported")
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
            title: t(locale, "toastHistoryImported")
          });
        } else {
          await this.history.mergeFromJson(json);
          this.ui.showToast({
            id: "hist-merge",
            kind: "success",
            title: t(locale, "toastHistoryMerged")
          });
        }
      } catch {
        this.ui.showToast({
          id: "hist-err",
          kind: "error",
          title: t(locale, "toastInvalidFile")
        });
      }
    }
    async clearHistory() {
      const locale = resolveLocale(this.settings.locale);
      await this.history.clear();
      this.ui.showToast({
        id: "hist-clear",
        kind: "info",
        title: t(locale, "toastHistoryCleared")
      });
    }
  }
  var globalGuard = window;
  if (!globalGuard.__XMS_BOOTED__) {
    globalGuard.__XMS_BOOTED__ = true;
    new XMediaSaverApp().boot();
  }
})();

import type {
  DownloadEngine,
  FetchBinaryResult,
  ProgressEvent,
} from "./types.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const GM: any;
declare const GM_info: any;
declare const GM_getValue: any;
declare const GM_setValue: any;
declare const GM_deleteValue: any;
declare const GM_xmlhttpRequest: any;
declare const GM_download: any;
declare const GM_registerMenuCommand: any;
declare const GM_setClipboard: any;
declare const unsafeWindow: any;
declare const wrappedJSObject: any;
declare function cloneInto<T>(obj: T, targetScope: unknown): T;

const IDB_NAME = "x_media_saver_db";
const IDB_STORE = "kv";

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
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

let cachedIdbPromise: Promise<IDBDatabase | null> | null = null;
function getIdb(): Promise<IDBDatabase | null> {
  if (!cachedIdbPromise) cachedIdbPromise = openIdb();
  return cachedIdbPromise;
}

export class CompatLayer {
  readonly managerName: string;
  readonly hasGmStorage: boolean;
  readonly hasGmXhr: boolean;
  readonly hasGmDownload: boolean;
  readonly hasGmClipboard: boolean;
  readonly isFirefox: boolean;
  readonly hasWrappedFetch: boolean;
  storageBackend: "gm" | "idb" | "localStorage" = "localStorage";

  constructor() {
    this.managerName = this.detectManager();
    this.hasGmStorage =
      (typeof GM !== "undefined" && typeof GM?.getValue === "function" && typeof GM?.setValue === "function") ||
      (typeof GM_getValue === "function" && typeof GM_setValue === "function");
    this.hasGmXhr =
      (typeof GM !== "undefined" && typeof GM?.xmlHttpRequest === "function") ||
      typeof GM_xmlhttpRequest === "function";
    this.hasGmDownload =
      (typeof GM !== "undefined" && typeof GM?.download === "function") ||
      typeof GM_download === "function";
    this.hasGmClipboard =
      (typeof GM !== "undefined" && typeof GM?.setClipboard === "function") ||
      typeof GM_setClipboard === "function";
    this.isFirefox =
      typeof navigator !== "undefined" && /firefox/i.test(navigator.userAgent || "");
    this.hasWrappedFetch =
      typeof wrappedJSObject === "object" &&
      wrappedJSObject !== null &&
      typeof wrappedJSObject.fetch === "function";

    if (this.hasGmStorage) {
      this.storageBackend = "gm";
    } else if (typeof indexedDB !== "undefined") {
      this.storageBackend = "idb";
    } else {
      this.storageBackend = "localStorage";
    }
  }

  private detectManager(): string {
    try {
      const info =
        (typeof GM !== "undefined" && GM?.info) ||
        (typeof GM_info !== "undefined" ? GM_info : null);
      if (info?.scriptHandler) {
        return info.version ? `${info.scriptHandler} ${info.version}` : String(info.scriptHandler);
      }
    } catch {
      // ignore
    }
    return "Standalone / Web";
  }

  getPageWindow(): Window {
    try {
      if (typeof unsafeWindow !== "undefined" && unsafeWindow) {
        return unsafeWindow as Window;
      }
    } catch {
      // ignore
    }
    return window;
  }

  async getValue<T>(key: string, fallback: T): Promise<T> {
    if (this.hasGmStorage) {
      try {
        const raw =
          typeof GM !== "undefined" && typeof GM?.getValue === "function"
            ? await GM.getValue(key, undefined)
            : GM_getValue(key, undefined);
        if (raw === undefined || raw === null) return fallback;
        return typeof raw === "string" ? (JSON.parse(raw) as T) : (raw as T);
      } catch {
        // fall through to idb/localStorage
      }
    }

    if (this.storageBackend === "idb") {
      try {
        const db = await getIdb();
        if (db) {
          const val = await new Promise<unknown>((resolve) => {
            const tx = db.transaction(IDB_STORE, "readonly");
            const req = tx.objectStore(IDB_STORE).get(key);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(undefined);
          });
          if (val !== undefined) return val as T;
        }
      } catch {
        // fall through
      }
    }

    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      // ignore
    }
    return fallback;
  }

  async setValue<T>(key: string, value: T): Promise<void> {
    if (this.hasGmStorage) {
      try {
        const serialized = JSON.stringify(value);
        if (typeof GM !== "undefined" && typeof GM?.setValue === "function") {
          await GM.setValue(key, serialized);
        } else {
          GM_setValue(key, serialized);
        }
        return;
      } catch {
        // fall through
      }
    }

    if (this.storageBackend === "idb") {
      try {
        const db = await getIdb();
        if (db) {
          await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, "readwrite");
            tx.objectStore(IDB_STORE).put(value, key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
          return;
        }
      } catch {
        // fall through
      }
    }

    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // quota exceeded or disabled
    }
  }

  async deleteValue(key: string): Promise<void> {
    if (this.hasGmStorage) {
      try {
        if (typeof GM !== "undefined" && typeof GM?.deleteValue === "function") {
          await GM.deleteValue(key);
        } else if (typeof GM_deleteValue === "function") {
          GM_deleteValue(key);
        }
      } catch {
        // ignore
      }
    }
    try {
      const db = await getIdb();
      if (db) {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } catch {
      // ignore
    }
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  registerMenuCommand(label: string, callback: () => void): void {
    try {
      if (typeof GM !== "undefined" && typeof GM?.registerMenuCommand === "function") {
        void GM.registerMenuCommand(label, callback);
      } else if (typeof GM_registerMenuCommand === "function") {
        GM_registerMenuCommand(label, callback);
      }
    } catch {
      // ignore
    }
  }

  async copyText(text: string): Promise<boolean> {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // fall through
      }
    }
    if (this.hasGmClipboard) {
      try {
        if (typeof GM !== "undefined" && typeof GM?.setClipboard === "function") {
          await GM.setClipboard(text, "text");
        } else {
          GM_setClipboard(text, "text");
        }
        return true;
      } catch {
        // fall through
      }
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

  private getSafeFetch(): typeof fetch {
    if (this.hasWrappedFetch && typeof cloneInto === "function") {
      return ((resource: RequestInfo | URL, init?: RequestInit) => {
        const plainInit: Record<string, unknown> = { ...(init || {}) };
        if (plainInit.headers instanceof Headers) {
          plainInit.headers = Object.fromEntries(plainInit.headers.entries());
        }
        return wrappedJSObject.fetch(
          cloneInto(String(resource), document),
          cloneInto(plainInit, document)
        );
      }) as typeof fetch;
    }
    return globalThis.fetch.bind(globalThis);
  }

  private parseResponseHeaders(rawHeaders: string | undefined): Record<string, string> {
    const out: Record<string, string> = {};
    if (!rawHeaders) return out;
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

  private gmRequestBinary(
    url: string,
    headers?: Record<string, string>,
    onProgress?: (p: ProgressEvent) => void
  ): Promise<FetchBinaryResult> {
    const xhrFn =
      typeof GM !== "undefined" && typeof GM?.xmlHttpRequest === "function"
        ? GM.xmlHttpRequest.bind(GM)
        : GM_xmlhttpRequest;

    return new Promise((resolve, reject) => {
      try {
        xhrFn({
          method: "GET",
          url,
          headers,
          responseType: "blob",
          timeout: 60000,
          onprogress: (ev: { loaded?: number; total?: number; lengthComputable?: boolean }) => {
            if (!onProgress) return;
            const loaded = ev.loaded ?? 0;
            const total = ev.lengthComputable && ev.total ? ev.total : 0;
            const percent = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 0;
            onProgress({ loaded, total, percent });
          },
          onload: (res: any) => {
            const status = Number(res.status ?? 0);
            if (status < 200 || status >= 300) {
              reject(new Error(`HTTP ${status} for ${url}`));
              return;
            }
            const parsedHeaders = this.parseResponseHeaders(res.responseHeaders);
            const contentType = parsedHeaders["content-type"] || res.response?.type || "";
            const lastModified = parsedHeaders["last-modified"] || null;
            const blob: Blob =
              res.response instanceof Blob
                ? res.response
                : new Blob([res.response], { type: contentType || "application/octet-stream" });
            resolve({
              blob,
              status,
              contentType,
              lastModified,
              finalUrl: res.finalUrl || url,
            });
          },
          onerror: () => reject(new Error(`GM XHR network error for ${url}`)),
          ontimeout: () => reject(new Error(`GM XHR timeout for ${url}`)),
          onabort: () => reject(new Error(`GM XHR aborted for ${url}`)),
        });
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private async nativeFetchBinary(
    url: string,
    headers?: Record<string, string>,
    onProgress?: (p: ProgressEvent) => void
  ): Promise<FetchBinaryResult> {
    const fetchFn = this.getSafeFetch();
    const res = await fetchFn(url, headers ? { headers } : undefined);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    const contentType = res.headers.get("content-type") || "";
    const lastModified = res.headers.get("last-modified");
    const total = Number(res.headers.get("content-length") || "0") || 0;

    // Avoid Firefox ReadableStream cross-compartment cloning bugs by accumulating chunks directly
    if (onProgress && res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          const percent = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 0;
          onProgress({ loaded, total, percent });
        }
      }
      const blob = new Blob(chunks as BlobPart[], {
        type: contentType.split(";")[0] || "application/octet-stream",
      });
      return {
        blob,
        status: res.status,
        contentType,
        lastModified,
        finalUrl: res.url || url,
      };
    }

    const blob = await res.blob();
    return {
      blob,
      status: res.status,
      contentType,
      lastModified,
      finalUrl: res.url || url,
    };
  }

  async fetchBinary(
    url: string,
    engine: DownloadEngine,
    onProgress?: (p: ProgressEvent) => void
  ): Promise<FetchBinaryResult> {
    const preferGm = (engine === "auto" || engine === "gm_xhr") && this.hasGmXhr;
    if (preferGm) {
      try {
        return await this.gmRequestBinary(url, undefined, onProgress);
      } catch (err) {
        if (engine === "gm_xhr") throw err;
        // Auto mode gracefully falls back to native fetch
      }
    }
    return this.nativeFetchBinary(url, undefined, onProgress);
  }

  async fetchJson<T = unknown>(
    url: string,
    headers?: Record<string, string>,
    preferGm = false
  ): Promise<T> {
    if (preferGm && this.hasGmXhr) {
      const xhrFn =
        typeof GM !== "undefined" && typeof GM?.xmlHttpRequest === "function"
          ? GM.xmlHttpRequest.bind(GM)
          : GM_xmlhttpRequest;
      return new Promise<T>((resolve, reject) => {
        xhrFn({
          method: "GET",
          url,
          headers,
          timeout: 20000,
          onload: (res: any) => {
            const status = Number(res.status ?? 0);
            if (status < 200 || status >= 300) {
              reject(new Error(`HTTP ${status}`));
              return;
            }
            try {
              resolve(JSON.parse(res.responseText) as T);
            } catch (e) {
              reject(e);
            }
          },
          onerror: () => reject(new Error("GM XHR JSON network error")),
          ontimeout: () => reject(new Error("GM XHR JSON timeout")),
        });
      });
    }

    const fetchFn = this.getSafeFetch();
    const res = await fetchFn(url, {
      headers,
      credentials: url.startsWith(location.origin) ? "include" : "omit",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  saveBlobToDisk(blob: Blob, filename: string, sourceUrl?: string): void {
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

  async saveViaGmDownload(
    url: string,
    filename: string,
    saveAs: boolean,
    onProgress?: (p: ProgressEvent) => void
  ): Promise<void> {
    if (!this.hasGmDownload) {
      throw new Error("GM_download unavailable");
    }
    const dlFn =
      typeof GM !== "undefined" && typeof GM?.download === "function"
        ? GM.download.bind(GM)
        : GM_download;
    return new Promise((resolve, reject) => {
      try {
        const ret = dlFn({
          url,
          name: filename,
          saveAs,
          onprogress: (ev: { loaded?: number; total?: number; lengthComputable?: boolean }) => {
            if (!onProgress) return;
            const loaded = ev.loaded ?? 0;
            const total = ev.lengthComputable && ev.total ? ev.total : 0;
            const percent = total > 0 ? Math.min(99, Math.round((loaded / total) * 100)) : 0;
            onProgress({ loaded, total, percent });
          },
          onload: () => resolve(),
          onerror: (err: any) =>
            reject(new Error(err?.error || err?.details || "GM_download failed")),
          ontimeout: () => reject(new Error("GM_download timeout")),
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

export function getCookie(name: string): string | null {
  if (typeof document === "undefined" || !document.cookie) return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

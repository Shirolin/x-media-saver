import type { CompatLayer } from "./compat.ts";
import { extractTweetsFromGraphQL, TweetCache } from "./parser.ts";
import type { TweetRecord } from "./types.ts";

export interface LearnedEndpoint {
  operation: string;
  queryId: string;
  features?: string;
  fieldToggles?: string;
  style?: "legacy" | "relay";
  baseUrl?: string;
  variables?: string;
}

export function parseGraphQLEndpoint(rawUrl: string, baseOrigin = "https://x.com"): LearnedEndpoint | null {
  try {
    const u = new URL(rawUrl, baseOrigin);
    const m = u.pathname.match(/^(\/i\/api)?\/graphql\/([^/]+)\/([^/?]+)/);
    if (!m) return null;
    const [, legacyPrefix, queryId, operation] = m;
    if (!queryId || !operation) return null;
    const style: "legacy" | "relay" = legacyPrefix ? "legacy" : "relay";
    return {
      operation,
      queryId,
      style,
      baseUrl: `${u.origin}${legacyPrefix ? "/i/api/graphql" : "/graphql"}`,
      features: u.searchParams.get("features") || undefined,
      fieldToggles: u.searchParams.get("fieldToggles") || undefined,
      variables: u.searchParams.get("variables") || undefined,
    };
  } catch {
    return null;
  }
}

export const NET_CAPTURE_EVENT = "xms:net-capture";

/**
 * Page-world hook. Must run via page `eval` / `Function` / nonce script so the
 * wrapper is created in the SAME JavaScript realm as X's fetch.
 *
 * Never assign a userscript-sandbox function onto `unsafeWindow.fetch`:
 * reading a page `Request`/`Headers` object from the sandbox throws
 * (Tampermonkey/Firefox "Permission denied"), which aborts the original
 * fetch and X media stops loading.
 *
 * The original fetch is ALWAYS invoked first with the unmodified arguments.
 */
export function buildPageHookSource(eventName: string): string {
  return `(function(){
    if (window.__xmsNetPatched) return;
    window.__xmsNetPatched = true;
    var EVENT = ${JSON.stringify(eventName)};
    function matchUrl(u) {
      return typeof u === "string" && (
        u.indexOf("/graphql/") !== -1 ||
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

export class NetworkInterceptor {
  private readonly compat: CompatLayer;
  private readonly cache: TweetCache;
  private active = false;
  private interceptedCount = 0;
  private readonly endpoints = new Map<string, LearnedEndpoint>();
  private capturedAuthorization: string | null = null;
  private onTweetsCaptured?: (records: TweetRecord[]) => void;

  setOnTweetsCaptured(callback: (records: TweetRecord[]) => void): void {
    this.onTweetsCaptured = callback;
  }

  constructor(compat: CompatLayer, cache: TweetCache) {
    this.compat = compat;
    this.cache = cache;
  }

  start(): void {
    if (this.active) return;
    this.active = true;

    document.addEventListener(
      NET_CAPTURE_EVENT,
      (ev: Event) => {
        try {
          const raw = (ev as CustomEvent).detail;
          const detail = typeof raw === "string" ? JSON.parse(raw) : raw;
          if (!detail || typeof detail !== "object") return;
          this.handleCapturedPayload(detail.url, detail.json, detail.auth || undefined);
        } catch {
          // ignore malformed capture events
        }
      },
      true
    );

    this.installPageHook();
  }

  private installPageHook(): void {
    const code = buildPageHookSource(NET_CAPTURE_EVENT);
    if (this.injectViaGmAddElement(code)) return;
    if (this.evalInPage(code)) return;
    if (this.injectScriptTag(code)) return;

    const observer = new MutationObserver(() => {
      if (this.injectScriptTag(code)) {
        observer.disconnect();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 15000);
  }

  private injectViaGmAddElement(code: string): boolean {
    try {
      const gm = (globalThis as unknown as { GM?: { addElement?: Function }; GM_addElement?: Function });
      const add = gm.GM?.addElement?.bind(gm.GM) || gm.GM_addElement;
      if (typeof add !== "function") return false;
      add("script", { textContent: code });
      return true;
    } catch {
      return false;
    }
  }

  private evalInPage(code: string): boolean {
    const pageWin = this.compat.getPageWindow() as Window & {
      eval?: (src: string) => unknown;
      Function?: FunctionConstructor;
    };
    try {
      if (typeof pageWin.Function === "function") {
        new pageWin.Function(code)();
        return true;
      }
    } catch {
      // fall through
    }
    try {
      if (typeof pageWin.eval === "function") {
        pageWin.eval(code);
        return true;
      }
    } catch {
      // fall through
    }
    return false;
  }

  private injectScriptTag(code: string): boolean {
    try {
      const script = document.createElement("script");
      const nonce = document.querySelector("script[nonce]")?.getAttribute("nonce");
      if (nonce) script.setAttribute("nonce", nonce);
      script.textContent = code;
      const parent = document.documentElement || document.head || document.body;
      if (!parent) return false;
      parent.appendChild(script);
      script.remove();
      return true;
    } catch {
      return false;
    }
  }

  handleCapturedPayload(url: string, json: unknown, auth?: string): void {
    if (auth && auth.startsWith("Bearer ")) {
      this.capturedAuthorization = auth;
    }

    this.learnEndpointFromUrl(url);

    const tweets = extractTweetsFromGraphQL(json);
    if (tweets.length > 0) {
      this.cache.putMany(tweets);
      this.interceptedCount++;
      try {
        this.onTweetsCaptured?.(tweets);
      } catch {
        // UI refresh must not break interception
      }
    }
  }

  private learnEndpointFromUrl(rawUrl: string): void {
    const baseOrigin = typeof location !== "undefined" ? location.origin : "https://x.com";
    const parsed = parseGraphQLEndpoint(rawUrl, baseOrigin);
    if (parsed) {
      this.endpoints.set(parsed.operation, parsed);
    }
  }

  getEndpoint(operation: string): LearnedEndpoint | undefined {
    return this.endpoints.get(operation);
  }

  getCapturedAuthorization(): string | null {
    return this.capturedAuthorization;
  }

  getStats(): { active: boolean; interceptedResponses: number; capturedQueryIds: string[] } {
    return {
      active: this.active,
      interceptedResponses: this.interceptedCount,
      capturedQueryIds: Array.from(this.endpoints.keys()),
    };
  }
}

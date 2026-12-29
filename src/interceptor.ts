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

const NON_TWEET_URL_SUBSTRINGS = [
  "/i/api/2/notifications/",
  "/i/api/2/badge_count/",
  "/i/api/1.1/jot/",
  "/i/api/1.1/hashflags",
  "/i/api/1.1/account/",
  "/i/api/1.1/dm/",
  "/i/api/1.1/onboarding/",
  "/i/api/1.1/live_pipeline/",
  "/i/api/1.1/branch/",
  "/i/api/1.1/strato/",
];

const NON_TWEET_GRAPHQL_OPERATIONS = new Set([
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
  "useFetchProductSubscriptionsQuery",
]);

/**
 * Fast URL/operation check to reject known non-tweet endpoints before inspecting or slicing the body.
 */
export function isNonTweetEndpoint(
  url: string,
  learnedEndpoint?: LearnedEndpoint | null
): boolean {
  for (let i = 0; i < NON_TWEET_URL_SUBSTRINGS.length; i++) {
    if (url.indexOf(NON_TWEET_URL_SUBSTRINGS[i]) !== -1) {
      return true;
    }
  }

  const endpoint =
    learnedEndpoint !== undefined
      ? learnedEndpoint
      : url.indexOf("/graphql/") !== -1
        ? parseGraphQLEndpoint(url)
        : null;
  if (endpoint && NON_TWEET_GRAPHQL_OPERATIONS.has(endpoint.operation)) {
    return true;
  }

  return false;
}

/**
 * Fast pre-filter run before JSON.parse on captured raw response text.
 * Rejects known non-tweet endpoints and raw bodies lacking tweet/media markers.
 */
export function shouldParseRawPayload(
  url: string,
  rawText: string,
  learnedEndpoint?: LearnedEndpoint | null
): boolean {
  if (typeof rawText !== "string" || rawText.length < 2) return false;
  if (isNonTweetEndpoint(url, learnedEndpoint)) return false;

  return (
    rawText.indexOf('"rest_id"') !== -1 ||
    rawText.indexOf('"media_entities') !== -1 ||
    rawText.indexOf('"extended_entities"') !== -1 ||
    rawText.indexOf('"video_info"') !== -1
  );
}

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

interface IdleDeadlineLike {
  timeRemaining?: () => number;
  didTimeout?: boolean;
}

export class NetworkInterceptor {
  private readonly compat: CompatLayer;
  private readonly cache: TweetCache;
  private readonly maxQueueSize: number;
  private active = false;
  private interceptedCount = 0;
  private readonly endpoints = new Map<string, LearnedEndpoint>();
  private capturedAuthorization: string | null = null;
  private onTweetsCaptured?: (records: TweetRecord[]) => void;
  private readonly pendingQueue: Array<{ url: string; rawText: string }> = [];
  private idleScheduled = false;

  setOnTweetsCaptured(callback: (records: TweetRecord[]) => void): void {
    this.onTweetsCaptured = callback;
  }

  constructor(compat: CompatLayer, cache: TweetCache, maxQueueSize = 32) {
    this.compat = compat;
    this.cache = cache;
    this.maxQueueSize = Math.max(1, maxQueueSize);
  }

  start(): void {
    if (this.active) return;
    this.active = true;

    document.addEventListener(
      NET_CAPTURE_EVENT,
      (ev: Event) => {
        try {
          const raw = (ev as CustomEvent).detail;
          if (typeof raw === "string") {
            const nlIdx = raw.indexOf("\n");
            if (nlIdx !== -1) {
              const meta = JSON.parse(raw.slice(0, nlIdx)) as { url?: unknown; auth?: unknown } | null;
              if (!meta || typeof meta !== "object" || typeof meta.url !== "string") return;
              const auth = typeof meta.auth === "string" ? meta.auth : undefined;
              const endpoint = this.recordRequestMetadata(meta.url, auth);
              if (isNonTweetEndpoint(meta.url, endpoint)) return;
              this.enqueueRawText(meta.url, raw.slice(nlIdx + 1), endpoint);
              return;
            }
            const detail = JSON.parse(raw) as { url?: unknown; json?: unknown; auth?: unknown } | null;
            if (!detail || typeof detail !== "object" || typeof detail.url !== "string") return;
            this.handleCapturedPayload(
              detail.url,
              detail.json,
              typeof detail.auth === "string" ? detail.auth : undefined
            );
            return;
          }
          if (raw && typeof raw === "object") {
            const detail = raw as { url?: unknown; json?: unknown; text?: unknown; auth?: unknown };
            if (typeof detail.url !== "string") return;
            const auth = typeof detail.auth === "string" ? detail.auth : undefined;
            if (typeof detail.text === "string") {
              this.handleCapturedRawText(detail.url, detail.text, auth);
            } else {
              this.handleCapturedPayload(detail.url, detail.json, auth);
            }
          }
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

  private recordRequestMetadata(url: string, auth?: string): LearnedEndpoint | null {
    if (auth && auth.startsWith("Bearer ")) {
      this.capturedAuthorization = auth;
    }
    return this.learnEndpointFromUrl(url);
  }

  private ingestParsedTweets(json: unknown): void {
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

  handleCapturedRawText(url: string, rawText: string, auth?: string): boolean {
    const endpoint = this.recordRequestMetadata(url, auth);
    return this.enqueueRawText(url, rawText, endpoint);
  }

  private enqueueRawText(url: string, rawText: string, endpoint: LearnedEndpoint | null): boolean {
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

  private scheduleQueueDrain(): void {
    if (this.idleScheduled || this.pendingQueue.length === 0) return;
    this.idleScheduled = true;

    const run = (deadline?: IdleDeadlineLike) => {
      this.idleScheduled = false;
      this.drainQueue(deadline);
    };

    const ric = (
      globalThis as unknown as {
        requestIdleCallback?: (
          cb: (deadline: IdleDeadlineLike) => void,
          opts?: { timeout: number }
        ) => number;
      }
    ).requestIdleCallback;

    if (typeof ric === "function") {
      ric(run, { timeout: 100 });
    } else {
      setTimeout(() => run(), 0);
    }
  }

  private drainQueue(deadline?: IdleDeadlineLike): void {
    let processed = 0;
    while (this.pendingQueue.length > 0) {
      if (processed > 0) {
        if (!deadline || typeof deadline.timeRemaining !== "function" || deadline.timeRemaining() <= 4) {
          break;
        }
      }
      const item = this.pendingQueue.shift()!;
      processed++;
      try {
        const json = JSON.parse(item.rawText);
        this.ingestParsedTweets(json);
      } catch {
        // ignore malformed JSON
      }
    }

    if (this.pendingQueue.length > 0) {
      this.scheduleQueueDrain();
    }
  }

  handleCapturedPayload(url: string, json: unknown, auth?: string): void {
    this.recordRequestMetadata(url, auth);
    this.ingestParsedTweets(json);
  }

  private learnEndpointFromUrl(rawUrl: string): LearnedEndpoint | null {
    const baseOrigin = typeof location !== "undefined" ? location.origin : "https://x.com";
    const parsed = parseGraphQLEndpoint(rawUrl, baseOrigin);
    if (parsed) {
      this.endpoints.set(parsed.operation, parsed);
    }
    return parsed;
  }

  getPendingCount(): number {
    return this.pendingQueue.length;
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

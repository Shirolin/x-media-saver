import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { DEFAULT_SETTINGS } from "../../src/constants.ts";
import { DomEngine } from "../../src/dom-engine.ts";
import { extractTweetsFromGraphQL, TweetCache } from "../../src/parser.ts";
import type { TweetRecord, UserSettings } from "../../src/types.ts";

class MockClassList {
  private set = new Set<string>();
  constructor(initial = "") {
    for (const c of initial.split(/\s+/).filter(Boolean)) this.set.add(c);
  }
  add(...names: string[]) {
    for (const n of names) this.set.add(n);
  }
  contains(name: string) {
    return this.set.has(name);
  }
  toString() {
    return Array.from(this.set).join(" ");
  }
}

class MockElement {
  tagName: string;
  id = "";
  private _className = "";
  classList = new MockClassList();
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  parentElement: MockElement | null = null;
  children: MockElement[] = [];
  isConnected = true;
  type = "";
  title = "";
  innerHTML = "";
  src = "";
  currentSrc = "";
  href = "";
  style = {
    props: new Map<string, string>(),
    setProperty(k: string, v: string) {
      this.props.set(k, v);
    },
  };

  onClosest?: (selector: string) => void;

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get className() {
    return this._className;
  }
  set className(val: string) {
    this._className = val;
    this.classList = new MockClassList(val);
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
    if (name === "href") this.href = value;
    if (name === "src") {
      this.src = value;
      this.currentSrc = value;
    }
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  appendChild(child: MockElement) {
    if (child.parentElement) {
      child.remove();
    }
    child.parentElement = this;
    child.setConnectedRecursive(this.isConnected);
    this.children.push(child);
    return child;
  }

  private setConnectedRecursive(connected: boolean) {
    this.isConnected = connected;
    for (const ch of this.children) {
      ch.setConnectedRecursive(connected);
    }
  }

  remove() {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    this.setConnectedRecursive(false);
  }

  contains(other: MockElement | null): boolean {
    let cur: MockElement | null = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  matches(selector: string): boolean {
    for (const part of selector.split(",").map((s) => s.trim())) {
      if (this._matchSingle(part)) return true;
    }
    return false;
  }

  private _matchSingle(sel: string): boolean {
    if (sel === ".xms-btn") return this.classList.contains("xms-btn");
    if (sel === ".xms-save-all-btn") return this.classList.contains("xms-save-all-btn");
    if (sel === "article") return this.tagName === "ARTICLE";
    if (sel === "button") return this.tagName === "BUTTON";
    if (sel === "video") return this.tagName === "VIDEO";
    if (sel === "img") return this.tagName === "IMG";
    if (sel === "time") return this.tagName === "TIME";
    if (sel === "svg") return this.tagName === "SVG";
    if (sel === '[data-testid="tweet"]') return this.getAttribute("data-testid") === "tweet";
    if (sel === '[data-testid="tweetPhoto"]') return this.getAttribute("data-testid") === "tweetPhoto";
    if (sel === '[data-testid="videoComponent"]') return this.getAttribute("data-testid") === "videoComponent";
    if (sel === '[data-testid="Tweet-User-Avatar"]' || sel === ".x-avatar") return false;
    if (sel === '[data-slot="embedded-tweet-frame"]') return this.getAttribute("data-slot") === "embedded-tweet-frame";
    if (sel === 'li[role="listitem"]') return this.tagName === "LI" && this.getAttribute("role") === "listitem";
    if (sel === 'a[href*="/status/"]') {
      return this.tagName === "A" && (this.getAttribute("href") || this.href).includes("/status/");
    }
    if (sel === '[data-href*="/status/"]') {
      return (this.getAttribute("data-href") || "").includes("/status/");
    }
    if (sel === '.xms-btn[data-kind="photo"]') {
      return this.classList.contains("xms-btn") && this.dataset.kind === "photo";
    }
    return false;
  }

  closest(selector: string): MockElement | null {
    this.onClosest?.(selector);
    let cur: MockElement | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelector(selector: string): MockElement | null {
    if (selector.startsWith(":scope > ")) {
      const inner = selector.slice(":scope > ".length);
      for (const ch of this.children) {
        if (ch.matches(inner)) return ch;
      }
      return null;
    }
    const all = this.querySelectorAll(selector);
    return all[0] ?? null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const out: MockElement[] = [];
    const visit = (node: MockElement) => {
      for (const ch of node.children) {
        if (ch.matches(selector)) out.push(ch);
        visit(ch);
      }
    };
    visit(this);
    return out;
  }
}

interface DomHarness {
  body: MockElement;
  querySelectorAllCalls: string[];
  closestCalls: Array<{ el: MockElement; selector: string }>;
  restore: () => void;
}

function installDomHarness(): DomHarness {
  const prevDocument = (globalThis as unknown as Record<string, unknown>).document;
  const prevLocation = (globalThis as unknown as Record<string, unknown>).location;

  const body = new MockElement("body");
  const documentElement = new MockElement("html");
  const querySelectorAllCalls: string[] = [];
  const closestCalls: Array<{ el: MockElement; selector: string }> = [];

  const attachSpy = (el: MockElement) => {
    el.onClosest = (selector: string) => {
      closestCalls.push({ el, selector });
    };
    return el;
  };

  const mockDocument = {
    body,
    documentElement,
    createElement(tag: string) {
      return attachSpy(new MockElement(tag));
    },
    querySelectorAll(selector: string) {
      querySelectorAllCalls.push(selector);
      return body.querySelectorAll(selector);
    },
  };

  (globalThis as unknown as Record<string, unknown>).document = mockDocument;
  (globalThis as unknown as Record<string, unknown>).location = {
    origin: "https://x.com",
    href: "https://x.com/home",
    pathname: "/home",
    hostname: "x.com",
  };

  return {
    body,
    querySelectorAllCalls,
    closestCalls,
    restore() {
      if (prevDocument === undefined) {
        delete (globalThis as unknown as Record<string, unknown>).document;
      } else {
        (globalThis as unknown as Record<string, unknown>).document = prevDocument;
      }
      if (prevLocation === undefined) {
        delete (globalThis as unknown as Record<string, unknown>).location;
      } else {
        (globalThis as unknown as Record<string, unknown>).location = prevLocation;
      }
    },
  };
}

function createTweetMediaDom(
  body: MockElement,
  opts: { tweetId?: string; author?: string; mediaKey: string; saved?: boolean }
) {
  const article = new MockElement("article");
  article.setAttribute("data-testid", "tweet");

  if (opts.tweetId) {
    const link = new MockElement("a");
    link.setAttribute("href", `https://x.com/${opts.author ?? "alice"}/status/${opts.tweetId}`);
    link.appendChild(new MockElement("time"));
    article.appendChild(link);
  }

  const photoBox = new MockElement("div");
  photoBox.setAttribute("data-testid", "tweetPhoto");
  const img = new MockElement("img");
  img.setAttribute("src", `https://pbs.twimg.com/media/${opts.mediaKey}?format=jpg&name=large`);
  photoBox.appendChild(img);
  article.appendChild(photoBox);
  body.appendChild(article);

  return { article, photoBox, img };
}

function makeGraphQLTweet(opts: {
  tweetId: string;
  author?: string;
  mediaKey: string;
  type: "photo" | "video" | "animated_gif";
}): TweetRecord {
  const [record] = extractTweetsFromGraphQL({
    data: {
      tweetResult: {
        result: {
          __typename: "Tweet",
          rest_id: opts.tweetId,
          core: {
            user_results: {
              result: {
                legacy: { screen_name: opts.author ?? "alice", name: "Alice" },
              },
            },
          },
          legacy: {
            extended_entities: {
              media: [
                {
                  id_str: `m_${opts.tweetId}`,
                  type: opts.type,
                  media_url_https: `https://pbs.twimg.com/media/${opts.mediaKey}.jpg`,
                  ...(opts.type !== "photo"
                    ? {
                        video_info: {
                          variants: [
                            {
                              bitrate: 2176000,
                              content_type: "video/mp4",
                              url: `https://video.twimg.com/ext_tw_video/${opts.tweetId}/v.mp4`,
                            },
                          ],
                        },
                      }
                    : {}),
                },
              ],
            },
          },
        },
      },
    },
  });
  return record;
}

describe("DomEngine batch-scoped refresh & tweet ID indexing", () => {
  let harness: DomHarness;

  beforeEach(() => {
    harness = installDomHarness();
  });

  afterEach(() => {
    harness.restore();
  });

  it("reconciles only captured tweets, upgrades late-arriving video poster, and never scans unrelated tweets", () => {
    const cache = new TweetCache(100);
    let cacheGetCalls = 0;
    const origGet = cache.get.bind(cache);
    cache.get = (id: string) => {
      cacheGetCalls++;
      return origGet(id);
    };

    const settings: UserSettings = { ...DEFAULT_SETTINGS };
    const savedKeys = new Set<string>(["KEY_VIDEO_SAVED"]);
    const engine = new DomEngine({
      compat: {} as never,
      history: {
        hasImage: (key: string) => savedKeys.has(key),
        hasVideo: () => false,
      } as never,
      cache,
      downloader: {} as never,
      ui: {} as never,
      getSettings: () => settings,
    });

    const unrelated = createTweetMediaDom(harness.body, {
      tweetId: "10001",
      author: "unrelated_user",
      mediaKey: "KEY_UNRELATED",
    });
    const lateVideo = createTweetMediaDom(harness.body, {
      tweetId: "10002",
      author: "video_user",
      mediaKey: "KEY_VIDEO_SAVED",
    });

    const handleImage = (el: MockElement) =>
      (engine as unknown as { handleImageElement(img: unknown): void }).handleImageElement(el);

    handleImage(unrelated.img);
    handleImage(lateVideo.img);

    const initialVideoBtn = lateVideo.photoBox.querySelector(".xms-btn");
    assert.ok(initialVideoBtn);
    assert.equal(initialVideoBtn.dataset.kind, "photo");
    assert.equal(initialVideoBtn.dataset.state, "saved-before");

    // Put unrelated tweet in cache as video — it is NOT in the captured batch so it must NOT be touched!
    const unrelatedVideoRecord = makeGraphQLTweet({
      tweetId: "10001",
      author: "unrelated_user",
      mediaKey: "KEY_UNRELATED",
      type: "video",
    });
    cache.put(unrelatedVideoRecord);

    const lateVideoRecord = makeGraphQLTweet({
      tweetId: "10002",
      author: "video_user",
      mediaKey: "KEY_VIDEO_SAVED",
      type: "video",
    });
    const textOnlyTweet: TweetRecord = {
      tweetId: "10003",
      author: "text_user",
      authorName: "Text",
      medias: [],
      cachedAt: Date.now(),
    };
    cache.putMany([lateVideoRecord, textOnlyTweet]);

    // Reset spies before refreshButtonsFromCache
    harness.querySelectorAllCalls.length = 0;
    harness.closestCalls.length = 0;
    cacheGetCalls = 0;

    engine.refreshButtonsFromCache([lateVideoRecord, textOnlyTweet]);

    assert.equal(
      harness.querySelectorAllCalls.filter((s) => s === ".xms-btn").length,
      0,
      "refreshButtonsFromCache must not scan document.querySelectorAll('.xms-btn')"
    );
    assert.equal(
      harness.closestCalls.length,
      0,
      "buttons with populated meta.tweetId must not invoke resolveDomTweetContext"
    );
    assert.equal(cacheGetCalls, 0, "findCachedMedia must use TweetCache.peek without calling TweetCache.get");

    // Late-arriving video poster button MUST be upgraded to video with MP4 badge and preserved saved-before state
    const upgradedBtn = lateVideo.photoBox.querySelector(".xms-btn");
    assert.ok(upgradedBtn);
    assert.equal(upgradedBtn.dataset.kind, "video");
    assert.equal(upgradedBtn.dataset.state, "saved-before");
    assert.ok(upgradedBtn.innerHTML.includes("MP4"), "upgraded video button should show MP4 badge");

    // Unrelated tweet button must remain untouched (still photo) because it was not in the batch
    const unrelatedBtn = unrelated.photoBox.querySelector(".xms-btn");
    assert.ok(unrelatedBtn);
    assert.equal(
      unrelatedBtn.dataset.kind,
      "photo",
      "unrelated tweet button must not be reconciled during batch refresh"
    );

    // Fallback no-arg refreshButtonsFromCache() reconciles all indexed buttons against cache
    harness.querySelectorAllCalls.length = 0;
    harness.closestCalls.length = 0;
    engine.refreshButtonsFromCache();
    assert.equal(harness.querySelectorAllCalls.filter((s) => s === ".xms-btn").length, 0);
    assert.equal(harness.closestCalls.length, 0);
    assert.equal(unrelated.photoBox.querySelector(".xms-btn")?.dataset.kind, "video");
  });

  it("tracks unresolved buttons, moves them into tweet index when status link appears, and prunes detached buttons", () => {
    const cache = new TweetCache(100);
    const engine = new DomEngine({
      compat: {} as never,
      history: {
        hasImage: () => false,
        hasVideo: () => false,
      } as never,
      cache,
      downloader: {} as never,
      ui: {} as never,
      getSettings: () => ({ ...DEFAULT_SETTINGS }),
    });

    // Mount an image whose enclosing article does NOT have a status link yet
    const dynamic = createTweetMediaDom(harness.body, {
      mediaKey: "KEY_LATE_GIF",
    });
    const detached = createTweetMediaDom(harness.body, {
      tweetId: "20002",
      author: "detached_user",
      mediaKey: "KEY_DETACHED",
    });

    const handleImage = (el: MockElement) =>
      (engine as unknown as { handleImageElement(img: unknown): void }).handleImageElement(el);

    handleImage(dynamic.img);
    handleImage(detached.img);

    const internal = engine as unknown as {
      buttonsByTweetId: Map<string, Set<unknown>>;
      unresolvedButtons: Set<unknown>;
    };
    assert.equal(internal.unresolvedButtons.size, 1, "button without tweetId should be in unresolvedButtons");
    assert.equal(internal.buttonsByTweetId.get("20002")?.size, 1);

    // Simulate X virtualized DOM removing the detached article
    detached.article.remove();
    const detachedRecord = makeGraphQLTweet({
      tweetId: "20002",
      author: "detached_user",
      mediaKey: "KEY_DETACHED",
      type: "video",
    });
    cache.put(detachedRecord);
    engine.refreshButtonsFromCache([detachedRecord]);
    assert.equal(
      internal.buttonsByTweetId.has("20002"),
      false,
      "detached button and empty tweet bucket must be pruned"
    );

    // Now the status link renders in the dynamic article, and GraphQL GIF metadata arrives
    const lateLink = new MockElement("a");
    lateLink.setAttribute("href", "https://x.com/gif_author/status/20001");
    lateLink.appendChild(new MockElement("time"));
    dynamic.article.appendChild(lateLink);

    const gifRecord = makeGraphQLTweet({
      tweetId: "20001",
      author: "gif_author",
      mediaKey: "KEY_LATE_GIF",
      type: "animated_gif",
    });
    cache.put(gifRecord);

    engine.refreshButtonsFromCache([gifRecord]);

    assert.equal(internal.unresolvedButtons.size, 0, "resolved button must leave unresolvedButtons");
    assert.equal(internal.buttonsByTweetId.get("20001")?.size, 1, "resolved button must enter buttonsByTweetId");

    const upgradedGifBtn = dynamic.photoBox.querySelector(".xms-btn");
    assert.ok(upgradedGifBtn);
    assert.equal(upgradedGifBtn.dataset.kind, "animated_gif");
    assert.ok(upgradedGifBtn.innerHTML.includes("GIF"), "upgraded GIF button should show GIF badge");

    // Subsequent batch refresh for this tweet must NOT call resolveDomTweetContext again
    harness.closestCalls.length = 0;
    engine.refreshButtonsFromCache([gifRecord]);
    assert.equal(harness.closestCalls.length, 0);

    // destroy() clears indexes
    engine.destroy();
    assert.equal(internal.buttonsByTweetId.size, 0);
    assert.equal(internal.unresolvedButtons.size, 0);
  });
});

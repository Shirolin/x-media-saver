import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_SETTINGS,
  FILENAME_PRESETS,
  clampButtonOffset,
  isMediaKindEnabled,
} from "../../src/constants.ts";
import {
  needsImageTranscode,
  sniffImageExtFromBytes,
} from "../../src/image-transcode.ts";
import { ConcurrentQueue } from "../../src/downloader.ts";
import {
  extensionFromMimeOrUrl,
  extractMediaNameFromUrl,
  renderFilename,
  sanitizeFilename,
} from "../../src/filename.ts";
import { HistoryManager, type HistoryStorageAdapter } from "../../src/history.ts";
import {
  buildPhotoFallbackChain,
  deriveGifMp4Url,
  extractMediaKeyFromUrl,
  extractStatusInfoFromUrl,
} from "../../src/media-resolver.ts";
import {
  computeSyndicationToken,
  extractTweetsFromGraphQL,
  normalizePhotoUrl,
  parseSyndicationTweet,
  selectVideoVariant,
  TweetCache,
} from "../../src/parser.ts";
import {
  buildPageHookSource,
  isNonTweetEndpoint,
  NET_CAPTURE_EVENT,
  NetworkInterceptor,
  parseGraphQLEndpoint,
  shouldParseRawPayload,
} from "../../src/interceptor.ts";
import type { CompatLayer } from "../../src/compat.ts";
import { classifyXBackgroundColor } from "../../src/theme.ts";

class MemoryStorage implements HistoryStorageAdapter {
  private store = new Map<string, unknown>();
  async getValue<T>(key: string, fallback: T): Promise<T> {
    return this.store.has(key) ? (structuredClone(this.store.get(key)) as T) : fallback;
  }
  async setValue<T>(key: string, value: T): Promise<void> {
    this.store.set(key, structuredClone(value));
  }
}

describe("filename engine", () => {
  it("renders ordered template with UTC date and media index", () => {
    const out = renderFilename("[x] {author}—{date}—{tweetId}—{index}_{mediaName}.{ext}", {
      author: "@SpaceX",
      tweetId: "2126661268379426976",
      mediaName: "HYNrHZ_XUAAtPhd",
      index: 2,
      type: "photo",
      date: "2026-11-28T15:55:00Z",
      timezone: "utc",
      ext: "jpg",
    });
    assert.equal(out, "[x] SpaceX—2026.11.28—2126661268379426976—2_HYNrHZ_XUAAtPhd.jpg");
  });

  it("renders {authorId} as a lossless string and falls back to unknown", () => {
    const out = renderFilename(
      "twitter_{authorName}(@{author})_{date}-{time}-{tweetId}_{index}_{authorId}.{ext}",
      {
        author: "@SpaceX",
        authorName: "SpaceX Official",
        authorId: "1234567890123456789",
        tweetId: "2126661268379426976",
        mediaName: "HYNrHZ_XUAAtPhd",
        index: 2,
        type: "photo",
        date: "2026-11-28T15:55:00Z",
        timezone: "utc",
        ext: "jpg",
      }
    );
    assert.equal(
      out,
      "twitter_SpaceX Official(@SpaceX)_2026.11.28-155500-2126661268379426976_2_1234567890123456789.jpg"
    );

    const missing = renderFilename("{authorId}.{ext}", {
      author: "SpaceX",
      tweetId: "2126661268379426976",
      mediaName: "HYNrHZ_XUAAtPhd",
      type: "photo",
      ext: "jpg",
    });
    assert.equal(missing, "unknown.jpg");
  });

  it("offers a #1 author preset plus a separate authorId example and keeps the default template", () => {
    assert.equal(
      DEFAULT_SETTINGS.filenameTemplate,
      "[x] {author}—{date}—{tweetId}—{index}_{mediaName}.{ext}"
    );
    const authorPreset = FILENAME_PRESETS.find((p) => p.id === "author-display-at");
    assert.ok(authorPreset);
    for (const token of ["{authorName}", "(@{author})", "{date}", "{time}", "{tweetId}", "{index}", "{ext}"]) {
      assert.ok(authorPreset.template.includes(token), `author preset should include ${token}`);
    }
    assert.ok(!authorPreset.template.includes("{authorId}"), "author preset must not mix numeric ID");

    const idPreset = FILENAME_PRESETS.find((p) => p.id === "author-numeric-id");
    assert.ok(idPreset);
    assert.ok(idPreset.template.includes("{authorId}"));

    const previewCtx = {
      author: "SpaceX",
      authorName: "SpaceX Official",
      authorId: "2126661000000000001",
      tweetId: "2126661268379426976",
      mediaName: "HYNrHZ_XUAAtPhd",
      type: "photo" as const,
      date: "2026-11-28T15:55:00Z",
      timezone: "utc" as const,
      ext: "jpg",
    };
    const first = renderFilename(authorPreset.template, { ...previewCtx, index: 1 });
    const second = renderFilename(authorPreset.template, { ...previewCtx, index: 2 });
    assert.notEqual(first, second, "multi-photo preset must keep unique {index} filenames");
  });

  it("sanitizes Windows-illegal characters, reserved names, and extreme lengths", () => {
    assert.equal(sanitizeFilename('bad<>:"/\\|?*name.jpg'), "bad_________name.jpg");
    assert.equal(sanitizeFilename("CON.mp4"), "_CON.mp4");
    const huge = `${"a".repeat(250)}.png`;
    const clamped = sanitizeFilename(huge, 100);
    assert.ok(clamped.length <= 100);
    assert.ok(clamped.endsWith(".png"));
  });

  it("resolves extensions from MIME and query params", () => {
    assert.equal(extensionFromMimeOrUrl("image/jpeg; charset=utf-8"), "jpg");
    assert.equal(extensionFromMimeOrUrl("video/mp4"), "mp4");
    assert.equal(
      extensionFromMimeOrUrl(null, "https://pbs.twimg.com/media/Abc123?format=png&name=orig"),
      "png"
    );
    assert.equal(
      extractMediaNameFromUrl("https://pbs.twimg.com/media/HYNrHZ_XUAAtPhd.jpg?name=large"),
      "HYNrHZ_XUAAtPhd"
    );
  });
});

describe("GraphQL & Syndication parser + LRU cache", () => {
  it("extracts TweetWithVisibilityResults, 2026 user.core schema, QRT, and highest bitrate MP4", () => {
    const payload = {
      data: {
        tweetResult: {
          result: {
            __typename: "TweetWithVisibilityResults",
            tweet: {
              rest_id: "2126661268379426976",
              core: {
                user_results: {
                  result: {
                    rest_id: "1234567890123456789",
                    core: { screen_name: "scarlettzen1", name: "Scarlett" },
                  },
                },
              },
              legacy: {
                created_at: "Sat Nov 28 15:55:00 +0000 2026",
                full_text: "Main video post",
                extended_entities: {
                  media: [
                    {
                      id_str: "2126661000000000001",
                      type: "video",
                      media_url_https: "https://pbs.twimg.com/media/HYNrHZ_XUAAtPhd.jpg",
                      video_info: {
                        variants: [
                          { content_type: "application/x-mpegURL", url: "https://video.twimg.com/a.m3u8" },
                          { bitrate: 632000, content_type: "video/mp4", url: "https://video.twimg.com/lo.mp4" },
                          { bitrate: 2176000, content_type: "video/mp4", url: "https://video.twimg.com/mid.mp4" },
                          { bitrate: 5184000, content_type: "video/mp4", url: "https://video.twimg.com/hi.mp4" },
                        ],
                      },
                    },
                  ],
                },
              },
              quoted_status_result: {
                result: {
                  rest_id: "2126623911911784658",
                  core: {
                    user_results: {
                      result: {
                        legacy: { id_str: "9876543210987654321", screen_name: "quoted_author", name: "Quoted" },
                      },
                    },
                  },
                  legacy: {
                    extended_entities: {
                      media: [
                        {
                          id_str: "2126623000000000002",
                          type: "photo",
                          media_url_https: "https://pbs.twimg.com/media/HYKWrjvW4AA5a0B.jpg",
                        },
                      ],
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    const records = extractTweetsFromGraphQL(payload);
    assert.equal(records.length, 2);

    const main = records.find((r) => r.tweetId === "2126661268379426976");
    assert.ok(main);
    assert.equal(main.author, "scarlettzen1");
    assert.equal(main.authorId, "1234567890123456789");
    assert.equal(main.medias.length, 1);
    assert.equal(main.medias[0].downloadUrl, "https://video.twimg.com/hi.mp4");
    assert.equal(selectVideoVariant(main.medias[0].variants, "balanced")?.url, "https://video.twimg.com/mid.mp4");

    const quoted = records.find((r) => r.tweetId === "2126623911911784658");
    assert.ok(quoted);
    assert.equal(quoted.author, "quoted_author");
    assert.equal(quoted.authorId, "9876543210987654321");
    assert.equal(
      quoted.medias[0].downloadUrl,
      "https://pbs.twimg.com/media/HYKWrjvW4AA5a0B?format=jpg&name=orig"
    );
  });

  it("extracts 2026 x-web schema (media_entities2, details, quoted_tweet_results)", () => {
    const payload = {
      data: {
        tweet_result_by_rest_id: {
          __typename: "TweetResults",
          rest_id: "1963997578376462829",
          result: {
            __isTweetResult: "Tweet",
            __typename: "Tweet",
            rest_id: "1963997578376462829",
            core: {
              user_results: {
                result: {
                  core: { screen_name: "GIPHY", name: "GIPHY" },
                },
              },
            },
            details: {
              created_at_ms: 1757088000000,
              full_text: "New x-web video post",
            },
            legacy: {
              lang: "en",
              entities: {
                media: [{ expanded_url: "https://x.com/GIPHY/status/1963997578376462829/video/1" }],
              },
            },
            media_entities2: [
              {
                __typename: "ApiMediaEntity",
                id_str: "1963997501775634432",
                type: "video",
                media_url_https:
                  "https://pbs.twimg.com/amplify_video_thumb/1963997501775634432/img/lMviN2aFoNLK9Um2.jpg",
                original_info: { width: 2574, height: 3218 },
                video_info: {
                  duration_millis: 15000,
                  variants: [
                    { content_type: "application/x-mpegURL", url: "https://video.twimg.com/a.m3u8" },
                    { bitrate: 632000, content_type: "video/mp4", url: "https://video.twimg.com/lo.mp4" },
                    { bitrate: 25128000, content_type: "video/mp4", url: "https://video.twimg.com/hi.mp4?tag=21" },
                  ],
                },
              },
            ],
            quoted_tweet_results: {
              __typename: "TweetResults",
              rest_id: "1957913440183373824",
              result: {
                __isTweetResult: "Tweet",
                __typename: "Tweet",
                rest_id: "1957913440183373824",
                core: {
                  user_results: {
                    result: { core: { screen_name: "gif_author", name: "GIF Author" } },
                  },
                },
                details: { created_at_ms: 1756900000000, full_text: "Quoted native GIF" },
                legacy: {
                  entities: {
                    media: [{ expanded_url: "https://x.com/gif_author/status/1957913440183373824" }],
                  },
                },
                media_entities2: [
                  {
                    __typename: "ApiMediaEntity",
                    id_str: "1957913440183373825",
                    type: "animated_gif",
                    media_url_https: "https://pbs.twimg.com/tweet_video_thumb/Gyvn5n8X0AAXK24.jpg",
                    original_info: { width: 480, height: 270 },
                    video_info: {
                      variants: [
                        {
                          bitrate: 0,
                          content_type: "video/mp4",
                          url: "https://video.twimg.com/tweet_video/Gyvn5n8X0AAXK24.mp4",
                        },
                      ],
                    },
                  },
                ],
              },
            },
          },
        },
      },
    };

    const records = extractTweetsFromGraphQL(payload);
    assert.equal(records.length, 2);

    const main = records.find((r) => r.tweetId === "1963997578376462829");
    assert.ok(main);
    assert.equal(main.author, "GIPHY");
    assert.equal(main.fullText, "New x-web video post");
    assert.equal(main.createdAt, new Date(1757088000000).toISOString());
    assert.equal(main.quotedTweetId, "1957913440183373824");
    assert.equal(main.medias.length, 1);
    assert.equal(main.medias[0].type, "video");
    assert.equal(main.medias[0].downloadUrl, "https://video.twimg.com/hi.mp4?tag=21");

    const quoted = records.find((r) => r.tweetId === "1957913440183373824");
    assert.ok(quoted);
    assert.equal(quoted.author, "gif_author");
    assert.equal(quoted.medias.length, 1);
    assert.equal(quoted.medias[0].type, "animated_gif");
    assert.equal(quoted.medias[0].downloadUrl, "https://video.twimg.com/tweet_video/Gyvn5n8X0AAXK24.mp4");
  });

  it("extracts unified_card media entities", () => {
    const payload = {
      data: {
        tweetResult: {
          result: {
            rest_id: "1999999999999999999",
            core: { user_results: { result: { legacy: { screen_name: "card_user" } } } },
            legacy: { full_text: "Card tweet" },
            card: {
              legacy: {
                binding_values: [
                  {
                    key: "unified_card",
                    value: {
                      string_value: JSON.stringify({
                        media_entities: {
                          "3_1": {
                            id_str: "1001",
                            type: "photo",
                            media_url_https: "https://pbs.twimg.com/media/CardImg01.png",
                          },
                        },
                      }),
                    },
                  },
                ],
              },
            },
          },
        },
      },
    };
    const [rec] = extractTweetsFromGraphQL(payload);
    assert.equal(rec.authorId, "unknown", "missing author ID should fall back to unknown");
    assert.equal(rec.medias.length, 1);
    assert.equal(rec.medias[0].downloadUrl, "https://pbs.twimg.com/media/CardImg01?format=png&name=orig");
  });

  it("parses public syndication payload and computes deterministic token", () => {
    const token = computeSyndicationToken("2126661268379426976");
    assert.ok(token.length > 0 && !token.includes("."));

    const recs = parseSyndicationTweet({
      id_str: "1805456475893928166",
      user: { id_str: "2222222222222222222", screen_name: "kirachem", name: "Kira" },
      mediaDetails: [
        {
          id_str: "1805450004041285634",
          type: "video",
          media_url_https: "https://pbs.twimg.com/media/GQ4_SPoakAAnW8e.jpg",
          video_info: {
            variants: [{ bitrate: 1000000, content_type: "video/mp4", url: "https://video.twimg.com/v.mp4" }],
          },
        },
      ],
    });
    assert.equal(recs.length, 1);
    assert.equal(recs[0].author, "kirachem");
    assert.equal(recs[0].authorId, "2222222222222222222");
    assert.equal(recs[0].medias[0].downloadUrl, "https://video.twimg.com/v.mp4");
  });

  it("evicts oldest entries in bounded LRU TweetCache", () => {
    const cache = new TweetCache(2);
    cache.put({ tweetId: "1", author: "a", authorName: "a", medias: [], cachedAt: 1 });
    cache.put({ tweetId: "2", author: "b", authorName: "b", medias: [], cachedAt: 2 });
    // Access "1" to refresh its recency
    assert.ok(cache.get("1"));
    cache.put({ tweetId: "3", author: "c", authorName: "c", medias: [], cachedAt: 3 });
    assert.equal(cache.size, 2);
    assert.equal(cache.get("2"), undefined);
    assert.ok(cache.get("1"));
    assert.ok(cache.get("3"));
  });

  it("reads TweetCache.peek without mutating LRU eviction order and precomputes media keys", () => {
    const cache = new TweetCache(2);
    const [rec1] = extractTweetsFromGraphQL({
      data: {
        tweetResult: {
          result: {
            __typename: "Tweet",
            rest_id: "1001",
            core: { user_results: { result: { legacy: { screen_name: "alice", name: "Alice" } } } },
            legacy: {
              extended_entities: {
                media: [
                  {
                    id_str: "m1",
                    type: "photo",
                    media_url_https: "https://pbs.twimg.com/media/PRECOMP_KEY_1.jpg",
                  },
                ],
              },
            },
          },
        },
      },
    });
    assert.equal(rec1.medias[0].previewMediaKey, "PRECOMP_KEY_1");
    assert.equal(rec1.medias[0].downloadMediaKey, "PRECOMP_KEY_1");

    cache.put(rec1);
    cache.put({ tweetId: "1002", author: "bob", authorName: "Bob", medias: [], cachedAt: 2 });
    // peek("1001") must NOT refresh "1001" as most-recently-used
    assert.equal(cache.peek("1001")?.tweetId, "1001");
    cache.put({ tweetId: "1003", author: "carol", authorName: "Carol", medias: [], cachedAt: 3 });
    assert.equal(cache.peek("1001"), undefined, "peek must not mutate LRU order");
    assert.equal(cache.peek("1002")?.tweetId, "1002");
    assert.equal(cache.peek("1003")?.tweetId, "1003");
  });
});

describe("media resolver helpers", () => {
  it("builds photo fallback chain and normalizes legacy URLs", () => {
    assert.equal(
      normalizePhotoUrl("https://pbs.twimg.com/media/EXLtL49UYAA7vCG.jpg:large", "orig"),
      "https://pbs.twimg.com/media/EXLtL49UYAA7vCG?format=jpg&name=orig"
    );

    const chain = buildPhotoFallbackChain(
      "https://pbs.twimg.com/media/HYNrHZ_XUAAtPhd?format=webp&name=small",
      "jpg"
    );
    assert.equal(chain[0].url, "https://pbs.twimg.com/media/HYNrHZ_XUAAtPhd?format=jpg&name=orig");
    assert.equal(chain[0].isSample, false);
    assert.ok(chain.some((c) => c.url.includes("format=png&name=orig") && !c.isSample));
    assert.ok(chain.some((c) => c.url.includes("name=large") && c.isSample));

    const webpChain = buildPhotoFallbackChain(
      "https://pbs.twimg.com/media/HYNrHZ_XUAAtPhd?format=jpg&name=small",
      "webp"
    );
    assert.equal(
      webpChain[0].url,
      "https://pbs.twimg.com/media/HYNrHZ_XUAAtPhd?format=webp&name=orig"
    );
  });

  it("sniffs image bytes and decides when local transcode is required", () => {
    const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10);
    const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    const webp = Uint8Array.of(
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50
    );
    assert.equal(sniffImageExtFromBytes(jpeg), "jpg");
    assert.equal(sniffImageExtFromBytes(png), "png");
    assert.equal(sniffImageExtFromBytes(webp), "webp");
    assert.equal(needsImageTranscode("png", "jpg"), true);
    assert.equal(needsImageTranscode("webp", "jpg"), true);
    assert.equal(needsImageTranscode("jpg", "jpg"), false);
    assert.equal(needsImageTranscode("png", "original"), false);
    assert.equal(needsImageTranscode("jpg", "webp"), true);
    assert.equal(needsImageTranscode("webp", "webp"), false);
  });

  it("derives direct GIF MP4 URL from tweet_video_thumb poster without API call", () => {
    assert.equal(
      deriveGifMp4Url("https://pbs.twimg.com/tweet_video_thumb/GX12345ab.jpg"),
      "https://video.twimg.com/tweet_video/GX12345ab.mp4"
    );
    assert.equal(deriveGifMp4Url("https://pbs.twimg.com/media/RegularImg.jpg"), null);
  });

  it("extracts stable media keys & status info", () => {
    assert.equal(
      extractMediaKeyFromUrl("https://pbs.twimg.com/media/HXBS_RyWMAAE_VR?format=jpg&name=small"),
      "HXBS_RyWMAAE_VR"
    );
    assert.equal(
      extractMediaKeyFromUrl("https://pbs.twimg.com/ext_tw_video_thumb/1418673666997489670/pu/img/x.jpg"),
      "1418673666997489670"
    );
    assert.deepEqual(
      extractStatusInfoFromUrl("https://x.com/SpaceX/status/1418667693016711170/photo/1"),
      { author: "SpaceX", tweetId: "1418667693016711170" }
    );
  });
});

describe("O(1) HistoryManager & AlttiRi JSON compatibility", () => {
  it("imports AlttiRi Click'n'Save export JSON and performs fast O(1) lookups at 10k scale", async () => {
    const history = new HistoryManager(new MemoryStorage());
    await history.init();

    const bulkImages = Array.from({ length: 10000 }, (_, i) => `IMG_${i}`);
    await history.replaceFromJson({
      "ujs-twitter-click-n-save-downloaded-image-names": bulkImages,
      "ujs-twitter-click-n-save-downloaded-video-tweet-ids": ["111222333", "444555666-1"],
      "ujs-twitter-click-n-save-downloaded-image-tweet-ids": ["999888777"],
    });

    assert.equal(history.getStats().images, 10000);
    assert.equal(history.getStats().videos, 2);

    const start = performance.now();
    for (let i = 0; i < 2000; i++) {
      assert.equal(history.hasImage(`IMG_${i * 4}`, undefined, "media"), true);
      assert.equal(history.hasImage(`MISSING_${i}`, undefined, "media"), false);
    }
    const elapsedMs = performance.now() - start;
    assert.ok(elapsedMs < 50, `Expected O(1) lookups < 50ms, got ${elapsedMs.toFixed(2)}ms`);

    // Merge additional native XMS export
    await history.mergeFromJson({
      version: 1,
      images: ["IMG_0", "NEW_IMG_1"],
      videos: ["777888999"],
      tweets: [],
    });
    assert.equal(history.getStats().images, 10001);
    assert.equal(history.getStats().videos, 3);
  });
});

describe("page-world network hook", () => {
  it("calls the original fetch with unmodified arguments before reading the request", () => {
    const src = buildPageHookSource("xms:net-capture");
    const fetchIdx = src.indexOf("window.fetch = function");
    const origCallIdx = src.indexOf("origFetch.apply(this, arguments)", fetchIdx);
    const inspectIdx = src.indexOf("urlOf(arguments[0])", origCallIdx);
    assert.ok(fetchIdx >= 0 && origCallIdx > fetchIdx);
    assert.ok(inspectIdx > origCallIdx, "must not inspect Request objects before origFetch runs");
    assert.equal(src.includes("targetWin.fetch"), false);
    assert.equal(src.includes("JSON.stringify"), true);
    assert.equal(src.includes('u.indexOf("/graphql/")'), true);
    assert.equal(src.includes("res.clone().json()"), false, "page hook must not call res.clone().json()");
    assert.equal(src.includes("JSON.parse"), false, "page hook must not call JSON.parse on response bodies");
    assert.equal(src.includes("res.clone().text()"), true, "page hook must forward raw text via res.clone().text()");
  });

  it("ingests newline-delimited raw-text events, drains via requestIdleCallback, and skips non-tweet bodies", async () => {
    const cache = new TweetCache(50);
    const stubCompat = { getPageWindow: () => ({ eval: () => undefined }) } as unknown as CompatLayer;
    const interceptor = new NetworkInterceptor(stubCompat, cache);

    const capturedBatches: string[][] = [];
    interceptor.setOnTweetsCaptured((recs) => {
      capturedBatches.push(recs.map((r) => r.tweetId));
    });

    // Stub document & requestIdleCallback for isolated unit testing
    const origDocument = (globalThis as Record<string, unknown>).document;
    const origRic = (globalThis as Record<string, unknown>).requestIdleCallback;
    const listeners = new Map<string, Array<(ev: Event) => void>>();
    const scheduledIdle: Array<(deadline: { timeRemaining: () => number; didTimeout: boolean }) => void> = [];

    (globalThis as Record<string, unknown>).document = {
      addEventListener(type: string, cb: (ev: Event) => void) {
        const list = listeners.get(type) ?? [];
        list.push(cb);
        listeners.set(type, list);
      },
      createElement() {
        throw new Error("no DOM script injection in unit test");
      },
      querySelector() {
        return null;
      },
      documentElement: {},
    };
    (globalThis as Record<string, unknown>).requestIdleCallback = (
      cb: (deadline: { timeRemaining: () => number; didTimeout: boolean }) => void
    ) => {
      scheduledIdle.push(cb);
      return scheduledIdle.length;
    };

    try {
      interceptor.start();
      const dispatch = (detail: unknown) => {
        for (const cb of listeners.get(NET_CAPTURE_EVENT) ?? []) {
          cb({ detail } as unknown as Event);
        }
      };

      // 1. Non-tweet endpoint (notifications) and non-tweet GraphQL op must record auth + queryId,
      //    but skip queueing and JSON.parse (even if body is invalid JSON!).
      dispatch(
        JSON.stringify({
          url: "https://x.com/i/api/2/notifications/all.json?count=20",
          auth: "Bearer notif_token_123",
        }) + "\n{not valid json at all}"
      );
      assert.equal(interceptor.getCapturedAuthorization(), "Bearer notif_token_123");
      assert.equal(interceptor.getPendingCount(), 0);
      assert.equal(scheduledIdle.length, 0);

      dispatch(
        JSON.stringify({
          url: "https://x.com/i/api/graphql/ViewerQid777/Viewer?variables=%7B%7D",
          auth: "Bearer viewer_token_456",
        }) + "\n{\"data\":{\"viewer\":{\"user_results\":{\"result\":{\"rest_id\":\"123\"}}}}}"
      );
      assert.equal(interceptor.getCapturedAuthorization(), "Bearer viewer_token_456");
      assert.equal(interceptor.getEndpoint("Viewer")?.queryId, "ViewerQid777");
      assert.equal(interceptor.getPendingCount(), 0);
      assert.equal(scheduledIdle.length, 0);

      // 2. Unknown endpoint without tweet/media markers is rejected before JSON.parse
      dispatch(
        JSON.stringify({
          url: "https://x.com/i/api/graphql/ConfigQid888/ClientConfig?variables=%7B%7D",
          auth: null,
        }) + "\n{\"data\":{\"flags\":{\"darkMode\":true}}}"
      );
      assert.equal(interceptor.getEndpoint("ClientConfig")?.queryId, "ConfigQid888");
      assert.equal(interceptor.getPendingCount(), 0);

      // 3. Qualifying HomeTimeline raw-text payload is queued and parsed only when idle callback runs
      const timelineJson = JSON.stringify({
        data: {
          home: {
            home_timeline_urt: {
              instructions: [
                {
                  entries: [
                    {
                      content: {
                        itemContent: {
                          tweet_results: {
                            result: {
                              __typename: "Tweet",
                              rest_id: "2126661268379426999",
                              core: {
                                user_results: {
                                  result: {
                                    __typename: "User",
                                    rest_id: "5555555555",
                                    core: { screen_name: "idle_author", name: "Idle Author" },
                                  },
                                },
                              },
                              legacy: {
                                id_str: "2126661268379426999",
                                full_text: "Parsed during idle callback",
                                extended_entities: {
                                  media: [
                                    {
                                      id_str: "999001",
                                      type: "photo",
                                      media_url_https: "https://pbs.twimg.com/media/IdlePhoto01.jpg",
                                    },
                                  ],
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  ],
                },
              ],
            },
          },
        },
      });

      dispatch(
        JSON.stringify({
          url: "https://x.com/i/api/graphql/HomeQid999/HomeTimeline?variables=%7B%7D",
          auth: "Bearer home_token_789",
        }) +
          "\n" +
          timelineJson
      );

      // Metadata recorded immediately; tweet parsing deferred until idle
      assert.equal(interceptor.getCapturedAuthorization(), "Bearer home_token_789");
      assert.equal(interceptor.getEndpoint("HomeTimeline")?.queryId, "HomeQid999");
      assert.equal(interceptor.getPendingCount(), 1);
      assert.equal(cache.size, 0, "payload should wait for idle callback before parsing");
      assert.equal(scheduledIdle.length, 1);

      // Trigger idle callback
      scheduledIdle.shift()!({ timeRemaining: () => 16, didTimeout: false });
      assert.equal(interceptor.getPendingCount(), 0);
      assert.equal(cache.size, 1);
      assert.equal(cache.get("2126661268379426999")?.author, "idle_author");
      assert.equal(interceptor.getStats().interceptedResponses, 1);
      assert.deepEqual(capturedBatches, [["2126661268379426999"]]);

      // 4. Already-parsed handleCapturedPayload remains synchronous for window.__XMS__.ingestGraphQL
      interceptor.handleCapturedPayload(
        "https://api.x.com/graphql/DirectQid111/TweetResultByRestId",
        {
          data: {
            tweetResult: {
              result: {
                __typename: "Tweet",
                rest_id: "2126661268379427000",
                core: { user_results: { result: { core: { screen_name: "direct_user", name: "Direct" } } } },
                legacy: { id_str: "2126661268379427000", full_text: "Direct object" },
              },
            },
          },
        },
        "Bearer direct_token"
      );
      assert.equal(interceptor.getEndpoint("TweetResultByRestId")?.queryId, "DirectQid111");
      assert.equal(cache.get("2126661268379427000")?.author, "direct_user");
    } finally {
      if (origDocument === undefined) delete (globalThis as Record<string, unknown>).document;
      else (globalThis as Record<string, unknown>).document = origDocument;
      if (origRic === undefined) delete (globalThis as Record<string, unknown>).requestIdleCallback;
      else (globalThis as Record<string, unknown>).requestIdleCallback = origRic;
    }
  });

  it("bounds idle queue size during bursts and falls back to setTimeout when requestIdleCallback is absent", async () => {
    const cache = new TweetCache(50);
    const stubCompat = { getPageWindow: () => ({}) } as unknown as CompatLayer;
    const interceptor = new NetworkInterceptor(stubCompat, cache, 2);

    const origRic = (globalThis as Record<string, unknown>).requestIdleCallback;
    delete (globalThis as Record<string, unknown>).requestIdleCallback;

    try {
      const makeTweetRaw = (id: string) =>
        JSON.stringify({
          data: {
            tweetResult: {
              result: {
                __typename: "Tweet",
                rest_id: id,
                core: { user_results: { result: { core: { screen_name: `u_${id}`, name: `U ${id}` } } } },
                legacy: { id_str: id, full_text: `Tweet ${id}` },
              },
            },
          },
        });

      interceptor.handleCapturedRawText("https://x.com/i/api/graphql/Q1/HomeTimeline", makeTweetRaw("1001"));
      interceptor.handleCapturedRawText("https://x.com/i/api/graphql/Q1/HomeTimeline", makeTweetRaw("1002"));
      interceptor.handleCapturedRawText("https://x.com/i/api/graphql/Q1/HomeTimeline", makeTweetRaw("1003"));

      // Queue is bounded to 2, dropping oldest ("1001")
      assert.equal(interceptor.getPendingCount(), 2);

      // Wait for setTimeout fallback to drain both queued items across ticks
      const deadline = Date.now() + 1000;
      while (interceptor.getPendingCount() > 0 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 5));
      }
      assert.equal(interceptor.getPendingCount(), 0);
      assert.equal(cache.get("1001"), undefined, "oldest burst item should be evicted when queue is full");
      assert.equal(cache.get("1002")?.author, "u_1002");
      assert.equal(cache.get("1003")?.author, "u_1003");
    } finally {
      if (origRic !== undefined) (globalThis as Record<string, unknown>).requestIdleCallback = origRic;
    }
  });

  it("pre-filters non-tweet endpoints and bodies lacking tweet/media markers", () => {
    assert.equal(isNonTweetEndpoint("https://x.com/i/api/2/notifications/all.json"), true);
    assert.equal(isNonTweetEndpoint("https://x.com/i/api/1.1/jot/client_event.json"), true);
    assert.equal(isNonTweetEndpoint("https://x.com/i/api/graphql/abc/UserByScreenName"), true);
    assert.equal(isNonTweetEndpoint("https://x.com/i/api/graphql/abc/HomeTimeline"), false);

    assert.equal(
      shouldParseRawPayload("https://x.com/i/api/2/notifications/all.json", '{"rest_id":"1"}'),
      false
    );
    assert.equal(
      shouldParseRawPayload("https://x.com/i/api/graphql/abc/HomeTimeline", '{"data":{"ok":true}}'),
      false
    );
    assert.equal(
      shouldParseRawPayload("https://x.com/i/api/graphql/abc/HomeTimeline", '{"data":{"rest_id":"123"}}'),
      true
    );
    assert.equal(
      shouldParseRawPayload("https://x.com/i/api/graphql/abc/TweetDetail", '{"data":{"media_entities2":[]}}'),
      true
    );
    assert.equal(
      shouldParseRawPayload("https://x.com/i/api/graphql/abc/TweetDetail", '{"data":{"video_info":{}}}'),
      true
    );
  });

  it("preserves timeline, retweet, and quoted-tweet extraction while skipping noisy metadata subtrees", () => {
    const payload = {
      data: {
        home: {
          home_timeline_urt: {
            instructions: [
              {
                entries: [
                  {
                    content: {
                      clientEventInfo: { rest_id: "9999999999", legacy: { id_str: "9999999999" } },
                      feedbackInfo: { rest_id: "8888888888", legacy: { id_str: "8888888888" } },
                      itemContent: {
                        tweet_results: {
                          result: {
                            __typename: "Tweet",
                            rest_id: "2126661268379427100",
                            core: {
                              user_results: {
                                result: {
                                  __typename: "User",
                                  rest_id: "7777777777",
                                  legacy: {
                                    screen_name: "rt_author",
                                    name: "RT Author",
                                    id_str: "7777777777",
                                    pinned_tweet_ids_str: ["2126661268379427100"],
                                  },
                                },
                              },
                            },
                            legacy: {
                              id_str: "2126661268379427100",
                              full_text: "RT @orig_author: Hello",
                              retweeted_status_result: {
                                result: {
                                  __typename: "Tweet",
                                  rest_id: "2126661268379427101",
                                  core: {
                                    user_results: {
                                      result: {
                                        __typename: "User",
                                        rest_id: "6666666666",
                                        core: { screen_name: "orig_author", name: "Orig Author" },
                                      },
                                    },
                                  },
                                  legacy: {
                                    id_str: "2126661268379427101",
                                    full_text: "Original retweeted photo",
                                    extended_entities: {
                                      media: [
                                        {
                                          id_str: "555001",
                                          type: "photo",
                                          media_url_https: "https://pbs.twimg.com/media/RetweetPhoto01.jpg",
                                        },
                                      ],
                                    },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                ],
              },
            ],
          },
        },
      },
    };

    const records = extractTweetsFromGraphQL(payload);
    assert.equal(records.length, 2, "must extract outer retweet and inner retweeted tweet, skipping metadata noise");
    assert.ok(records.find((r) => r.tweetId === "2126661268379427100" && r.author === "rt_author"));
    const inner = records.find((r) => r.tweetId === "2126661268379427101");
    assert.ok(inner);
    assert.equal(inner.author, "orig_author");
    assert.equal(inner.medias.length, 1);
    assert.equal(
      inner.medias[0].downloadUrl,
      "https://pbs.twimg.com/media/RetweetPhoto01?format=jpg&name=orig"
    );
  });

  it("parses both legacy and 2026 relay GraphQL endpoint URLs", () => {
    const relay = parseGraphQLEndpoint(
      "https://api.x.com/graphql/abc123/TweetResultByRestId?variables=%7B%22restId%22%3A%221%22%7D",
      "https://x.com"
    );
    assert.ok(relay);
    assert.equal(relay.style, "relay");
    assert.equal(relay.baseUrl, "https://api.x.com/graphql");
    assert.equal(relay.queryId, "abc123");
    assert.equal(relay.operation, "TweetResultByRestId");
    assert.equal(relay.variables, '{"restId":"1"}');

    const legacy = parseGraphQLEndpoint(
      "https://x.com/i/api/graphql/legacyQid/HomeTimeline?features=%7B%7D",
      "https://x.com"
    );
    assert.ok(legacy);
    assert.equal(legacy.style, "legacy");
    assert.equal(legacy.baseUrl, "https://x.com/i/api/graphql");
    assert.equal(legacy.queryId, "legacyQid");
    assert.equal(legacy.operation, "HomeTimeline");
  });
});

describe("Theme classifier & ConcurrentQueue", () => {
  it("classifies X Light, Dim, and Lights Out background colors accurately", () => {
    assert.equal(classifyXBackgroundColor("rgb(255, 255, 255)"), "light");
    assert.equal(classifyXBackgroundColor("rgb(21, 32, 43)"), "dim");
    assert.equal(classifyXBackgroundColor("rgb(0, 0, 0)"), "dark");
  });

  it("enables overlay kinds independently from settings", () => {
    const allOn = { enablePhotos: true, enableVideos: true, enableGifs: true };
    assert.equal(isMediaKindEnabled(allOn, "photo"), true);
    assert.equal(isMediaKindEnabled({ ...allOn, enablePhotos: false }, "photo"), false);
    assert.equal(isMediaKindEnabled({ ...allOn, enablePhotos: false }, "banner"), false);
    assert.equal(isMediaKindEnabled({ ...allOn, enableVideos: false }, "video"), false);
    assert.equal(isMediaKindEnabled({ ...allOn, enableGifs: false }, "animated_gif"), false);
    assert.equal(
      isMediaKindEnabled({ enablePhotos: false, enableVideos: true, enableGifs: false }, "multi"),
      true
    );
    assert.equal(
      isMediaKindEnabled({ enablePhotos: false, enableVideos: false, enableGifs: false }, "multi"),
      false
    );
  });

  it("clamps download-button inset to 0–96px", () => {
    assert.equal(clampButtonOffset(24), 24);
    assert.equal(clampButtonOffset(-8), 0);
    assert.equal(clampButtonOffset(200), 96);
    assert.equal(clampButtonOffset("12.6"), 13);
    assert.equal(clampButtonOffset("nope", 10), 10);
  });

  it("bounds max concurrency accurately in ConcurrentQueue", async () => {
    const q = new ConcurrentQueue(2);
    let running = 0;
    let peak = 0;

    const tasks = Array.from({ length: 6 }, (_, i) =>
      q.enqueue(async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, 20));
        running--;
        return i;
      })
    );

    const results = await Promise.all(tasks);
    assert.deepEqual(results, [0, 1, 2, 3, 4, 5]);
    assert.equal(peak, 2);
  });
});

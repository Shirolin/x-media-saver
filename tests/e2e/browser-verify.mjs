import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..", "..");
const tmpDir = path.join(rootDir, ".tmp");
mkdirSync(tmpDir, { recursive: true });

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error("No Chromium/Chrome/Edge browser found for E2E verification.");
}

// 1x1 PNG for bench/healthcheck traffic. Display photos are Unsplash JPEGs cached in .tmp.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);

const photoCacheDir = path.join(tmpDir, "e2e-photos");
const STOCK_FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "image/avif,image/webp,image/apng,image/jpeg,image/*,*/*;q=0.8",
};

const STOCK_PHOTOS = [
  {
    key: "PHOTO_A1",
    file: "photo-a1.jpg",
    urls: [
      "https://images.unsplash.com/photo-1516849841032-87cbff01fee3?auto=format&fit=crop&w=800&h=600&q=75",
      "https://picsum.photos/id/1015/800/600.jpg",
    ],
  },
  {
    key: "PHOTO_A2",
    file: "photo-a2.jpg",
    urls: [
      "https://images.unsplash.com/photo-1446776877081-d282a0f896e2?auto=format&fit=crop&w=800&h=600&q=75",
      "https://picsum.photos/id/1018/800/600.jpg",
    ],
  },
  {
    key: "PHOTO_A3",
    file: "photo-a3.jpg",
    urls: [
      "https://images.unsplash.com/photo-1541185933-ef5d8ac014c7?auto=format&fit=crop&w=800&h=600&q=75",
      "https://picsum.photos/id/1022/800/600.jpg",
    ],
  },
  {
    key: "PHOTO_A4",
    file: "photo-a4.jpg",
    urls: [
      "https://images.unsplash.com/photo-1517976487492-5750f3195933?auto=format&fit=crop&w=800&h=600&q=75",
      "https://picsum.photos/id/1040/800/600.jpg",
    ],
  },
  {
    key: "GIF",
    file: "gif-poster.jpg",
    urls: [
      "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=800&h=500&q=75",
      "https://picsum.photos/id/1025/800/500.jpg",
    ],
  },
];

/** @type {Record<string, Buffer>} */
const stockPhotoBytes = {};

async function fetchStockBuffer(urls, label) {
  const errors = [];
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: STOCK_FETCH_HEADERS, redirect: "follow" });
      if (!res.ok) {
        errors.push(`${url} → HTTP ${res.status}`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 8000) {
        errors.push(`${url} → too small (${buf.length} bytes)`);
        continue;
      }
      return buf;
    } catch (err) {
      errors.push(`${url} → ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  throw new Error(`Failed to download stock photo ${label}:\n${errors.join("\n")}`);
}

async function ensureStockPhotos() {
  mkdirSync(photoCacheDir, { recursive: true });
  await Promise.all(
    STOCK_PHOTOS.map(async (spec) => {
      const dest = path.join(photoCacheDir, spec.file);
      if (existsSync(dest) && statSync(dest).size > 8000) {
        stockPhotoBytes[spec.key] = readFileSync(dest);
        return;
      }
      const buf = await fetchStockBuffer(spec.urls, spec.key);
      writeFileSync(dest, buf);
      stockPhotoBytes[spec.key] = buf;
    })
  );
}

function imageContentType(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50) return "image/png";
  return "application/octet-stream";
}

function mediaForMockPath(urlPath) {
  if (urlPath.includes("PHOTO_A1")) return stockPhotoBytes.PHOTO_A1;
  if (urlPath.includes("PHOTO_A2")) return stockPhotoBytes.PHOTO_A2;
  if (urlPath.includes("PHOTO_A3")) return stockPhotoBytes.PHOTO_A3;
  if (urlPath.includes("PHOTO_A4")) return stockPhotoBytes.PHOTO_A4;
  if (urlPath.includes("tweet_video_thumb") || urlPath.includes("GIF98765")) return stockPhotoBytes.GIF;
  return TINY_PNG;
}

const newDomSnippetPath = path.join(tmpDir, "x-new-dom-sample.html");
const real2026Html = existsSync(newDomSnippetPath)
  ? readFileSync(newDomSnippetPath, "utf8")
  : `<article data-mock="2026">
      <div class="relative overflow-hidden rounded-md" style="width:320px;height:200px;background:#111;">
        <video poster="https://pbs.twimg.com/media/HYNrHZ_XUAAtPhd?format=jpg&name=medium"></video>
        <a href="/scarlettzen1/status/2126661268379426976/video/1">Full screen</a>
      </div>
      <div role="link" data-href="/scarlettzen1/status/2126623911911784658" data-slot="embedded-tweet-frame">
        <article>
          <div class="relative overflow-hidden" style="width:280px;height:180px;background:#222;">
            <video poster="https://pbs.twimg.com/media/HYKWrjvW4AA5a0B?format=jpg&name=medium"></video>
          </div>
        </article>
      </div>
      <a href="/scarlettzen1/status/2126661268379426976">Nov 28, 2026</a>
    </article>`;

function buildTestPageHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>SpaceX on X: "Starship launch photos" / X</title>
  <style>
    body {
      margin: 0;
      padding-bottom: 56px;
      background: #000;
      color: #e7e9ea;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .feed {
      max-width: 598px;
      margin: 0 auto;
      border-left: 1px solid #2f3336;
      border-right: 1px solid #2f3336;
    }
    article {
      padding: 12px 16px;
      border-bottom: 1px solid #2f3336;
    }
    article a { color: #1d9bf0; text-decoration: none; }
    .meta { color: #71767b; font-size: 15px; }
    .meta strong { color: #e7e9ea; }
    .grid-2x2 {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 2px;
      margin: 12px 0;
      border-radius: 16px;
      overflow: hidden;
    }
    .photo-box {
      position: relative;
      aspect-ratio: 4 / 3;
      height: auto;
      overflow: hidden;
      background: #202327;
    }
    .photo-box img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .engagement {
      display: flex;
      align-items: center;
      margin-top: 8px;
      margin-left: -12px;
      color: #71767b;
    }
    .x-engagement-button {
      appearance: none;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      cursor: pointer;
      font: inherit;
    }
    .x-engagement-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 2.5rem;
      padding: 0 0.75rem;
      box-sizing: border-box;
    }
    .x-engagement-pill > :first-child {
      width: 1.25rem;
      height: 1.25rem;
      display: block;
      flex-shrink: 0;
    }
    .relative { position: relative; }
    .overflow-hidden { overflow: hidden; }
    .bg-black { background: #111; }
    video { width: 100%; height: 180px; background: #18222f; display: block; border-radius: 16px; }
  </style>
</head>
<body>
  <main class="feed" id="feed">
    <!-- Case 1: Legacy X Multi-Photo Tweet (4 photos + t.co link + engagement bar) -->
    <article data-testid="tweet" id="legacy-multi-tweet">
      <div class="meta"><strong>SpaceX</strong> @SpaceX · <a href="/SpaceX/status/1888000111222333444"><time datetime="2026-11-28T10:00:00Z">Nov 28</time></a></div>
      <p>Four launch photos <a href="https://t.co/abc123XYZ">example.com/starship</a></p>
      <div class="grid-2x2">
        <a href="/SpaceX/status/1888000111222333444/photo/1" class="photo-box" data-testid="tweetPhoto">
          <img src="/mock-cdn/media/PHOTO_A1?format=jpg&name=small" alt="Photo 1" />
        </a>
        <a href="/SpaceX/status/1888000111222333444/photo/2" class="photo-box" data-testid="tweetPhoto">
          <img src="/mock-cdn/media/PHOTO_A2?format=jpg&name=small" alt="Photo 2" />
        </a>
        <a href="/SpaceX/status/1888000111222333444/photo/3" class="photo-box" data-testid="tweetPhoto">
          <img src="/mock-cdn/media/PHOTO_A3?format=jpg&name=small" alt="Photo 3" />
        </a>
        <a href="/SpaceX/status/1888000111222333444/photo/4" class="photo-box" data-testid="tweetPhoto">
          <img src="/mock-cdn/media/PHOTO_A4?format=jpg&name=small" alt="Photo 4" />
        </a>
      </div>
      <div role="group" class="engagement">
        <button type="button" class="group x-engagement-button text-secondary" aria-label="Reply">
          <span class="x-engagement-pill h-10 px-3"><svg fill="currentColor" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z"/></svg></span>
        </button>
        <button type="button" class="group x-engagement-button text-secondary" aria-label="Repost">
          <span class="x-engagement-pill h-10 px-3"><svg fill="currentColor" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"/></svg></span>
        </button>
        <button type="button" class="group x-engagement-button text-secondary" aria-label="Like">
          <span class="x-engagement-pill h-10 px-3"><svg fill="currentColor" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.358.63-2.92 1.61-.574 1.006-.597 2.45.148 4.023.897 1.876 2.413 3.322 4.798 5.198l.62.483.625-.484c2.386-1.875 3.9-3.32 4.798-5.196.745-1.575.722-3.02.147-4.023-.562-.98-1.675-1.54-2.92-1.61zM4.58 4.15c.808-1.41 2.41-2.17 4.04-2.26 1.581-.09 3.29.51 4.38 1.98 1.09-1.47 2.8-2.07 4.38-1.98 1.63.09 3.23.85 4.04 2.26.786 1.37.81 3.13-.14 5.14-1.04 2.17-3.07 4.09-5.68 6.14-.9.72-1.89 1.42-2.98 2.18-.16.11-.33.18-.5.18s-.34-.07-.5-.18c-1.09-.76-2.08-1.46-2.98-2.18-2.62-2.05-4.64-3.97-5.68-6.14-.95-2.01-.93-3.77-.14-5.14z"/></svg></span>
        </button>
        <div data-engagement-action="bookmark">
          <button type="button" class="group x-engagement-button text-secondary" aria-label="Bookmark">
            <span class="x-engagement-pill h-10 px-3"><svg fill="currentColor" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.69l6.5-4.64 6.5 4.64V4.5c0-.28-.224-.5-.5-.5h-11z"/></svg></span>
          </button>
        </div>
        <button data-engagement-action="share" type="button" class="group x-engagement-button text-secondary" aria-label="Share">
          <span class="x-engagement-pill h-10 px-3"><svg fill="currentColor" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"/></svg></span>
        </button>
      </div>
    </article>

    <!-- Case 2: Real 2026 X Redesign Tweet with Main Video + Embedded Quoted Video (Issue #67 regression test) -->
    <section id="redesign-2026-section">
      ${real2026Html}
    </section>

    <!-- Case 3: GIF tweet -->
    <article data-testid="tweet" id="gif-tweet">
      <div><strong>DemoGif</strong> @demogif · <a href="/demogif/status/1999111222333444555"><time>Nov 29</time></a></div>
      <div class="relative overflow-hidden" style="height:160px;border-radius:12px;">
        <video poster="/mock-cdn/tweet_video_thumb/GIF98765.jpg"></video>
      </div>
    </article>
  </main>
</body>
</html>`;
}

function buildRelayTweetPayload(tweetId, host) {
  const specs = {
    "2130000000000000001": {
      screen: "newvid",
      name: "New Vid",
      text: "2026 x-web video tweet",
      media: [
        {
          __typename: "ApiMediaEntity",
          id_str: "2130000000000000001",
          type: "video",
          media_url_https: `http://${host}/mock-cdn/amplify_video_thumb/2130000000000000001/img/poster.jpg`,
          original_info: { width: 1280, height: 720 },
          video_info: {
            variants: [
              { content_type: "application/x-mpegURL", url: `http://${host}/mock-cdn/new_video.m3u8` },
              { bitrate: 500000, content_type: "video/mp4", url: `http://${host}/mock-cdn/new_video_lo.mp4` },
              { bitrate: 9000000, content_type: "video/mp4", url: `http://${host}/mock-cdn/new_video_hi.mp4` },
            ],
          },
        },
      ],
    },
    "2130000000000000002": {
      screen: "newgif",
      name: "New Gif",
      text: "2026 x-web native GIF tweet",
      media: [
        {
          __typename: "ApiMediaEntity",
          id_str: "2130000000000000002",
          type: "animated_gif",
          media_url_https: "https://pbs.twimg.com/media/GIFNEWKEY.jpg",
          original_info: { width: 480, height: 270 },
          video_info: {
            variants: [
              { bitrate: 0, content_type: "video/mp4", url: `http://${host}/mock-cdn/new_gif.mp4` },
            ],
          },
        },
      ],
    },
    "2130000000000000006": {
      screen: "graphvid",
      name: "Graph Vid",
      text: "2026 x-web video resolved via relay GraphQL",
      media: [
        {
          __typename: "ApiMediaEntity",
          id_str: "2130000000000000006",
          type: "video",
          media_url_https: `http://${host}/mock-cdn/amplify_video_thumb/2130000000000000006/img/poster.jpg`,
          original_info: { width: 1280, height: 720 },
          video_info: {
            variants: [
              { bitrate: 700000, content_type: "video/mp4", url: `http://${host}/mock-cdn/graph_video_lo.mp4` },
              { bitrate: 7800000, content_type: "video/mp4", url: `http://${host}/mock-cdn/graph_video_hi.mp4` },
            ],
          },
        },
      ],
    },
    "2130000000000000005": {
      screen: "mixuser",
      name: "Mix User",
      text: "2026 x-web mixed media tweet",
      media: [
        {
          __typename: "ApiMediaEntity",
          id_str: "2130000000000000005",
          type: "photo",
          media_url_https: `http://${host}/mock-cdn/media/MIXPHOTO.jpg`,
          original_info: { width: 800, height: 600 },
        },
        {
          __typename: "ApiMediaEntity",
          id_str: "2130000000000000005",
          type: "video",
          media_url_https: `http://${host}/mock-cdn/amplify_video_thumb/2130000000000000005/img/poster.jpg`,
          original_info: { width: 1280, height: 720 },
          video_info: {
            variants: [
              { bitrate: 400000, content_type: "video/mp4", url: `http://${host}/mock-cdn/mix_video_lo.mp4` },
              { bitrate: 6400000, content_type: "video/mp4", url: `http://${host}/mock-cdn/mix_video_hi.mp4` },
            ],
          },
        },
      ],
    },
  };
  const spec = specs[tweetId];
  if (!spec) return null;
  return {
    data: {
      tweet_result_by_rest_id: {
        __typename: "TweetResults",
        rest_id: tweetId,
        result: {
          __isTweetResult: "Tweet",
          __typename: "Tweet",
          rest_id: tweetId,
          core: { user_results: { result: { core: { screen_name: spec.screen, name: spec.name } } } },
          details: { created_at_ms: 1757088000000, full_text: spec.text },
          legacy: {
            entities: { media: [{ expanded_url: `https://x.com/${spec.screen}/status/${tweetId}/video/1` }] },
          },
          media_entities2: spec.media,
        },
      },
    },
  };
}

async function startMockServer() {
  const mockRequests = [];
  const server = http.createServer((req, res) => {
    const url = req.url || "/";
    if (url.startsWith("/mock-cdn/") || url.includes("/graphql/")) {
      mockRequests.push(url);
    }
    if (url === "/" || url.startsWith("/SpaceX/status/")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(buildTestPageHtml());
      return;
    }
    if (url.startsWith("/mock-cdn/")) {
      const body = mediaForMockPath(url);
      const isMp4 = /\.mp4(?:\?|$)/i.test(url);
      res.writeHead(200, {
        "content-type": isMp4 ? "video/mp4" : imageContentType(body),
        "content-length": String(body.length),
        "last-modified": "Sat, 28 Nov 2026 15:55:00 GMT",
      });
      res.end(body);
      return;
    }
    if (url.includes("/i/api/graphql/")) {
      const payload = {
        data: {
          tweetResult: {
            result: {
              rest_id: "2126661268379426976",
              core: { user_results: { result: { rest_id: "34743251", core: { screen_name: "scarlettzen1", name: "Scarlett" } } } },
              legacy: {
                created_at: "Sat Nov 28 15:55:00 +0000 2026",
                extended_entities: {
                  media: [
                    {
                      id_str: "2126661000000000001",
                      type: "video",
                      media_url_https: "https://pbs.twimg.com/media/HYNrHZ_XUAAtPhd.jpg",
                      video_info: {
                        variants: [
                          { bitrate: 2048000, content_type: "video/mp4", url: `http://${req.headers.host}/mock-cdn/video_main.mp4` },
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
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(payload));
      return;
    }
    if (url.includes("/graphql/")) {
      let restId = "";
      try {
        const parsed = new URL(url, "http://localhost");
        const variables = JSON.parse(parsed.searchParams.get("variables") || "{}");
        restId = String(variables.restId || "");
      } catch {
        // ignore malformed variables
      }
      const payload = buildRelayTweetPayload(restId, req.headers.host);
      if (payload) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(payload));
        return;
      }
    }
    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return { server, port: addr.port, mockRequests };
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  async ready() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Browser exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`
      );
    }
    return res.result?.value;
  }
  close() {
    this.ws.close();
  }
}

async function run() {
  const userscriptPath = path.join(rootDir, "dist", "x-media-saver.user.js");
  assert.ok(existsSync(userscriptPath), "Built dist/x-media-saver.user.js must exist");
  const userscriptCode = readFileSync(userscriptPath, "utf8");

  await ensureStockPhotos();
  const { server, port, mockRequests } = await startMockServer();
  const chromeBin = findChromeBinary();
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const userDataDir = path.join(tmpDir, `chrome-profile-${Date.now()}`);

  const chrome = spawn(
    chromeBin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      "--window-size=1280,900",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let cdp;
  try {
    // Wait for CDP endpoint
    let targets = null;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        if (r.ok) {
          targets = await r.json();
          if (targets.length > 0) break;
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(targets && targets.length > 0, "Chrome CDP failed to start");

    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.ready();

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // Inject the built userscript at document-start just like Tampermonkey/Violentmonkey
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: userscriptCode,
    });

    const targetUrl = `http://127.0.0.1:${port}/SpaceX/status/1888000111222333444`;
    await cdp.send("Page.navigate", { url: targetUrl });
    await new Promise((r) => setTimeout(r, 900));

    // 1. Verify userscript booted, Shadow DOM mounted, overlay buttons injected
    const initCheck = await cdp.eval(`(() => {
      const legacyBtns = document.querySelectorAll('#legacy-multi-tweet .xms-btn');
      const saveAllBtn = document.querySelector('#legacy-multi-tweet .xms-save-all-btn');
      const shareBtn = document.querySelector('#legacy-multi-tweet [data-engagement-action="share"]');
      const bookmarkBtn = document.querySelector('#legacy-multi-tweet [data-engagement-action="bookmark"] button');
      const iconCenter = (el) => {
        const svg = el?.querySelector("svg");
        if (!svg) return null;
        const r = svg.getBoundingClientRect();
        return r.x + r.width / 2;
      };
      const sharePad = shareBtn ? getComputedStyle(shareBtn).paddingLeft : "";
      const savePad = saveAllBtn ? getComputedStyle(saveAllBtn).paddingLeft : "";
      const sharePill = shareBtn?.querySelector(".x-engagement-pill");
      const savePill = saveAllBtn?.querySelector(".x-engagement-pill");
      const sharePillPad = sharePill ? getComputedStyle(sharePill).paddingLeft : "";
      const savePillPad = savePill ? getComputedStyle(savePill).paddingLeft : "";
      const gapBookmarkShare = iconCenter(shareBtn) - iconCenter(bookmarkBtn);
      const gapShareSave = iconCenter(saveAllBtn) - iconCenter(shareBtn);
      const redesignBtns = document.querySelectorAll('#redesign-2026-section .xms-btn');
      const gifBtns = document.querySelectorAll('#gif-tweet .xms-btn');
      const directLink = document.querySelector('#legacy-multi-tweet a[data-xms-orig-href]');
      const shadowHost = document.getElementById('xms-shadow-host');
      return {
        hasHandle: Boolean(window.__XMS__),
        legacyBtnCount: legacyBtns.length,
        hasSaveAll: Boolean(saveAllBtn),
        saveAllHasCount: Boolean(saveAllBtn?.querySelector('.xms-save-all-count')),
        saveAllCloned: Boolean(saveAllBtn?.classList.contains("x-engagement-button") && savePill),
        saveAllPad: savePad,
        sharePad,
        savePillPad,
        sharePillPad,
        gapBookmarkShare,
        gapShareSave,
        saveAllLabel: saveAllBtn?.getAttribute('aria-label') || '',
        redesignBtnCount: redesignBtns.length,
        gifBtnCount: gifBtns.length,
        directLinkHref: directLink?.href || '',
        hasShadowRoot: Boolean(shadowHost?.shadowRoot),
        diag: window.__XMS__?.getDiagnostics(),
      };
    })()`);

    assert.equal(initCheck.hasHandle, true, "window.__XMS__ should be initialized");
    assert.equal(initCheck.legacyBtnCount, 4, "4 photo buttons should mount on 4-photo tweet");
    assert.equal(initCheck.hasSaveAll, true, "Save All button should mount on 4-photo tweet");
    assert.equal(initCheck.saveAllHasCount, false, "Save All should be an icon-only engagement control");
    assert.equal(initCheck.saveAllCloned, true, "Save All should clone the share engagement control");
    assert.equal(initCheck.saveAllPad, initCheck.sharePad, "Save All outer padding should match share");
    assert.equal(initCheck.savePillPad, initCheck.sharePillPad, "Save All pill padding should match share");
    assert.equal(initCheck.savePillPad, "12px", "2026 engagement pills use px-3 (12px)");
    assert.ok(
      Math.abs(initCheck.gapShareSave - initCheck.gapBookmarkShare) <= 1,
      "Icon-to-icon gap after share should match bookmark→share: " + JSON.stringify({
        gapBookmarkShare: initCheck.gapBookmarkShare,
        gapShareSave: initCheck.gapShareSave,
      })
    );
    assert.match(initCheck.saveAllLabel, /4/, "Save All aria-label should include the count");
    assert.equal(initCheck.redesignBtnCount, 2, "2 video buttons should mount on 2026 redesigned QRT tweet (main + quoted)");
    assert.equal(initCheck.gifBtnCount, 1, "GIF button should mount on GIF tweet");
    assert.equal(initCheck.directLinkHref, "https://example.com/starship", "t.co link should be unwrapped cleanly");
    assert.equal(initCheck.hasShadowRoot, true, "Shadow DOM host should exist");
    assert.equal(initCheck.diag.interceptorActive, true, "Passive network interceptor should be active");
    assert.equal(initCheck.diag.resolvedTheme, "dark", "Initial dark X page should resolve to dark theme");

    // 1b. Regression: enabling the script must NOT collapse photos or break page fetch()
    const imageHealth = await cdp.eval(`(async () => {
      const imgs = [...document.querySelectorAll('#legacy-multi-tweet img')];
      const sizes = imgs.map((img) => {
        const r = img.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), naturalWidth: img.naturalWidth, complete: img.complete };
      });
      let fetchOk = false;
      let requestFetchOk = false;
      try {
        const r1 = await fetch('/mock-cdn/media/HEALTHCHECK?format=jpg');
        fetchOk = r1.ok && (await r1.blob()).size > 0;
      } catch (e) {}
      try {
        const r2 = await fetch(new Request('/mock-cdn/media/HEALTHCHECK2?format=jpg'));
        requestFetchOk = r2.ok && (await r2.blob()).size > 0;
      } catch (e) {}
      const host = document.getElementById('xms-shadow-host');
      const hostRect = host.getBoundingClientRect();
      const wrappers = [...document.querySelectorAll('[data-xms-wrapper="true"]')];
      const forcedRelative = wrappers.filter((el) => el.style.position === "relative").length;
      return { sizes, fetchOk, requestFetchOk, hostW: hostRect.width, hostH: hostRect.height, forcedRelative };
    })()`);
    assert.equal(imageHealth.fetchOk, true, "page fetch() of media URLs must still succeed");
    assert.equal(imageHealth.requestFetchOk, true, "page fetch(new Request()) of media URLs must still succeed");
    assert.ok(
      imageHealth.sizes.length === 4 && imageHealth.sizes.every((s) => s.h >= 100 && s.w >= 100),
      "photo layout must remain visible after overlay injection: " + JSON.stringify(imageHealth.sizes)
    );
    assert.ok(imageHealth.sizes.every((s) => s.complete && s.naturalWidth > 0), "img elements must actually finish loading");
    assert.equal(imageHealth.hostW, 0, "settings host must not cover the viewport");
    assert.equal(imageHealth.hostH, 0, "settings host must not cover the viewport");
    assert.equal(imageHealth.forcedRelative, 0, "must not force position:relative onto X media wrappers");

    // 1c. Media-type filter: disabling photos hides photo buttons only; restoring remounts them
    const typeFilterCheck = await cdp.eval(`(async () => {
      const counts = () => ({
        photos: document.querySelectorAll('#legacy-multi-tweet .xms-btn').length,
        saveAll: Boolean(document.querySelector('#legacy-multi-tweet .xms-save-all-btn')),
        videos: document.querySelectorAll('#redesign-2026-section .xms-btn').length,
        gifs: document.querySelectorAll('#gif-tweet .xms-btn').length,
      });
      window.__XMS__.updateSettings({ enablePhotos: false });
      await new Promise(r => setTimeout(r, 150));
      const photosOff = counts();
      window.__XMS__.updateSettings({ enableVideos: false });
      await new Promise(r => setTimeout(r, 150));
      const videosOff = counts();
      window.__XMS__.updateSettings({ enableGifs: false });
      await new Promise(r => setTimeout(r, 150));
      const allOff = counts();
      window.__XMS__.updateSettings({ enablePhotos: true, enableVideos: true, enableGifs: true });
      await new Promise(r => setTimeout(r, 150));
      return { photosOff, videosOff, allOff, restored: counts() };
    })()`);
    assert.equal(typeFilterCheck.photosOff.photos, 0, "Disabling photos must hide photo download buttons");
    assert.equal(typeFilterCheck.photosOff.saveAll, false, "Save All should hide when no photo buttons remain");
    assert.equal(typeFilterCheck.photosOff.videos, 2, "Video buttons must stay when only photos are disabled");
    assert.equal(typeFilterCheck.photosOff.gifs, 1, "GIF buttons must stay when only photos are disabled");
    assert.equal(typeFilterCheck.videosOff.videos, 0, "Disabling videos must hide video download buttons");
    assert.equal(typeFilterCheck.videosOff.gifs, 1, "GIF buttons must stay when videos are disabled");
    assert.equal(typeFilterCheck.allOff.photos, 0);
    assert.equal(typeFilterCheck.allOff.videos, 0);
    assert.equal(typeFilterCheck.allOff.gifs, 0, "Disabling GIFs must hide GIF download buttons");
    assert.equal(typeFilterCheck.restored.photos, 4, "Re-enabling photos must remount photo buttons");
    assert.equal(typeFilterCheck.restored.saveAll, true, "Save All should return after photos are re-enabled");
    assert.equal(typeFilterCheck.restored.videos, 2, "Re-enabling videos must remount video buttons");
    assert.equal(typeFilterCheck.restored.gifs, 1, "Re-enabling GIFs must remount GIF buttons");

    // 2. Verify passive GraphQL fetch capture works without extra calls
    const captureCheck = await cdp.eval(`(async () => {
      await fetch('/i/api/graphql/LiveCapturedQid999/TweetResultByRestId?variables=%7B%7D');
      await new Promise(r => setTimeout(r, 150));
      return window.__XMS__.getDiagnostics();
    })()`);
    assert.ok(captureCheck.interceptedResponses >= 1, "Passive fetch interceptor should capture GraphQL JSON");
    assert.ok(captureCheck.cachedTweets >= 1, "TweetCache should store intercepted tweet");
    assert.ok(
      captureCheck.capturedQueryIds.includes("TweetResultByRestId"),
      "Interceptor should learn live GraphQL queryId"
    );

    // 3. Clicking a photo downloads, marks the button saved-now, and records history.
    const dlCheck = await cdp.eval(`(async () => {
      // Intercept blob anchor click so test does not pop OS file prompts
      const downloads = [];
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download) {
          downloads.push({ download: this.download, href: this.href });
          return;
        }
        return origClick.call(this);
      };

      const btn = document.querySelector('#legacy-multi-tweet .xms-btn');
      btn.click();
      await new Promise(r => setTimeout(r, 400));

      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      const toasts = Array.from(shadow.querySelectorAll('.toast')).map(t => t.textContent);
      return {
        downloads,
        btnState: btn.dataset.state,
        historyStats: window.__XMS__.getHistoryStats(),
        toasts,
      };
    })()`);

    assert.equal(dlCheck.downloads.length, 1, "Clicking photo button should download 1 file");
    assert.ok(dlCheck.downloads[0].download.includes("SpaceX"), "Filename should contain author");
    assert.ok(dlCheck.downloads[0].download.includes("1888000111222333444"), "Filename should contain tweet ID");
    assert.ok(dlCheck.downloads[0].download.endsWith(".jpg"), "Original format should keep the served JPEG");
    assert.equal(dlCheck.btnState, "saved-now", "Button should transition to saved-now state");
    assert.equal(dlCheck.historyStats.images, 1, "History should record 1 saved image");
    assert.equal(dlCheck.toasts.length, 1, "A single save should show one snackbar");
    assert.equal(dlCheck.toasts[0].trim(), "已保存");

    const toastBox = await cdp.eval(`(() => {
      const el = document.getElementById("xms-shadow-host").shadowRoot.querySelector(".toast");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    })()`);
    assert.ok(toastBox && toastBox.width > 0, "Snackbar should have a layout box for the close-up shot");
    const pad = 48;
    const toastShot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      clip: {
        x: Math.max(0, toastBox.x - pad),
        y: Math.max(0, toastBox.y - pad),
        width: toastBox.width + pad * 2,
        height: toastBox.height + pad * 2,
        scale: 4,
      },
    });
    writeFileSync(path.join(tmpDir, "verify-toast.png"), Buffer.from(toastShot.data, "base64"));

    // 3b. WebP transcode: stock photos are JPEG; webp preference must re-encode and rename
    const transcodeCheck = await cdp.eval(`(async () => {
      window.__XMS__.updateSettings({ imageFormat: 'webp' });
      const downloads = [];
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download) {
          downloads.push(this.download);
          return;
        }
        return origClick.call(this);
      };
      const btns = document.querySelectorAll('#legacy-multi-tweet .xms-btn');
      btns[1].click();
      await new Promise(r => setTimeout(r, 1500));
      window.__XMS__.updateSettings({ imageFormat: 'original' });
      return { downloads, btnState: btns[1]?.dataset.state };
    })()`);
    assert.equal(transcodeCheck.downloads.length, 1, "WebP preference should still download 1 file");
    assert.ok(
      transcodeCheck.downloads[0].endsWith(".webp"),
      "JPEG payload should be transcoded to WebP: " + transcodeCheck.downloads[0]
    );
    assert.equal(transcodeCheck.btnState, "saved-now");

    // 4. Capture feed overlay (saved check on glass, idle buttons, Save All, snackbar)
    await cdp.eval(`(() => {
      window.__XMS__.updateSettings({ buttonVisibility: 'always' });
      const other = document.getElementById("redesign-2026-section");
      const gif = document.getElementById("gif-tweet");
      if (other) other.hidden = true;
      if (gif) gif.hidden = true;
    })()`);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 640,
      height: 620,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await new Promise((r) => setTimeout(r, 200));
    const feedShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-feed-overlay.png"), Buffer.from(feedShot.data, "base64"));
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.eval(`(() => {
      const legacy = document.getElementById("legacy-multi-tweet");
      const other = document.getElementById("redesign-2026-section");
      const gif = document.getElementById("gif-tweet");
      if (legacy) legacy.hidden = true;
      if (other) other.hidden = true;
      if (gif) gif.hidden = false;
      window.scrollTo(0, 0);
    })()`);
    await new Promise((r) => setTimeout(r, 80));
    const progressBox = await cdp.eval(`(() => {
      const btn = document.querySelector("#gif-tweet .xms-btn");
      if (!btn) return null;
      btn.dataset.state = "downloading";
      btn.style.setProperty("--xms-progress", "0.62");
      btn.style.opacity = "1";
      btn.style.transform = "scale(1)";
      const r = btn.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, kind: btn.dataset.kind };
    })()`);
    assert.ok(progressBox && progressBox.width > 8 && progressBox.width < 120, "Badge pill should be a compact overlay, not the media box: " + JSON.stringify(progressBox));
    assert.ok(progressBox.y >= 0 && progressBox.y < 800, "Progress pill should be in the viewport");
    const progressPad = 28;
    const progressShot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      clip: {
        x: Math.max(0, progressBox.x - progressPad),
        y: Math.max(0, progressBox.y - progressPad),
        width: progressBox.width + progressPad * 2,
        height: progressBox.height + progressPad * 2,
        scale: 4,
      },
    });
    writeFileSync(path.join(tmpDir, "verify-progress.png"), Buffer.from(progressShot.data, "base64"));
    await cdp.eval(`(() => {
      const btn = document.querySelector("#gif-tweet .xms-btn");
      if (btn) {
        btn.dataset.state = "idle";
        btn.style.setProperty("--xms-progress", "0");
        btn.style.opacity = "";
        btn.style.transform = "";
      }
      const legacy = document.getElementById("legacy-multi-tweet");
      const other = document.getElementById("redesign-2026-section");
      const gif = document.getElementById("gif-tweet");
      if (legacy) legacy.hidden = false;
      if (other) other.hidden = false;
      if (gif) gif.hidden = false;
    })()`);

    // 4b. Verify Save All button downloads all 4 photos in parallel + verify Issue #67 video download resolves main video correctly
    const batchAndQrtCheck = await cdp.eval(`(async () => {
      window.__XMS__.updateSettings({
        filenameTemplate: '{authorName}(@{author})_{authorId}_{tweetId}_{index}.{ext}',
      });
      const downloads = [];
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download) {
          downloads.push(this.download);
          return;
        }
        return origClick.call(this);
      };

      // Trigger Save All on 4-photo tweet
      document.querySelector('#legacy-multi-tweet .xms-save-all-btn').click();
      await new Promise(r => setTimeout(r, 450));

      // Trigger main video button in 2026 X redesign QRT tweet (uses passively cached 2126661268379426976)
      const qrtButtons = document.querySelectorAll('#redesign-2026-section .xms-btn');
      qrtButtons[0].click();
      await new Promise(r => setTimeout(r, 450));

      return {
        downloads,
        mainVideoBtnState: qrtButtons[0]?.dataset.state,
        historyStats: window.__XMS__.getHistoryStats(),
      };
    })()`);
    assert.ok(batchAndQrtCheck.downloads.length >= 5, `Expected 4 batch photos + 1 main QRT video download, got ${batchAndQrtCheck.downloads.length}`);
    assert.ok(
      batchAndQrtCheck.downloads.some((f) => f.includes("2126661268379426976") && f.includes("scarlettzen1")),
      "Main video in 2026 redesigned QRT tweet must resolve to main tweet ID 2126661268379426976 (Issue #67)"
    );
    assert.ok(
      batchAndQrtCheck.downloads.some((f) =>
        f.includes("Scarlett(@scarlettzen1)_34743251_2126661268379426976_1")
      ),
      "Single download should carry display name, @username, numeric authorId, post ID, and index"
    );
    const groupDownloads = batchAndQrtCheck.downloads.filter((f) => f.includes("1888000111222333444"));
    assert.equal(groupDownloads.length, 4, "Save All should download all 4 group photos");
    assert.equal(new Set(groupDownloads).size, 4, "Group photos must stay unique via {index}");
    assert.ok(
      groupDownloads.every((f) => f.startsWith("SpaceX(@SpaceX)_unknown_1888000111222333444_")),
      "Missing authorId should fall back to unknown without blocking group downloads"
    );
    assert.equal(batchAndQrtCheck.mainVideoBtnState, "saved-now");

    // 4c. Issue #3 regression: 2026 x-web DOM + relay /graphql/ schema + delayed player + mixed Save All
    const xwebCheck = await cdp.eval(`(async () => {
      const downloads = [];
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download) {
          downloads.push(this.download);
          return;
        }
        return origClick.call(this);
      };
      const waitFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const feed = document.getElementById('feed');
      const section = document.createElement('section');
      section.id = 'xweb-2026-regression';
      section.innerHTML = [
        '<div data-href="/newvid/status/2130000000000000001">',
        '  <article class="flex flex-col gap-1">',
        '    <div class="relative overflow-hidden rounded-md" style="width:360px;height:200px;">',
        '      <div aria-label="Video" class="w-full" data-press-control role="group">',
        '        <div class="relative isolate z-0 flex aspect-video h-full w-full overflow-hidden bg-black">',
        '          <video poster="/mock-cdn/amplify_video_thumb/2130000000000000001/img/poster.jpg" muted playsinline></video>',
        '        </div>',
        '      </div>',
        '    </div>',
        '  </article>',
        '</div>',
        '<div data-href="/newgif/status/2130000000000000002">',
        '  <article class="flex flex-col gap-1">',
        '    <div class="relative overflow-hidden rounded-md" style="width:300px;height:170px;">',
        '      <video poster="/mock-cdn/media/GIFNEWKEY?format=jpg&amp;name=medium" muted playsinline></video>',
        '    </div>',
        '  </article>',
        '</div>',
        '<div data-href="/delay/status/2130000000000000003">',
        '  <article class="flex flex-col gap-1">',
        '    <div id="xweb-delay-box" class="relative overflow-hidden rounded-md" style="width:300px;height:170px;">',
        '      <div class="w-full" data-press-control role="group" aria-label="Video">',
        '        <img alt="Video thumbnail" src="/mock-cdn/amplify_video_thumb/2130000000000000003/img/poster.jpg" style="width:100%;height:100%;object-fit:cover;" />',
        '      </div>',
        '    </div>',
        '  </article>',
        '</div>',
        '<div data-href="/latesrc/status/2130000000000000004">',
        '  <article class="flex flex-col gap-1">',
        '    <div class="relative overflow-hidden rounded-md" style="width:300px;height:170px;">',
        '      <div class="w-full" data-press-control role="group" aria-label="Video">',
        '        <video id="xweb-late-video" muted playsinline></video>',
        '      </div>',
        '    </div>',
        '  </article>',
        '</div>',
        '<div data-href="/graphvid/status/2130000000000000006">',
        '  <article class="flex flex-col gap-1">',
        '    <div class="relative overflow-hidden rounded-md" style="width:300px;height:170px;">',
        '      <video poster="/mock-cdn/amplify_video_thumb/2130000000000000006/img/poster.jpg" muted playsinline></video>',
        '    </div>',
        '  </article>',
        '</div>',
        '<div data-href="/mix/status/2130000000000000005">',
        '  <article class="flex flex-col gap-1">',
        '    <div class="relative overflow-hidden rounded-md" style="width:200px;height:140px;">',
        '      <img src="/mock-cdn/media/MIXPHOTO?format=jpg&amp;name=small" alt="Photo" />',
        '    </div>',
        '    <div class="relative overflow-hidden rounded-md" style="width:200px;height:140px;">',
        '      <video poster="/mock-cdn/amplify_video_thumb/2130000000000000005/img/poster.jpg" muted playsinline></video>',
        '    </div>',
        '    <div role="group">',
        '      <button data-engagement-action="share" type="button" class="group x-engagement-button text-secondary" aria-label="Share">',
        '        <span class="x-engagement-pill h-10 px-3"><svg fill="currentColor" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M12 2L2 7l10 5 10-5-10-5z"/></svg></span>',
        '      </button>',
        '    </div>',
        '  </article>',
        '</div>',
      ].join('');
      feed.appendChild(section);
      await waitFrame();
      await waitFrame();

      const videoSel = '[data-href="/newvid/status/2130000000000000001"]';
      const gifSel = '[data-href="/newgif/status/2130000000000000002"]';
      const delaySel = '[data-href="/delay/status/2130000000000000003"]';
      const lateSrcSel = '[data-href="/latesrc/status/2130000000000000004"]';
      const graphSel = '[data-href="/graphvid/status/2130000000000000006"]';
      const mixSel = '[data-href="/mix/status/2130000000000000005"]';
      const countsBefore = {
        videoCount: section.querySelectorAll(videoSel + ' .xms-btn').length,
        videoKind: section.querySelector(videoSel + ' .xms-btn')?.dataset.kind,
        gifKindBefore: section.querySelector(gifSel + ' .xms-btn')?.dataset.kind,
        delayCountBefore: section.querySelectorAll(delaySel + ' .xms-btn').length,
        delayKindBefore: section.querySelector(delaySel + ' .xms-btn')?.dataset.kind,
        lateSourceKindBefore: section.querySelector(lateSrcSel + ' .xms-btn')?.dataset.kind,
        mixCountBefore: section.querySelectorAll(mixSel + ' .xms-btn').length,
        mixSaveAllBefore: Boolean(section.querySelector(mixSel + ' .xms-save-all-btn')),
      };

      for (const id of ['2130000000000000001', '2130000000000000002', '2130000000000000005']) {
        await fetch('/graphql/NewRelayQid123/TweetResultByRestId?variables=' + encodeURIComponent(JSON.stringify({ restId: id, withFocalTweet: true })));
      }
      await new Promise(r => setTimeout(r, 250));

      const gifBtnAfterFetch = section.querySelector(gifSel + ' .xms-btn');
      const countsAfterFetch = {
        gifCount: section.querySelectorAll(gifSel + ' .xms-btn').length,
        gifKind: gifBtnAfterFetch?.dataset.kind,
        gifBadge: gifBtnAfterFetch?.querySelector('.xms-btn-badge')?.textContent,
        intercepted: window.__XMS__.getDiagnostics().interceptedResponses,
      };

      const delayBox = document.getElementById('xweb-delay-box');
      const delayedVideo = document.createElement('video');
      delayedVideo.muted = true;
      delayedVideo.playsInline = true;
      delayedVideo.setAttribute('poster', '/mock-cdn/amplify_video_thumb/2130000000000000003/img/poster.jpg');
      delayBox.querySelector('[data-press-control]').appendChild(delayedVideo);
      const lateVideo = document.getElementById('xweb-late-video');
      const lateSource = document.createElement('source');
      lateSource.setAttribute('src', '/mock-cdn/tweet_video/GIFLATEKEY.mp4');
      lateSource.setAttribute('type', 'video/mp4');
      lateVideo.appendChild(lateSource);
      await waitFrame();
      await waitFrame();

      const countsAfterDelay = {
        delayCount: section.querySelectorAll(delaySel + ' .xms-btn').length,
        delayKind: section.querySelector(delaySel + ' .xms-btn')?.dataset.kind,
        lateSourceCount: section.querySelectorAll(lateSrcSel + ' .xms-btn').length,
        lateSourceKind: section.querySelector(lateSrcSel + ' .xms-btn')?.dataset.kind,
        lateSourceBadge: section.querySelector(lateSrcSel + ' .xms-btn-badge')?.textContent,
      };

      const videoBtn = section.querySelector(videoSel + ' .xms-btn');
      videoBtn.click();
      await new Promise(r => setTimeout(r, 500));
      gifBtnAfterFetch.click();
      await new Promise(r => setTimeout(r, 500));
      const graphBtn = section.querySelector(graphSel + ' .xms-btn');
      graphBtn.click();
      await new Promise(r => setTimeout(r, 600));
      section.querySelector(mixSel + ' .xms-save-all-btn').click();
      await new Promise(r => setTimeout(r, 800));

      return {
        countsBefore,
        countsAfterFetch,
        countsAfterDelay,
        downloads,
        videoBtnState: videoBtn.dataset.state,
        gifBtnState: gifBtnAfterFetch.dataset.state,
        graphBtnState: graphBtn.dataset.state,
      };
    })()`);

    assert.equal(xwebCheck.countsBefore.videoCount, 1, "2026 x-web video should mount one button");
    assert.equal(xwebCheck.countsBefore.videoKind, "video");
    assert.equal(xwebCheck.countsBefore.gifKindBefore, "video", "Ambiguous /media poster starts as video before metadata");
    assert.equal(xwebCheck.countsBefore.delayCountBefore, 1, "Poster-only media should mount one button");
    assert.equal(xwebCheck.countsBefore.delayKindBefore, "video");
    assert.equal(xwebCheck.countsBefore.lateSourceKindBefore, "video");
    assert.equal(xwebCheck.countsBefore.mixCountBefore, 2, "Mixed tweet should mount photo + video buttons");
    assert.equal(xwebCheck.countsBefore.mixSaveAllBefore, true, "Mixed tweet should mount Save All");
    assert.equal(xwebCheck.countsAfterFetch.gifCount, 1, "GIF reclassification must not duplicate buttons");
    assert.equal(xwebCheck.countsAfterFetch.gifKind, "animated_gif", "Relay GraphQL metadata must reclassify ambiguous media as native GIF");
    assert.equal(xwebCheck.countsAfterFetch.gifBadge, "GIF");
    assert.equal(xwebCheck.countsAfterFetch.intercepted >= 4, true, "Relay /graphql/ responses should be intercepted");
    assert.equal(xwebCheck.countsAfterDelay.delayCount, 1, "Delayed video mount must reuse the existing button");
    assert.equal(xwebCheck.countsAfterDelay.delayKind, "video");
    assert.equal(xwebCheck.countsAfterDelay.lateSourceCount, 1, "Late <source> must not duplicate buttons");
    assert.equal(xwebCheck.countsAfterDelay.lateSourceKind, "animated_gif", "Late tweet_video <source> should classify as GIF");
    assert.equal(xwebCheck.countsAfterDelay.lateSourceBadge, "GIF");
    assert.equal(xwebCheck.videoBtnState, "saved-now");
    assert.equal(xwebCheck.gifBtnState, "saved-now");
    assert.equal(xwebCheck.graphBtnState, "saved-now");
    const requested = mockRequests.join("\n");
    assert.ok(
      requested.includes("/mock-cdn/new_video_hi.mp4") && !requested.includes("/mock-cdn/new_video_lo.mp4"),
      "New-schema video should download the highest-bitrate MP4: " + requested
    );
    assert.ok(
      requested.includes("/mock-cdn/graph_video_hi.mp4") && !requested.includes("/mock-cdn/graph_video_lo.mp4"),
      "Uncached video should resolve through the learned relay GraphQL endpoint: " + requested
    );
    assert.ok(
      requested.includes("/mock-cdn/new_gif.mp4"),
      "Cached native GIF should download its MP4 variant: " + requested
    );
    assert.ok(
      requested.includes("/mock-cdn/mix_video_hi.mp4") && requested.includes("/mock-cdn/media/MIXPHOTO"),
      "Mixed-media Save All should download both photo and video: " + requested
    );
    assert.ok(
      xwebCheck.downloads.some((f) => f.includes("2130000000000000001")) &&
        xwebCheck.downloads.some((f) => f.includes("2130000000000000002")) &&
        xwebCheck.downloads.some((f) => f.includes("2130000000000000006")),
      "Downloads should retain tweet identity in filenames: " + JSON.stringify(xwebCheck.downloads)
    );
    assert.equal(
      xwebCheck.downloads.filter((f) => f.includes("2130000000000000005")).length,
      2,
      "Mixed-media Save All should produce photo and video files: " + JSON.stringify(xwebCheck.downloads)
    );

    // 5. Verify live Settings UI + Theme Switching (Dark -> Dim -> Light) + Live Filename Preview + Live Corner change
    const settingsUiCheck = await cdp.eval(`(() => {
      window.__XMS__.openSettings();
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      return {
        photos: Boolean(shadow.querySelector('input[data-setting="enablePhotos"]')),
        videos: Boolean(shadow.querySelector('input[data-setting="enableVideos"]')),
        gifs: Boolean(shadow.querySelector('input[data-setting="enableGifs"]')),
        title: shadow.querySelector('.modal-title')?.textContent,
        hasPreview: Boolean(shadow.querySelector('[data-role="pos-preview"]')),
        fabLabel: shadow.querySelector('.fab')?.getAttribute('aria-label'),
      };
    })()`);
    assert.equal(settingsUiCheck.photos, true, "Settings should expose a photos type toggle");
    assert.equal(settingsUiCheck.videos, true, "Settings should expose a videos type toggle");
    assert.equal(settingsUiCheck.gifs, true, "Settings should expose a GIFs type toggle");
    assert.equal(settingsUiCheck.title, "设置", "Settings dialog title should be the task name, not the product name");
    assert.equal(settingsUiCheck.hasPreview, true, "Appearance tab should show a live button-position preview");
    assert.equal(settingsUiCheck.fabLabel, "打开设置", "FAB should advertise settings, not download");
    await new Promise((r) => setTimeout(r, 200));
    const darkDownloadShot = await cdp.eval(`(() => {
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      shadow.querySelector('[data-tab="download"]').click();
      return true;
    })()`);
    assert.equal(darkDownloadShot, true);
    await new Promise((r) => setTimeout(r, 120));
    const downloadShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-dark-download.png"), Buffer.from(downloadShot.data, "base64"));
    await cdp.eval(`(() => {
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      shadow.querySelector('[data-tab="general"]').click();
    })()`);
    await new Promise((r) => setTimeout(r, 80));
    const darkShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-dark-settings.png"), Buffer.from(darkShot.data, "base64"));

    // Switch to Filename tab, update template, verify live preview & preset chip deactivation & Dim theme
    const filenameTabCheck = await cdp.eval(`(async () => {
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      shadow.querySelector('[data-tab="filename"]').click();
      await new Promise(r => setTimeout(r, 80));

      const tokenLabels = {};
      for (const tok of ['{authorName}', '{author}', '{authorId}', '{tweetId}']) {
        const chip = shadow.querySelector('[data-token="' + tok + '"]');
        tokenLabels[tok] = chip ? chip.querySelector('.token-label')?.textContent : null;
      }

      // Apply the clickable #1 preset (display name + @username + time + post ID)
      const presetBtn = Array.from(shadow.querySelectorAll('[data-preset]'))
        .find(b => (b.dataset.preset || '').includes('(@{author})'));
      presetBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const presetTemplate = shadow.querySelector('input[data-setting="filenameTemplate"]').value;
      const presetPreview = shadow.querySelector('[data-role="filename-preview"]').textContent;

      // Clicking {authorId} inserts it at the cursor
      const tokenInput = shadow.querySelector('input[data-setting="filenameTemplate"]');
      tokenInput.focus();
      tokenInput.setSelectionRange(tokenInput.value.length, tokenInput.value.length);
      shadow.querySelector('[data-token="{authorId}"]').click();
      await new Promise(r => setTimeout(r, 80));
      const tokenInsertValue = shadow.querySelector('input[data-setting="filenameTemplate"]').value;

      const input = shadow.querySelector('input[data-setting="filenameTemplate"]');
      input.value = '{dateCompact}_{author}_{index}.{ext}';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const preview = shadow.querySelector('[data-role="filename-preview"]').textContent;
      const activePresets = shadow.querySelectorAll('[data-preset].active').length;

      // Simulate X switching to Dim theme (#15202B)
      document.body.style.backgroundColor = 'rgb(21, 32, 43)';
      await new Promise(r => setTimeout(r, 80));
      const dimTheme = shadow.querySelector('.root').dataset.theme;
      const docDimTheme = document.documentElement.dataset.xmsTheme;
      return { preview, activePresets, dimTheme, docDimTheme, tokenLabels, presetTemplate, presetPreview, tokenInsertValue };
    })()`);
    assert.equal(filenameTabCheck.preview, "20261128_SpaceX_1.jpg");
    assert.equal(filenameTabCheck.activePresets, 0, "Custom template should clear active preset pill");
    assert.equal(filenameTabCheck.dimTheme, "dim", "Auto-theme should switch to Dim immediately");
    assert.equal(filenameTabCheck.docDimTheme, "dim", "html[data-xms-theme] should mirror Dim theme");
    assert.deepEqual(filenameTabCheck.tokenLabels, {
      "{authorName}": "显示名",
      "{author}": "@用户名",
      "{authorId}": "数字账号 ID",
      "{tweetId}": "帖子 ID",
    });
    assert.equal(
      filenameTabCheck.presetTemplate,
      "twitter_{authorName}(@{author})_{date}-{time}-{tweetId}_{index}.{ext}"
    );
    assert.equal(
      filenameTabCheck.presetPreview,
      "twitter_SpaceX Official(@SpaceX)_2026.11.28-155500-2126661268379426976_1.jpg"
    );
    assert.equal(
      filenameTabCheck.tokenInsertValue,
      `${filenameTabCheck.presetTemplate}{authorId}`
    );

    const dimShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-dim-filename.png"), Buffer.from(dimShot.data, "base64"));

    // Switch X background to Light (#FFFFFF), switch to History & Diagnostics tab, and verify live corner update
    const lightCheck = await cdp.eval(`(async () => {
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      shadow.querySelector('[data-tab="history"]').click();
      document.body.style.backgroundColor = 'rgb(255, 255, 255)';
      document.body.style.color = '#0f1419';
      window.__XMS__.updateSettings({ buttonCorner: 'bottom-left', buttonOffsetX: 24, buttonOffsetY: 36 });
      await new Promise(r => setTimeout(r, 80));
      shadow.querySelector('[data-tab="general"]').click();
      await new Promise(r => setTimeout(r, 80));
      shadow.querySelector('[data-corner="top-right"]').click();
      const ox = shadow.querySelector('input[data-setting="buttonOffsetX"]');
      ox.value = '48';
      ox.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(r => setTimeout(r, 80));
      const btn = document.querySelector('.xms-btn');
      const btnStyle = btn ? getComputedStyle(btn) : null;
      return {
        lightTheme: shadow.querySelector('.root').dataset.theme,
        docLightTheme: document.documentElement.dataset.xmsTheme,
        cornerAttr: document.documentElement.dataset.xmsCorner,
        offsetX: document.documentElement.style.getPropertyValue('--xms-btn-offset-x').trim(),
        offsetY: document.documentElement.style.getPropertyValue('--xms-btn-offset-y').trim(),
        pickerCount: shadow.querySelectorAll('[data-corner]').length,
        pickerPressed: shadow.querySelector('[data-corner="top-right"]')?.getAttribute('aria-pressed'),
        offsetXBadge: shadow.querySelector('[data-role="offset-x-val"]')?.textContent,
        btnTop: btnStyle?.top,
        btnRight: btnStyle?.right,
        statImages: shadow.querySelector('[data-stat="images"]').textContent,
        statVideos: shadow.querySelector('[data-stat="videos"]').textContent,
      };
    })()`);
    assert.equal(lightCheck.lightTheme, "light", "Auto-theme should switch to Light immediately");
    assert.equal(lightCheck.docLightTheme, "light", "html[data-xms-theme] should mirror Light theme");
    assert.equal(lightCheck.cornerAttr, "top-right", "Corner picker should apply live without reload");
    assert.equal(lightCheck.offsetX, "48px", "Horizontal inset slider should write CSS variable live");
    assert.equal(lightCheck.offsetY, "36px", "Vertical inset from API should persist until slider change");
    assert.equal(lightCheck.pickerCount, 4, "Position picker should expose all four corners");
    assert.equal(lightCheck.pickerPressed, "true", "Active corner cell should be pressed");
    assert.equal(lightCheck.offsetXBadge, "48", "Offset slider badge should track the live value");
    assert.equal(lightCheck.btnTop, "36px", "Download button should use configured vertical inset");
    assert.equal(lightCheck.btnRight, "48px", "Download button should use configured horizontal inset");
    assert.equal(lightCheck.statImages, "5", "History stats card should reflect all 5 saved images");
    assert.equal(lightCheck.statVideos, "5", "History stats card should reflect all 5 saved videos/GIFs");

    const lightGeneralShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-light-general.png"), Buffer.from(lightGeneralShot.data, "base64"));
    await cdp.eval(`(() => {
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      shadow.querySelector('[data-tab="history"]').click();
    })()`);
    await new Promise((r) => setTimeout(r, 120));
    const lightShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-light-history.png"), Buffer.from(lightShot.data, "base64"));

    // 5. Close modal and benchmark incremental DOM injection of 50 tweets (100 images)
    const perfCheck = await cdp.eval(`(async () => {
      window.__XMS__.closeSettings();
      const feed = document.getElementById('feed');
      const t0 = performance.now();
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 50; i++) {
        const art = document.createElement('article');
        art.dataset.testid = 'tweet';
        art.innerHTML = '<a href="/bench/status/' + (2200000000000000000 + i) + '/photo/1"><img src="/mock-cdn/media/BENCH_' + i + '_1?format=jpg&name=small" /></a>' +
                        '<a href="/bench/status/' + (2200000000000000000 + i) + '/photo/2"><img src="/mock-cdn/media/BENCH_' + i + '_2?format=jpg&name=small" /></a>';
        frag.appendChild(art);
      }
      feed.appendChild(frag);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const elapsedMs = performance.now() - t0;
      const totalBtns = document.querySelectorAll('.xms-btn').length;
      return { elapsedMs, totalBtns };
    })()`);

    assert.equal(perfCheck.totalBtns, 114, "All 100 newly added images + 14 existing media items should have buttons");
    assert.ok(perfCheck.elapsedMs < 250, `Incremental DOM processing for 100 images should be fast (<250ms), got ${perfCheck.elapsedMs.toFixed(1)}ms`);

    // 6. WCAG 2.2 Level A accessibility verification
    const a11yCheck = await cdp.eval(`(async () => {
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      const waitTick = (ms = 40) => new Promise(r => setTimeout(r, ms));

      // 6a. Zero .xms-btn elements nested inside <a> across the entire document (including 100 benchmark images)
      const nestedButtons = document.querySelectorAll('a .xms-btn').length;
      const totalButtons = document.querySelectorAll('.xms-btn').length;
      const sampleBtn = document.querySelector('#legacy-multi-tweet .xms-btn');
      const initialAriaBusy = sampleBtn?.getAttribute('aria-busy');
      const initialAriaDisabled = sampleBtn?.getAttribute('aria-disabled');
      const initialAriaLabel = sampleBtn?.getAttribute('aria-label');

      // 6b. Keyboard Copy direct URL via Shift+Enter on focused .xms-btn
      let copiedText = null;
      const origClipboard = navigator.clipboard;
      try {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (text) => {
              copiedText = text;
            },
          },
        });
      } catch {}
      sampleBtn.focus();
      sampleBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }));
      await waitTick(120);
      const copyToastTitle = shadow.querySelector('.toast-stack .toast-title')?.textContent?.trim() || null;

      // 6c. Opener focus restoration when FAB is hidden + background inert preservation
      const preExistingInertEl = document.createElement('div');
      preExistingInertEl.id = 'xms-pre-inert';
      preExistingInertEl.inert = true;
      document.documentElement.appendChild(preExistingInertEl);

      const openerBtn = document.createElement('button');
      openerBtn.id = 'xms-test-opener';
      openerBtn.type = 'button';
      openerBtn.textContent = 'Opener';
      document.body.appendChild(openerBtn);
      window.__XMS__.updateSettings({ showFloatingTrigger: false });
      openerBtn.focus();
      window.__XMS__.openSettings();
      await waitTick();

      const bodyInertWhileOpen = document.body.hasAttribute('inert');
      const modalNodeBefore = shadow.querySelector('.modal');

      // Tab trap: verify Tab from last control wraps to first and skips inactive tabindex="-1" tabs
      const inactiveTabInTrap = Array.from(shadow.querySelectorAll('.tab[tabindex="-1"]')).every(
        (t) => t.tabIndex === -1
      );
      const resetBtn = shadow.querySelector('[data-action="reset"]');
      resetBtn.focus();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      const wrappedToFirst = shadow.activeElement === shadow.querySelector('[data-action="close"]');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
      const wrappedToLast = shadow.activeElement === resetBtn;

      // Incremental DOM updates: verify focus stays on controls across modal actions
      // Ensure we start on the General tab (previous test left History active)
      const generalTab = shadow.querySelector('[data-tab="general"]');
      generalTab.click();
      const focusAfterTabSwitch = shadow.activeElement === generalTab;

      // 1) Locale change keeps focus on locale select
      const localeSelect = shadow.querySelector('select[data-setting="locale"]');
      localeSelect.focus();
      localeSelect.value = 'en';
      localeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      const focusAfterLocale = shadow.activeElement === localeSelect;

      // 2) showFloatingTrigger toggle inside <details> keeps focus on checkbox and keeps <details> open
      const moreFold = shadow.querySelector('#xms-panel-general details.fold');
      moreFold.open = true;
      const fabToggle = shadow.querySelector('input[data-setting="showFloatingTrigger"]');
      fabToggle.focus();
      fabToggle.checked = false;
      fabToggle.dispatchEvent(new Event('change', { bubbles: true }));
      const focusAfterFabToggle = shadow.activeElement === fabToggle && moreFold.open;

      // 3) show-fab callout button moves focus logically inside dialog (not body/host)
      const showFabBtn = shadow.querySelector('[data-action="show-fab"]');
      showFabBtn.focus();
      showFabBtn.click();
      const focusAfterShowFab = shadow.activeElement === localeSelect;
      // Hide FAB again to verify Escape restores focus to openerBtn even when FAB is hidden
      fabToggle.checked = false;
      fabToggle.dispatchEvent(new Event('change', { bubbles: true }));

      // 4) Switch to Filename tab, click preset chip -> focus stays on preset chip
      shadow.querySelector('[data-tab="filename"]').click();
      const presetChip = shadow.querySelector('[data-preset]');
      presetChip.focus();
      presetChip.click();
      const focusAfterPreset = shadow.activeElement === presetChip;

      // 5) Shadow DOM shortcut guard on /status/.../photo/1
      const origPath = location.pathname;
      history.replaceState(null, '', '/SpaceX/status/1888000111222333444/photo/1');
      let shortcutDownloads = 0;
      const origAnchorClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download) {
          shortcutDownloads++;
          return;
        }
        return origAnchorClick.call(this);
      };
      const tmplInput = shadow.querySelector('input[data-setting="filenameTemplate"]');
      tmplInput.focus();
      tmplInput.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', bubbles: true, composed: true, cancelable: true }));
      await waitTick(120);
      const downloadsWhenTypingSInShadow = shortcutDownloads;

      // 6) Reset Defaults -> in-modal persistent Undo toast inside focus trap
      resetBtn.focus();
      resetBtn.click(); // confirm prompt
      const focusAfterResetConfirm = shadow.activeElement === resetBtn;
      resetBtn.click(); // execute reset
      await waitTick(60);
      const focusAfterReset = shadow.activeElement === resetBtn;
      const undoToastInModal = Boolean(shadow.querySelector('.modal [data-role="modal-toast-region"] .toast-retry'));
      const undoToastHasClose = Boolean(shadow.querySelector('.modal [data-role="modal-toast-region"] .toast-close'));
      const modalShellReused = shadow.querySelector('.modal') === modalNodeBefore;

      // 6d) History tab toasts route to live modal toast region, keep focus, mark errors with role="alert", and fall back if modal closes
      shadow.querySelector('.modal [data-role="modal-toast-region"] .toast-close')?.click();
      await waitTick(40);
      const modalToastRegion = shadow.querySelector('.modal [data-role="modal-toast-region"]');
      const emptyToastRegionDisplay = modalToastRegion ? getComputedStyle(modalToastRegion).display : null;
      const emptyToastRegionHeight = modalToastRegion ? Math.round(modalToastRegion.getBoundingClientRect().height) : -1;

      const historyTab = shadow.querySelector('[data-tab="history"]');
      historyTab.click();
      await waitTick(40);

      const snapshotModalToast = () => {
        const modalToast = shadow.querySelector('.modal [data-role="modal-toast-region"] .toast');
        const bgToast = shadow.querySelector('.toast-stack .toast');
        return {
          inModal: Boolean(modalToast),
          inBg: Boolean(bgToast),
          kind: modalToast?.dataset.kind ?? null,
          role: modalToast?.getAttribute('role') ?? null,
          title: modalToast?.querySelector('.toast-title')?.textContent?.trim() ?? null,
          bgKind: bgToast?.dataset.kind ?? null,
          bgRole: bgToast?.getAttribute('role') ?? null,
          bgTitle: bgToast?.querySelector('.toast-title')?.textContent?.trim() ?? null,
        };
      };

      // Export history
      const exportBtn = shadow.querySelector('[data-action="export"]');
      exportBtn.focus();
      exportBtn.click();
      await waitTick(60);
      const historyExportToast = {
        ...snapshotModalToast(),
        focusKept: shadow.activeElement === exportBtn,
      };

      // Intercept hidden file inputs for merge/import/invalid/async-fallback tests
      let nextMockFiles = null;
      const origInputClick = HTMLInputElement.prototype.click;
      HTMLInputElement.prototype.click = function() {
        if (this.type === 'file' && nextMockFiles) {
          const files = nextMockFiles;
          nextMockFiles = null;
          Object.defineProperty(this, 'files', { configurable: true, value: files });
          this.dispatchEvent(new Event('change'));
          return;
        }
        return origInputClick.call(this);
      };

      const validHistoryJson = JSON.stringify({
        version: 1,
        exportedAt: '2026-11-28T15:55:00.000Z',
        images: ['img_test_1'],
        videos: ['vid_test_1'],
        tweets: ['1888000111222333444'],
      });

      // Merge valid JSON
      const mergeBtn = shadow.querySelector('[data-action="merge"]');
      nextMockFiles = [new File([validHistoryJson], 'history-merge.json', { type: 'application/json' })];
      mergeBtn.focus();
      mergeBtn.click();
      await waitTick(80);
      const historyMergeToast = {
        ...snapshotModalToast(),
        focusKept: shadow.activeElement === mergeBtn,
      };

      // Replace/Import valid JSON (2-step confirm)
      const importBtn = shadow.querySelector('[data-action="import"]');
      importBtn.focus();
      importBtn.click(); // confirm prompt
      nextMockFiles = [new File([validHistoryJson], 'history-replace.json', { type: 'application/json' })];
      importBtn.click(); // trigger picker
      await waitTick(80);
      const historyImportToast = {
        ...snapshotModalToast(),
        focusKept: shadow.activeElement === importBtn,
      };

      // Invalid JSON file -> error toast with role="alert"
      nextMockFiles = [new File(['{invalid json'], 'broken.json', { type: 'application/json' })];
      mergeBtn.focus();
      mergeBtn.click();
      await waitTick(80);
      const historyErrorToast = {
        ...snapshotModalToast(),
        focusKept: shadow.activeElement === mergeBtn,
      };

      // Clear history (2-step confirm)
      const clearBtn = shadow.querySelector('[data-action="clear"]');
      clearBtn.focus();
      clearBtn.click(); // confirm prompt
      clearBtn.click(); // execute clear
      await waitTick(80);
      const historyClearToast = {
        ...snapshotModalToast(),
        focusKept: shadow.activeElement === clearBtn,
      };

      // Close modal via Escape with FAB hidden -> restores focus to openerBtn & restores inert
      window.__XMS__.updateSettings({ showFloatingTrigger: false });
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await waitTick(40);
      const bodyInertAfterClose = document.body.hasAttribute('inert');
      const preExistingInertPreserved = preExistingInertEl.hasAttribute('inert');
      const restoredToOpener = document.activeElement === openerBtn;

      // Async fallback: if modal closes before importHistory finishes, toast falls back to un-inert .toast-stack
      window.__XMS__.openSettings();
      await waitTick(40);
      shadow.querySelector('[data-tab="history"]').click();
      await waitTick(40);
      let resolveDelayedFile;
      const delayedFile = {
        text: () => new Promise((resolve) => { resolveDelayedFile = resolve; }),
      };
      nextMockFiles = [delayedFile];
      shadow.querySelector('[data-action="merge"]').click();
      await waitTick(20);
      window.__XMS__.closeSettings();
      await waitTick(20);
      resolveDelayedFile(validHistoryJson);
      await waitTick(80);
      const historyAsyncFallbackToast = {
        ...snapshotModalToast(),
        toastStackInert: shadow.querySelector('.toast-stack')?.hasAttribute('inert') ?? true,
      };
      HTMLInputElement.prototype.click = origInputClick;
      shortcutDownloads = 0;

      // 7) Configurable lightbox shortcut: "off" blocks bare S, "alt+shift+s" ignores bare S and triggers on Alt+Shift+S
      window.__XMS__.updateSettings({ lightboxShortcut: 'off' });
      openerBtn.focus();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', bubbles: true, cancelable: true }));
      await waitTick(150);
      const downloadsWhenShortcutOff = shortcutDownloads;

      window.__XMS__.updateSettings({ lightboxShortcut: 'alt+shift+s' });
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', bubbles: true, cancelable: true }));
      await waitTick(150);
      const downloadsBareSWhenRemapped = shortcutDownloads;

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'S', code: 'KeyS', altKey: true, shiftKey: true, bubbles: true, cancelable: true }));
      await waitTick(350);
      const downloadsAltShiftSWhenRemapped = shortcutDownloads;

      // Cleanup
      history.replaceState(null, '', origPath);
      preExistingInertEl.remove();
      openerBtn.remove();
      window.__XMS__.updateSettings({ showFloatingTrigger: true, lightboxShortcut: 's', locale: 'zh-CN' });
      HTMLAnchorElement.prototype.click = origAnchorClick;
      try {
        if (origClipboard) Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClipboard });
      } catch {}

      return {
        nestedButtons,
        totalButtons,
        initialAriaBusy,
        initialAriaDisabled,
        initialAriaLabel,
        copiedText,
        copyToastTitle,
        bodyInertWhileOpen,
        inactiveTabInTrap,
        wrappedToFirst,
        wrappedToLast,
        focusAfterLocale,
        focusAfterFabToggle,
        focusAfterShowFab,
        focusAfterPreset,
        downloadsWhenTypingSInShadow,
        focusAfterResetConfirm,
        focusAfterReset,
        undoToastInModal,
        undoToastHasClose,
        modalShellReused,
        emptyToastRegionDisplay,
        emptyToastRegionHeight,
        historyExportToast,
        historyMergeToast,
        historyImportToast,
        historyErrorToast,
        historyClearToast,
        historyAsyncFallbackToast,
        bodyInertAfterClose,
        preExistingInertPreserved,
        restoredToOpener,
        downloadsWhenShortcutOff,
        downloadsBareSWhenRemapped,
        downloadsAltShiftSWhenRemapped,
      };
    })()`);

    assert.equal(a11yCheck.nestedButtons, 0, "Zero .xms-btn elements may have an ancestor <a>");
    assert.equal(a11yCheck.totalButtons, 114);
    assert.equal(a11yCheck.initialAriaBusy, "false");
    assert.equal(a11yCheck.initialAriaDisabled, "false");
    assert.ok(a11yCheck.initialAriaLabel && a11yCheck.initialAriaLabel.length > 0);
    assert.ok(a11yCheck.copiedText && a11yCheck.copiedText.includes("PHOTO_A1"), "Shift+Enter on focused .xms-btn should copy direct URL");
    assert.equal(a11yCheck.copyToastTitle, "已复制");
    assert.equal(a11yCheck.bodyInertWhileOpen, true, "Background document.body should be inert while modal is open");
    assert.equal(a11yCheck.inactiveTabInTrap, true, "Inactive tabs should keep tabindex=-1");
    assert.equal(a11yCheck.wrappedToFirst, true, "Tab from last modal control should wrap to first");
    assert.equal(a11yCheck.wrappedToLast, true, "Shift+Tab from first modal control should wrap to last");
    assert.equal(a11yCheck.focusAfterLocale, true, "Changing locale must not drop focus");
    assert.equal(a11yCheck.focusAfterFabToggle, true, "Toggling FAB visibility must preserve focus and <details> state");
    assert.equal(a11yCheck.focusAfterShowFab, true, "Activating show-fab callout must move focus to next logical control");
    assert.equal(a11yCheck.focusAfterPreset, true, "Clicking a filename preset must keep focus on the preset button");
    assert.equal(a11yCheck.downloadsWhenTypingSInShadow, 0, "Typing 's' inside Shadow DOM input over /photo/1 must not start a download");
    assert.equal(a11yCheck.focusAfterResetConfirm, true, "First Reset click must keep focus on Reset button");
    assert.equal(a11yCheck.focusAfterReset, true, "Second Reset click must keep focus on Reset button");
    assert.equal(a11yCheck.undoToastInModal, true, "Reset Defaults Undo toast must render inside the modal focus trap");
    assert.equal(a11yCheck.undoToastHasClose, true, "Interactive Undo toast must expose an explicit Close button");
    assert.equal(a11yCheck.modalShellReused, true, "Modal shell must be mounted once and patched incrementally");
    assert.notEqual(a11yCheck.emptyToastRegionDisplay, "none", "Empty .modal-toast-region must stay mounted in the accessibility tree");
    assert.equal(a11yCheck.emptyToastRegionHeight, 0, "Empty .modal-toast-region must occupy 0px height");
    for (const [label, res, expectedKind, expectedRole] of [
      ["Export", a11yCheck.historyExportToast, "success", null],
      ["Merge", a11yCheck.historyMergeToast, "success", null],
      ["Import", a11yCheck.historyImportToast, "success", null],
      ["Invalid file error", a11yCheck.historyErrorToast, "error", "alert"],
      ["Clear", a11yCheck.historyClearToast, "info", null],
    ]) {
      assert.equal(res.inModal, true, `${label} toast must render inside .modal [data-role="modal-toast-region"]`);
      assert.ok(res.title && res.title.length > 0, `${label} toast must render a non-empty message`);
      assert.notEqual(res.bgTitle, res.title, `${label} toast must not render inside inert .toast-stack`);
      assert.equal(res.kind, expectedKind, `${label} toast kind mismatch`);
      assert.equal(res.role, expectedRole, `${label} toast role mismatch`);
      assert.equal(res.focusKept, true, `${label} action must keep focus on its trigger button`);
    }
    assert.equal(a11yCheck.historyAsyncFallbackToast.inModal, false, "Async toast after modal close must not render in closed modal");
    assert.equal(a11yCheck.historyAsyncFallbackToast.inBg, true, "Async toast after modal close must fall back to .toast-stack");
    assert.equal(a11yCheck.historyAsyncFallbackToast.bgTitle, a11yCheck.historyMergeToast.title, "Async fallback toast must show the merged message in .toast-stack");
    assert.equal(a11yCheck.historyAsyncFallbackToast.toastStackInert, false, ".toast-stack must be un-inert after modal closes");
    assert.equal(a11yCheck.bodyInertAfterClose, false, "Closing modal must remove inert from document.body");
    assert.equal(a11yCheck.preExistingInertPreserved, true, "Closing modal must preserve pre-existing inert attributes");
    assert.equal(a11yCheck.restoredToOpener, true, "Closing modal must restore focus to opener even when FAB is hidden");
    assert.equal(a11yCheck.downloadsWhenShortcutOff, 0, "Disabled lightbox shortcut must not trigger downloads");
    assert.equal(a11yCheck.downloadsBareSWhenRemapped, 0, "Remapped lightbox shortcut must ignore bare S");
    assert.equal(a11yCheck.downloadsAltShiftSWhenRemapped, 1, "Remapped Alt+Shift+S shortcut must trigger download");

    // Capture screenshot of Settings modal with in-modal Reset Defaults Undo notification for visual verification
    await cdp.eval(`(() => {
      window.__XMS__.openSettings();
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      const resetBtn = shadow.querySelector('[data-action="reset"]');
      resetBtn.click();
      resetBtn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 120));
    const undoModalShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-modal-undo.png"), Buffer.from(undoModalShot.data, "base64"));

    // Capture screenshot of History tab with in-modal Export status toast
    await cdp.eval(`(() => {
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      shadow.querySelector('[data-tab="history"]').click();
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download) return;
        return origClick.call(this);
      };
      shadow.querySelector('[data-action="export"]').click();
      HTMLAnchorElement.prototype.click = origClick;
    })()`);
    await new Promise((r) => setTimeout(r, 160));
    const historyToastShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-modal-history-toast.png"), Buffer.from(historyToastShot.data, "base64"));
    await cdp.eval(`(() => { window.__XMS__.closeSettings(); })()`);

    // 7. WCAG 2.2 SC 1.4.10 Reflow (320px) & SC 1.4.4 Resize Text (200%) for toasts and Settings tabs
    const desktopTabRowCheck = await cdp.eval(`(async () => {
      window.__XMS__.updateSettings({ locale: 'en' });
      window.__XMS__.openSettings();
      await new Promise(r => setTimeout(r, 80));
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      const tabs = Array.from(shadow.querySelectorAll('.tab'));
      const tops = tabs.map(t => Math.round(t.getBoundingClientRect().top));
      const clipped = tabs.some(t => t.scrollWidth > t.clientWidth + 1);
      return { count: tabs.length, uniqueRows: new Set(tops).size, clipped };
    })()`);
    assert.equal(desktopTabRowCheck.count, 4, "Desktop Settings modal should render 4 tabs");
    assert.equal(desktopTabRowCheck.uniqueRows, 1, "All 4 tabs should remain on a single row on desktop");
    assert.equal(desktopTabRowCheck.clipped, false, "Desktop tab labels must not clip");

    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 320,
      height: 640,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await new Promise((r) => setTimeout(r, 120));

    const reflow320Modal = await cdp.eval(`(async () => {
      window.__XMS__.updateSettings({ locale: 'ko' });
      await new Promise(r => setTimeout(r, 80));
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      const modal = shadow.querySelector('.modal');
      const modalRect = modal.getBoundingClientRect();
      const tabsEl = shadow.querySelector('.tabs');
      const tabs = Array.from(shadow.querySelectorAll('.tab'));
      const tabMetrics = tabs.map(t => {
        const r = t.getBoundingClientRect();
        return {
          text: t.textContent?.trim(),
          scrollWidth: t.scrollWidth,
          clientWidth: t.clientWidth,
          left: r.left,
          right: r.right,
        };
      });

      // Trigger in-modal Undo toast and inject a long localized message + unbroken URL
      const resetBtn = shadow.querySelector('[data-action="reset"]');
      resetBtn.click();
      resetBtn.click();
      await new Promise(r => setTimeout(r, 80));
      const titleEl = shadow.querySelector('.modal-toast-region .toast-title');
      const retryEl = shadow.querySelector('.modal-toast-region .toast-retry');
      const closeEl = shadow.querySelector('.modal-toast-region .toast-close');
      titleEl.textContent =
        '파일 형식이 올바르지 않습니다. JSON 백업 파일을 선택하세요 — https://pbs.twimg.com/media/VeryLongUnbrokenFilename1234567890.jpg';
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      const titleRect = titleEl.getBoundingClientRect();
      const titleStyle = getComputedStyle(titleEl);
      const retryRect = retryEl.getBoundingClientRect();
      const closeRect = closeEl.getBoundingClientRect();
      return {
        modalWidth: modalRect.width,
        modalLeft: modalRect.left,
        modalRight: modalRect.right,
        tabsOverflow: tabsEl.scrollWidth > tabsEl.clientWidth + 1,
        tabMetrics,
        titleOverflow: titleEl.scrollWidth > titleEl.clientWidth + 1,
        titleHeight: titleRect.height,
        titleLineHeight: parseFloat(titleStyle.lineHeight),
        retryInViewport: retryRect.left >= 0 && retryRect.right <= 320.5,
        closeInViewport: closeRect.left >= 0 && closeRect.right <= 320.5,
      };
    })()`);
    assert.equal(reflow320Modal.tabsOverflow, false, "Settings .tabs must not overflow horizontally at 320px");
    assert.ok(
      reflow320Modal.tabMetrics.every(
        (t) =>
          t.scrollWidth <= t.clientWidth + 1 &&
          t.left >= reflow320Modal.modalLeft - 1 &&
          t.right <= reflow320Modal.modalRight + 1
      ),
      "Every .tab must fit inside .modal without horizontal clipping at 320px: " +
        JSON.stringify(reflow320Modal.tabMetrics)
    );
    assert.equal(reflow320Modal.titleOverflow, false, "In-modal .toast-title must not clip horizontally at 320px");
    assert.ok(
      reflow320Modal.titleHeight > reflow320Modal.titleLineHeight * 1.5,
      "Long in-modal toast must wrap onto multiple lines at 320px"
    );
    assert.equal(reflow320Modal.retryInViewport, true, ".toast-retry must stay inside the 320px viewport");
    assert.equal(reflow320Modal.closeInViewport, true, ".toast-close must stay inside the 320px viewport");

    const reflow320ModalShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-reflow-320-modal.png"), Buffer.from(reflow320ModalShot.data, "base64"));

    // 7b. 200% text resize check at 320px viewport
    const reflowZoom200 = await cdp.eval(`(async () => {
      window.__XMS__.updateSettings({ locale: 'en' });
      await new Promise(r => setTimeout(r, 80));
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      const zoomStyle = document.createElement('style');
      zoomStyle.id = 'xms-e2e-zoom200';
      zoomStyle.textContent = '.tab { font-size: 28px !important; } .toast-title { font-size: 30px !important; } .toast-retry { font-size: 26px !important; }';
      shadow.appendChild(zoomStyle);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      const modal = shadow.querySelector('.modal');
      const modalRect = modal.getBoundingClientRect();
      const tabsEl = shadow.querySelector('.tabs');
      const tabs = Array.from(shadow.querySelectorAll('.tab'));
      const tabTops = tabs.map(t => Math.round(t.getBoundingClientRect().top));
      const tabMetrics = tabs.map(t => {
        const r = t.getBoundingClientRect();
        return {
          text: t.textContent?.trim(),
          scrollWidth: t.scrollWidth,
          clientWidth: t.clientWidth,
          left: r.left,
          right: r.right,
        };
      });

      const titleEl = shadow.querySelector('.modal-toast-region .toast-title');
      const retryEl = shadow.querySelector('.modal-toast-region .toast-retry');
      const closeEl = shadow.querySelector('.modal-toast-region .toast-close');
      titleEl.textContent = '파일 형식이 올바르지 않습니다. JSON 백업 파일을 선택하세요';
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const titleRect = titleEl.getBoundingClientRect();
      const titleLineHeight = parseFloat(getComputedStyle(titleEl).lineHeight);
      const retryRect = retryEl.getBoundingClientRect();
      const closeRect = closeEl.getBoundingClientRect();

      return {
        modalLeft: modalRect.left,
        modalRight: modalRect.right,
        tabsOverflow: tabsEl.scrollWidth > tabsEl.clientWidth + 1,
        uniqueTabRows: new Set(tabTops).size,
        tabMetrics,
        titleOverflow: titleEl.scrollWidth > titleEl.clientWidth + 1,
        titleHeight: titleRect.height,
        titleLineHeight,
        retryInViewport: retryRect.left >= 0 && retryRect.right <= 320.5,
        closeInViewport: closeRect.left >= 0 && closeRect.right <= 320.5,
      };
    })()`);
    assert.equal(reflowZoom200.tabsOverflow, false, "Settings .tabs must not overflow horizontally at 200% text size");
    assert.ok(
      reflowZoom200.uniqueTabRows >= 2,
      "Settings .tabs should wrap onto multiple rows at 320px + 200% text size"
    );
    assert.ok(
      reflowZoom200.tabMetrics.every(
        (t) =>
          t.scrollWidth <= t.clientWidth + 1 &&
          t.left >= reflowZoom200.modalLeft - 1 &&
          t.right <= reflowZoom200.modalRight + 1
      ),
      "Every .tab must fit inside .modal without clipping at 200% text size: " +
        JSON.stringify(reflowZoom200.tabMetrics)
    );
    assert.equal(reflowZoom200.titleOverflow, false, ".toast-title must not clip horizontally at 200% text size");
    assert.ok(
      reflowZoom200.titleHeight > reflowZoom200.titleLineHeight * 1.5,
      "Long toast must wrap onto multiple lines at 200% text size"
    );
    assert.equal(reflowZoom200.retryInViewport, true, ".toast-retry must stay inside viewport at 200% text size");
    assert.equal(reflowZoom200.closeInViewport, true, ".toast-close must stay inside viewport at 200% text size");

    const reflowZoom200Shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-reflow-zoom200.png"), Buffer.from(reflowZoom200Shot.data, "base64"));

    // 7c. Floating .toast-stack wrapping at 320px viewport with long localized text + unbroken URL
    const reflow320FloatingToast = await cdp.eval(`(async () => {
      const shadow = document.getElementById('xms-shadow-host').shadowRoot;
      shadow.getElementById('xms-e2e-zoom200')?.remove();
      window.__XMS__.closeSettings();
      await new Promise(r => setTimeout(r, 80));

      const origClipboard = navigator.clipboard;
      try {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async () => {} },
        });
      } catch {}
      const sampleBtn = document.querySelector('#legacy-multi-tweet .xms-btn');
      sampleBtn.focus();
      sampleBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 120));

      const toastEl = shadow.querySelector('.toast-stack .toast');
      const titleEl = shadow.querySelector('.toast-stack .toast-title');
      titleEl.textContent =
        '原图不可用，已自动降级为可用最高清晰度 — https://pbs.twimg.com/media/LongUnbrokenMediaKey1234567890abcdef.jpg';
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      const toastRect = toastEl.getBoundingClientRect();
      const titleRect = titleEl.getBoundingClientRect();
      const titleLineHeight = parseFloat(getComputedStyle(titleEl).lineHeight);
      try {
        if (origClipboard) Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClipboard });
      } catch {}

      return {
        toastInViewport: toastRect.left >= 0 && toastRect.right <= 320.5,
        titleOverflow: titleEl.scrollWidth > titleEl.clientWidth + 1,
        titleHeight: titleRect.height,
        titleLineHeight,
      };
    })()`);
    assert.equal(reflow320FloatingToast.toastInViewport, true, "Floating .toast must stay inside the 320px viewport");
    assert.equal(reflow320FloatingToast.titleOverflow, false, "Floating .toast-title must not clip horizontally at 320px");
    assert.ok(
      reflow320FloatingToast.titleHeight > reflow320FloatingToast.titleLineHeight * 1.5,
      "Long floating toast must wrap onto multiple lines at 320px"
    );

    const reflow320ToastShot = await cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(tmpDir, "verify-reflow-320-toast.png"), Buffer.from(reflow320ToastShot.data, "base64"));

    // Restore default desktop viewport and locale
    await cdp.eval(`(() => { window.__XMS__.updateSettings({ locale: 'zh-CN' }); })()`);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    console.log("[e2e] ALL BROWSER CHECKS PASSED:", {
      initialButtons: initCheck.legacyBtnCount + initCheck.redesignBtnCount + initCheck.gifBtnCount,
      interceptedResponses: captureCheck.interceptedResponses,
      downloadedFile: dlCheck.downloads[0].download,
      themeTransitions: ["dark", filenameTabCheck.dimTheme, lightCheck.lightTheme],
      incremental100ImagesMs: Number(perfCheck.elapsedMs.toFixed(1)),
      screenshots: [
        ".tmp/verify-toast.png",
        ".tmp/verify-feed-overlay.png",
        ".tmp/verify-progress.png",
        ".tmp/verify-dark-settings.png",
        ".tmp/verify-dark-download.png",
        ".tmp/verify-dim-filename.png",
        ".tmp/verify-light-general.png",
        ".tmp/verify-light-history.png",
      ],
    });
  } finally {
    cdp?.close();
    chrome.kill("SIGKILL");
    server.close();
  }
}

run().catch((err) => {
  console.error("[e2e] FAILED:", err);
  process.exit(1);
});

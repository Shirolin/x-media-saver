# PROJECT.md

本仓库是给 [x.com](https://x.com) / [twitter.com](https://twitter.com) 的 userscript：在时间线、详情、灯箱给媒体加下载按钮，并从 GraphQL 缓存解析最高画质地址。安装产物是 `dist/x-media-saver.user.js`。

## 布局

| 路径 | 内容 |
|---|---|
| `src/` | TypeScript 源。`main.ts` 启动；`interceptor.ts` 注入 page-world hook；`dom-engine.ts` 挂按钮；`media-resolver.ts` 解析地址；`downloader.ts` 队列与转码。 |
| `scripts/build.mjs` | bun 打 **未 minify** 的 IIFE + userscript 头。`@version` / `@namespace` / `@author` 来自 `package.json`。 |
| `scripts/lint-meta.mjs` | 核对产物头是否符合 Greasy Fork 元数据规则（身份键、禁止 update URL、未 minify、小于 2 MB）。 |
| `dist/` | 可安装的 `.user.js`。e2e 和 Greasy Fork 同步都读这里，不要手改。必须进 git，webhook 只认 modified。 |
| `docs/RELEASING.md` | 上架与发版。 |
| `docs/greasyfork.md` | Greasy Fork Additional info（en / zh-CN / zh-TW / ja / ko）。 |
| `tests/unit/` | Node `--test`。纯逻辑：解析、文件名、转码嗅探、设置钳位。 |
| `tests/e2e/` | 无头 Chrome CDP。mock GraphQL + 本地夹具页，截图进 `.tmp/`。 |
| `docs/` | 人读的架构补充与 README 截图。 |

命令、依赖、版本看 `package.json`。Agent 门禁和坑看 [AGENTS.md](AGENTS.md)。领域词看 [GLOSSARY.md](GLOSSARY.md)。DOM / API 判据看 [docs/detection-audit.md](docs/detection-audit.md)。

## 数据流

```text
X 页面 fetch/XHR  ──page-world hook──► CustomEvent
                                         │
                                         ▼
                                  interceptor ──► tweet cache (LRU)
                                         │
用户点 overlay / Save All / 快捷键        │
                                         ▼
                                  media-resolver
                          cache → GraphQL → syndication
                                         │
                                         ▼
                                  downloader queue
                     GM_xhr / fetch + 可选 canvas 转码
                                         │
                                         ▼
                                  history (GM / IDB / LS)
```

拦截器只观察 X 已经发出的请求。下载走 Tampermonkey 的 `GM_xmlhttpRequest`（跨 CDN），不是把用户 cookie 发到第三方。

## 能力清单

下列条目是**现在仓库里能跑的事**，不是路线图。实现以 `src/` 为准。

- Overlay 按钮：图 / 视频 / GIF；四角 + 0–96px 边距；避免和别的脚本叠在一起。
- Save All：按当前开启的媒体类型过滤。
- 媒体类型开关：`enablePhotos` / `enableVideos` / `enableGifs` 独立；关了就不挂按钮。
- 图片转码：原图 / JPG / WebP。JPG/WebP 在本地 canvas 再编码，不只改 CDN `format=`。
- 视频：优先 `ext_tw_video` / `video.twimg.com` 最高码率 MP4；GIF 从 `tweet_video_thumb` 路径识别。
- 文件名模板：`TEMPLATE_TOKEN_DEFS`（`{author}` `{tweetId}` `{date}` `{mediaName}` `{ext}` 等）；预设在 `FILENAME_PRESETS`。
- 历史去重：按媒体或按推文；可导入 AlttiRi Twitter Click'n'Save JSON。
- 解析链：页面 GraphQL 缓存 → `TweetResultByRestId` → syndication。
- 主题：跟 X Light / Dim / Lights Out 走；设置面板在 Shadow DOM。
- 文案：en / zh-CN / zh-TW / ja / ko，跟浏览器语言。
- 管理器：Tampermonkey、Violentmonkey、Greasemonkey、AdGuard Extra、Userscripts (Safari)。

## 设置面

设置面板四个 tab：外观、保存、文件名、记录。存储键在 `STORAGE_KEYS`（`src/constants.ts`）。热键：`Alt+S` 开关面板；灯箱里 `S` 下当前图；`Shift+点击` 复制直链（可关）。

## 兼容层存储

`CompatLayer` 探测 `GM.*` / `GM_*`。有 GM 存储就用它；否则 IndexedDB `x_media_saver_db`；再否则 `localStorage`。Firefox 上 `GM_download` 经常不可用，下载回落到 blob URL + `<a download>`。

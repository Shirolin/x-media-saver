# AGENTS.md

给在本仓库改代码的 agent。人也可以当速查：哪些检查是真的、哪些坑不要再踩。

## Gates

`package.json` 的 `scripts` 是命令真值源。完整门禁是 `npm test`：先 build `dist/x-media-saver.user.js`，再跑 `tests/unit/`，再跑 `tests/e2e/browser-verify.mjs`。e2e 读的是刚编出来的产物，build 不能省、也不能放到 e2e 后面。

改 overlay、拦截器、设置面板、下载/转码后跑整条链。e2e 截图落到 `.tmp/verify-*.png`（gitignored）；要进 README 的图复制到 `docs/images/`。

## Page-world hook

X 的 `fetch` 在页面 realm。只通过 `buildPageHookSource` 注入的页面 JS 去包它（`GM_addElement` / eval / nonce script）。先用**未改过的参数**调用原始 `fetch`，再看响应。

不要把 sandbox 函数赋给 `unsafeWindow.fetch`：从 sandbox 读页面 `Request` / `Headers` 会抛，原始请求中断，时间线图片全部空白。回归锁在 `tests/unit` 的 page-world hook 用例和 e2e 的 `imageHealth`。

## Overlay CSS

下载按钮挂在已有媒体盒上。不要给 X 的绝对定位配图节点加 `position: relative !important`——会把高度压成 0。角落与边距只走 `html[data-xms-corner]` 和 `--xms-btn-offset-*`。理由写在 `src/dom-engine.ts` 的 `findMediaContainer`。

## GraphQL

按 `operationName` 和**现场学到的** queryId 匹配。`FALLBACK_QUERY_IDS` 只是冷启动兜底，会被拦截到的流量覆盖。代码里新写死一个 queryId 字面量当契约，就是 bug。

Syndication（`cdn.syndication.twimg.com/tweet-result`）是 GraphQL 都没有时的公开兜底，由设置 `enableSyndicationFallback` 控制。

## i18n

`src/i18n.ts`：`zhCN` 是键的主人，`en` / `zhTW` / `ja` / `ko` 是 `typeof zhCN`。加文案一次改五个对象。

## Temp files

探测脚本、e2e Chrome profile、中间截图放 `.tmp/`。不要在仓库根或 `D:\Project` 根新建一次性目录。

## Install identity

`@name` 加 `@namespace` 是管理器判断「已安装同一脚本」的身份。第一次公开上架之后这两行不要改。每次要发出去的 `dist/` 都先升 `package.json` 的 `version`——版本没变，管理器不会更新。产物保持未 minify 的 IIFE（Greasy Fork 代码规则）。头里不要写 `@updateURL` / `@downloadURL` / `@installURL`：GF 会剥掉，GitHub 安装跟安装时的 URL 更新。步骤在 `docs/RELEASING.md`。

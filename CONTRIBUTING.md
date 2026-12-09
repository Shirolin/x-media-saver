# 贡献指南

本仓库是给 x.com / twitter.com 的 userscript。改代码前读 [AGENTS.md](AGENTS.md) 的门禁和坑，以及 [PROJECT.md](PROJECT.md) 的数据流。

## 开发

需要 Node 和 bun（build 用 bun 打 IIFE）。依赖与脚本以 `package.json` 为准。

1. `npm install`
2. `npm run build` → `dist/x-media-saver.user.js`
3. 在 Tampermonkey / Violentmonkey 里「从文件安装」该产物，或把文件拖进扩展的 dashboard
4. 打开 `https://x.com`，时间线媒体右上角应出现下载按钮

改完 overlay、拦截器、解析、下载或设置面板，跑 `npm test`（build → unit → e2e）。e2e 需要本机 Chrome，会起无头实例并往 `.tmp/` 写截图。

## 改选择器或 GraphQL

不要凭记忆写 X 的 DOM。先更新 `tests/e2e/` 夹具（真实 `article` 的结构，隐私字段打码），再改 `src/dom-engine.ts` / `src/parser.ts`。queryId 必须能被拦截器覆盖，不能当写死的契约。详见 [docs/detection-audit.md](docs/detection-audit.md)。

## 文案

`src/i18n.ts` 一次改 `zhCN`、`en`、`zhTW`、`ja`、`ko`。设置面板和 toast 不要在 TSX/HTML 里塞未走 i18n 的用户可见字符串。

## 文档卫生

- Agent 门禁只写在 [AGENTS.md](AGENTS.md)。
- 能力清单、数据流写在 [PROJECT.md](PROJECT.md)，用指针指向代码，不要复制会过期的版本号表。
- 用户安装步骤写在 README。截图放 `docs/images/`，不要链 `.tmp/`。
- 发布记一笔 [CHANGELOG.md](CHANGELOG.md)。上架 Greasy Fork / 打 tag 的步骤在 [docs/RELEASING.md](docs/RELEASING.md)：升版本、提交 `dist/`、不要改 `@name`/`@namespace`、不要给产物加 `@updateURL`。

## 许可

贡献按 [MIT License](LICENSE) 授权。不要把 GPL 片段（例如从别的扩展拷来的整文件）混进来。

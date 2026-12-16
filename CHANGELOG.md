# Changelog

本文件格式遵循 [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/spec/v2.0.0.html)。

userscript 头里的 `@version` 来自 `package.json`，由 `scripts/build.mjs` 写入 `dist/x-media-saver.user.js`。

## [Unreleased]

## [1.2.0] - 2026-12-16

### Added

- 文件名模板新增 `{authorId}`（作者数字 ID）变量，并补充 6 个预设模板与变量标签示例（Issue #2）。

### Changed

- GitHub README 五语按 PostPress / X-Puzzle-Kit 的居中封面、徽章、预览和折叠 FAQ 重排。
- 设置面板整体打磨：统一深浅色主题层级、产品胶囊、位置预览、圆角选择器、滑块填充、统计卡与 Toast 图标；补齐键盘 Tab/方向键导航、焦点陷阱与关闭后焦点恢复；移动端统计卡不再折行。同步更新 README 截图。

### Fixed

- 适配 X 2026 新版前端：捕获 `/graphql/<queryId>/<operationName>` 端点并解析 `media_entities2` 等新字段，修复时间线视频与原生 GIF 漏识别、GIF 被误判为普通视频，以及延迟挂载播放器后按钮不更新或重复的问题（Issue #3）。

## [1.1.2] - 2026-12-11

### Changed

- 项目图标换成圆角矩形纸片叠图（照片 / 视频 / 下载），`@icon` 指向 `docs/images/icon.png`。

## [1.1.1] - 2026-12-11

### Changed

- 「保存全部」克隆分享钮再换图标；外层 padding 钉死为 0，左右空位只走内层 `px-3`，跟书签/分享同一档。

## [1.1.0] - 2026-12-11

### Added

- 界面语言补繁體中文、한국어；自动检测 `zh-TW` / `zh-HK` / `zh-Hant` 和 `ko`。
- 设置按任务重排：外观（含按钮位置预览）、保存、文件名、记录；引擎 / Syndication / 诊断 / 页面增强进高级。
- 设置页展示快捷键；文件名变量带人话标签；恢复默认可撤销。

### Changed

- README / Greasy Fork 附加说明补赞助：爱发电、Ko-fi；GitHub 用 `.github/FUNDING.yml`。
- GitHub README / About：标题和 FAQ 写清 Twitter / X（推特）图片、视频下载，补 topic。
- 设置语言、userscript `@name` / `@description`、Greasy Fork 附加说明、GitHub README 覆盖英 / 简 / 繁 / 日 / 韩。
- GitHub README 收成用户向：安装三步、功能说人话、五语同一结构；仓库目录表挪到 CONTRIBUTING / PROJECT。
- 右下角入口改为设置齿轮；新安装默认一直半透明显示下载按钮；右键不再默认劫持浏览器菜单。
- 已保存不再把 overlay 涂成薄荷绿；勾还是那颗玻璃钮。底栏提示改成 X 同款深色圆角条，不再堆文件名、也不再做成下载按钮的复制品。
- 下载进度改成按钮内从左往右的半透明填充，圆形和 MP4 胶囊都能跟上，不再套一圈对不齐的进度环。
- 「保存全部」收成操作栏同款：20px 实心下载图标、40px 热区，数量只留在提示里，不再角标。

## [1.0.9] - 2026-12-09

### Changed

- Greasy Fork / GitHub 检索文案：描述和附加说明写清 Twitter / X 图片、视频、GIF 下载，不改 `@name` / `@namespace`。

## [1.0.8] - 2026-12-09

### Changed

- 「保存全部」改成和书签/分享一样的 20×20 槽位，数量叠在右下角标上，不再把操作栏撑宽。

## [1.0.7] - 2026-12-07

### Changed

- 「保存全部」收成操作栏同款：下载图标 + 数量，不再显示「保存全部」文案。

## [1.0.6] - 2026-12-07

### Changed

- Userscript 头按 Greasy Fork / Tampermonkey 上架规则对齐：稳定 `@namespace`（GitHub homepage）、`@author`、`@homepageURL`、`@supportURL`、`@icon`、`@compatible`、SPDX `MIT`。不写 `@updateURL` / `@downloadURL`（GF 会剥掉；GitHub 安装跟安装来源更新）。
- 打包明确保持未 minify；`npm test` 增加 `lint:meta` 核对产物头。

## [1.0.5] - 2026-12-07

### Changed

- 设置面板按 X Light / Dim / Lights Out 的令牌重做：等宽 tab、标题区无副标题、关闭只在右上角、页脚「恢复默认」用文字按钮。
- Overlay 按钮改成毛玻璃圆形，边距与圆角跟原生控件对齐。

## [1.0.4] - 2026-12-07

### Added

- 图片保存格式选 JPG / WebP 时，在本地 canvas 再编码（质量 0.92），不再只改 CDN `format=`。
- 按文件魔数判断真实类型；JPEG 透明通道填白。

### Changed

- 需要转码时不用 `GM_download` 直接存 CDN 原字节，改为 blob URL 保存转码结果。

## [1.0.3] - 2026-12-07

### Added

- 「识别的媒体类型」：图片、视频、GIF 独立开关。关闭的类型不挂 overlay，Save All 和快捷键也跳过。

### Changed

- 开关变化时拆掉已挂的按钮并重建 WeakSet，避免关了类型按钮还留在 DOM 上。

## [1.0.2] - 2026-12-07

### Added

- 下载按钮位置：左上 / 右上 / 左下 / 右下，以及水平、垂直边距（0–96px，默认 10）。

### Changed

- 位置用 `html[data-xms-corner]` 和 CSS 变量 `--xms-btn-offset-*` 即时生效，不用改 X 节点的 `position`。

## [1.0.1] - 2026-12-07

### Fixed

- 启用脚本后时间线图片空白：sandbox `fetch` 读页面 `Request` 会抛，原始请求中断。改为只在 MAIN realm 包 `fetch`/`XHR`。
- 去掉给媒体包装加 `position: relative !important`：X 配图 `<a>` 是绝对定位，强制 relative 会把高度压成 0。

## [1.0.0] - 2026-12-07

### Added

- 首个可安装版本：overlay 下载、Save All、文件名模板、历史去重、GraphQL 拦截 + syndication 兜底、三主题设置面板、zh/en/ja。

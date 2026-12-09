# X Media Saver — 推特 / Twitter / X 图片视频下载

**推特图片视频下载**油猴脚本，在 [x.com](https://x.com) / [twitter.com](https://twitter.com) 时间线、推文详情、灯箱里一键保存原图、最高码率 MP4、GIF 和组图。按钮和设置面板跟 X 的 Light / Dim / Lights Out 走。

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [在 Greasy Fork 安装](https://greasyfork.org/zh-CN/scripts/609511-x-media-saver)（Tampermonkey / Violentmonkey）

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/zh-CN/scripts/609511-x-media-saver)
[![userscript](https://img.shields.io/badge/userscript-.user.js-yellow)](https://update.greasyfork.org/scripts/609511/X%20Media%20Saver.user.js)

<p>
  <img src="docs/images/feed-overlay.png" alt="Twitter / X（推特）时间线上的图片视频下载按钮" width="720" />
</p>

## 下载 Twitter / X（推特）图片、视频、GIF

1. 先装脚本管理器：[Tampermonkey](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/)、Greasemonkey、AdGuard Extra，或 Userscripts（Safari）。
2. **正式安装：** [Greasy Fork — 推特图片视频下载](https://greasyfork.org/zh-CN/scripts/609511-x-media-saver) 的绿色按钮。这份副本只从 Greasy Fork 更新。
3. **GitHub：** [Releases](https://github.com/Shirolin/x-media-saver/releases/latest) 或 `release` 分支上的 raw 文件。管理器之后一直向**当初那个 URL** 查更新。
4. 刷新 X。鼠标移到图或视频上，配置的角落（默认右上）会出现圆形保存按钮。

从本地 [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) 安装不会自动更新。发版流程：[docs/RELEASING.md](docs/RELEASING.md)。

## 功能

- 每张推特图片 / 视频 / GIF 一颗保存按钮；多图推文操作栏有 **Save All**
- **识别的媒体类型**：图片、视频、GIF 分开开关，关掉的类型不挂按钮
- **按钮位置**：四角 + 0–96px 边距，避免和别的脚本/插件叠在一起
- **原图 / JPG / WebP**：JPG、WebP 在本地 canvas 转码，不只改 CDN 的 `format=`
- 推文 payload 里有的话，下 `video.twimg.com` 最高码率 MP4
- 文件名模板（`src/constants.ts` 的 `TEMPLATE_TOKENS`）和四套预设
- 下载历史（按媒体或按推文）；可导入 Twitter Click'n'Save 的 JSON
- 解析顺序：页面 GraphQL 缓存 → `TweetResultByRestId` → 公开 syndication
- 设置面板在 Shadow DOM；界面语言 英 / 简 / 繁 / 日 / 韩，跟浏览器
- `Alt+S` 开关设置；灯箱里 `S` 保存当前图；`Shift+点击` 复制直链

<p>
  <img src="docs/images/settings-dark.png" alt="推特下载脚本设置面板（Lights Out）" width="360" />
  <img src="docs/images/settings-dim.png" alt="推特文件名模板设置（Dim）" width="360" />
  <img src="docs/images/settings-light.png" alt="推特下载历史（Light）" width="360" />
  <img src="docs/images/settings-download.png" alt="Twitter / X 下载选项（Lights Out）" width="360" />
</p>

## 原理

```text
X 页面 fetch/XHR  →  page-world hook  →  tweet cache
用户点击          →  resolver（缓存 → GraphQL → syndication）
                  →  下载队列 + 可选转码
                  →  历史写入 GM 存储 / IndexedDB / localStorage
```

挂钩打在**页面** realm，Tampermonkey sandbox 不碰 X 的 `Request`。架构和能力清单：[PROJECT.md](PROJECT.md)。用词：[GLOSSARY.md](GLOSSARY.md)。

## 开发

命令以 `package.json` 为准。`npm test` = 编译 `dist/x-media-saver.user.js` → unit → 无头 Chrome e2e。给 agent 的门禁和坑：[AGENTS.md](AGENTS.md)。改代码：[CONTRIBUTING.md](CONTRIBUTING.md)。

## 常见问题

**怎么下载推特原图？**  
鼠标移到图上点 overlay。脚本走 orig CDN，不是时间线缩略图。

**怎么下载 Twitter / X 视频成 MP4？**  
视频上同一颗按钮。推文 payload 里有多种码率时，选 `video.twimg.com` 最高码率 MP4。

**多图推文怎么一次保存？**  
操作栏的 **Save All**（当前推文至少 2 个已开启类型的媒体）。

**和 Twitter Click'n'Save 什么关系？**  
同一类工具（按钮、文件名、历史）。历史可以导入 Click'n'Save 的 JSON。本仓库是另一套 TypeScript 实现，不是 fork。见 [CREDITS.md](CREDITS.md)。

**启用脚本后时间线图片全白。**  
1.0.0 把 sandbox 的 `fetch` 挂到了页面上。现在的包只在 MAIN realm 挂钩。重装 `dist/x-media-saver.user.js` ≥ 1.0.1，再强制刷新 X。

**按钮挡住别的扩展。**  
设置 → 一般 → 按钮角落和边距。

**只要视频、不要图。**  
设置 → 一般 → 识别的媒体类型：只留视频。Save All 用同一套过滤。

**选了 JPG，下下来还是 PNG。**  
需要 ≥ 1.0.4。脚本按文件头嗅探再本地转码；CDN 的 `format=jpg` 不够。

**会不会把时间线传到服务器？**  
不会。[PRIVACY.zh-CN.md](PRIVACY.zh-CN.md)。

## 文档

| 文件 | 内容 |
|---|---|
| [README.md](README.md) / [README.zh-TW.md](README.zh-TW.md) / [README.ja.md](README.ja.md) / [README.ko.md](README.ko.md) | English / 繁體 / 日本語 / 한국어 |
| [PRIVACY.zh-CN.md](PRIVACY.zh-CN.md) / [PRIVACY.md](PRIVACY.md) | 脚本读什么、存在哪 |
| [SECURITY.md](SECURITY.md) | 漏洞怎么报 |
| [AGENTS.md](AGENTS.md) | agent 门禁和坑 |
| [PROJECT.md](PROJECT.md) | 目录、数据流、能力清单 |
| [GLOSSARY.md](GLOSSARY.md) | 本仓库领域词 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 开发与文档卫生 |
| [CHANGELOG.md](CHANGELOG.md) | Keep a Changelog |
| [CREDITS.md](CREDITS.md) | 先前实现与商标 |
| [docs/detection-audit.md](docs/detection-audit.md) | X DOM / GraphQL 判据档位 |
| [docs/RELEASING.md](docs/RELEASING.md) | Greasy Fork + GitHub Release |
| [docs/greasyfork.zh-CN.md](docs/greasyfork.zh-CN.md) | Greasy Fork 附加说明（英 / 简 / 繁 / 日 / 韩） |

## 许可

[MIT](LICENSE)。与 X Corp. 无关。先前实现见 [CREDITS.md](CREDITS.md)。

<p>
  <img src="docs/images/icon.png" alt="X Media Saver" width="96" height="96" />
</p>

# X Media Saver

在 [x.com](https://x.com) / [twitter.com](https://twitter.com) **一键保存图片、视频、GIF 和组图**。按钮和设置跟 X 的 Light、Dim、Lights Out 走。

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/zh-CN/scripts/609511-x-media-saver)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<p>
  <img src="docs/images/feed-overlay.png" alt="时间线上图片和视频的下载按钮" width="720" />
</p>

## 安装

1. 先装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)（Greasemonkey、AdGuard Extra、Safari 的 Userscripts 也可以）。
2. 打开 [Greasy Fork — X Media Saver](https://greasyfork.org/zh-CN/scripts/609511-x-media-saver)，点绿色安装按钮。这份副本从 Greasy Fork 更新。
3. 刷新 X。鼠标移到图或视频上会出现保存按钮（默认右上）。

从本地 [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) 或 GitHub URL 安装的，**不会**跟 Greasy Fork 更新。管理器一直向当初那个 URL 查更新。

## 功能

- 每张图、每个视频、每个 GIF 一颗按钮；两张及以上时推文上有 **Save All**
- 原图，或在本机转 JPG / WebP
- 推文里有的话下最高码率 MP4
- 按钮可调四角和 0–96px 边距，避免挡住别的脚本
- 文件名模板、下载历史，可导入 Twitter Click'n'Save
- 界面 英 / 简 / 繁 / 日 / 韩（`Alt+S` 设置；灯箱 `S` 保存；`Shift+点击` 复制直链）

<p>
  <img src="docs/images/settings-dark.png" alt="设置面板" width="400" />
</p>

## 常见问题

**怎么下原图，不要缩略图？**  
点图上的按钮。脚本走 orig，不是时间线小图。

**视频怎么存成 MP4？**  
视频上同一颗按钮。有多种码率时选最高的。

**多图怎么一次保存？**  
操作栏的 **Save All**（这条推文至少 2 个已开启类型的媒体）。

**按钮挡住别的扩展。**  
设置 → 一般 → 按钮角落和边距。

**只要视频。**  
设置 → 一般 → 识别的媒体类型：只留视频。

**选了 JPG，下下来还是 PNG。**  
用 1.0.4 或更新。脚本按文件头再编码，光改 CDN 的 `format=jpg` 不够。

**会不会把时间线传到服务器？**  
不会。[PRIVACY.zh-CN.md](PRIVACY.zh-CN.md)。

## 开发

`npm test` 会编译 `dist/x-media-saver.user.js`，再跑 unit 和无头 Chrome e2e。步骤和门禁：[CONTRIBUTING.md](CONTRIBUTING.md)、[AGENTS.md](AGENTS.md)、[PROJECT.md](PROJECT.md)。

## 支持

觉得有用的话，点个 Star，或请作者喝杯咖啡：

- [爱发电 (Afdian)](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

同作者、也给 X 用的：[PostPress](https://github.com/Shirolin/postpress)（推文排成卡片）、[X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit)（切图拼长图）。

## 许可

[MIT](LICENSE)。与 X Corp. 无关。先前实现见 [CREDITS.md](CREDITS.md)。

<div align="center">
  <img src="docs/images/icon.png" width="108" height="108" alt="X Media Saver" />

  <h1>X Media Saver</h1>
  <p>
    <b>一键保存 Twitter / X 的图片、视频、GIF 和组图——原图、最高码率 MP4，多图一次下完。</b>
  </p>

  <p>
    <a href="README.md">English</a>
    | 简体中文
    · <a href="README.zh-TW.md">繁體中文</a>
    · <a href="README.ja.md">日本語</a>
    · <a href="README.ko.md">한국어</a>
  </p>

  <p>
    <a href="https://greasyfork.org/zh-CN/scripts/609511-x-media-saver"><img src="https://img.shields.io/badge/Greasy%20Fork-%E5%AE%89%E8%A3%85-670000?logo=greasyfork&logoColor=white" alt="在 Greasy Fork 安装" /></a>
    <a href="https://greasyfork.org/zh-CN/scripts/609511-x-media-saver"><img src="https://img.shields.io/greasyfork/dt/609511?label=installs" alt="Greasy Fork 安装量" /></a>
    <a href="https://github.com/Shirolin/x-media-saver/releases/latest"><img src="https://img.shields.io/github/v/release/Shirolin/x-media-saver?color=success&label=Release" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License" /></a>
  </p>

  <p>
    <code>油猴脚本</code>
    · <code>Tampermonkey / Violentmonkey</code>
    · <code>x.com · twitter.com</code>
    · <code>五语界面</code>
    · <code>纯本地</code>
  </p>
</div>

---

## 🚀 项目概述

**X Media Saver** 给 [x.com](https://x.com) / [twitter.com](https://twitter.com) 上每张图、每个视频、每个 GIF 一颗保存按钮。同一条推文有两份及以上媒体时，操作栏会出现 **Save All**，跟书签、分享排在一起。

按钮和设置跟 X 的 Light、Dim、Lights Out 走。原图保持原图；JPG / WebP 在本机转码。推文里有多档码率时下最高的 MP4。

---

## 📸 效果预览

<p align="center">
  <img src="docs/images/feed-overlay.png" alt="时间线上图片和视频的下载按钮" width="720" />
</p>

<p align="center">
  <img src="docs/images/settings-dark.png" alt="设置面板" width="420" />
</p>

---

## ✨ 功能

#### 保存
- 每张图、每个视频、每个 GIF 一颗按钮；两份及以上时有 **Save All**
- 原图，或在本机转 JPG / WebP
- 推文里有的话下最高码率 MP4

#### 贴合时间线
- 四角和 0–96px 边距，避免挡住别的脚本
- 图片、视频、GIF 分开开关
- 按钮跟 X Light / Dim / Lights Out

#### 文件和语言
- 文件名模板、下载历史，可导入 Twitter Click'n'Save
- 英 / 简 / 繁 / 日 / 韩
- `Alt+S` 设置 · 灯箱 `S` 保存 · `Shift+点击` 复制直链

---

## 📦 安装

1. 先装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)（Greasemonkey、AdGuard Extra、Safari 的 Userscripts 也可以）。
2. 打开 [Greasy Fork — X Media Saver](https://greasyfork.org/zh-CN/scripts/609511-x-media-saver)，点绿色安装按钮。这份副本从 Greasy Fork 更新。
3. 刷新 X。鼠标移到图或视频上会出现保存按钮（默认右上）。

从本地 [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) 或 GitHub URL 安装的，**不会**跟 Greasy Fork 更新。管理器一直向当初那个 URL 查更新。

---

## 🔒 隐私

脚本只在 `x.com` 和 `twitter.com` 运行。它读的是当前标签页已经拉过的 GraphQL，再从 Twimg CDN 下媒体。无统计、无账号、不把时间线打到远端。

完整说明：[PRIVACY.zh-CN.md](PRIVACY.zh-CN.md)。

---

## ❓ 常见问题

<details>
<summary><b>怎么下原图，不要缩略图？</b></summary>

点图上的按钮。脚本走 orig，不是时间线小图。
</details>

<details>
<summary><b>视频怎么存成 MP4？</b></summary>

视频上同一颗按钮。有多种码率时选最高的。
</details>

<details>
<summary><b>多图怎么一次保存？</b></summary>

操作栏的 **Save All**（这条推文至少 2 个已开启类型的媒体）。
</details>

<details>
<summary><b>按钮挡住别的扩展。</b></summary>

设置 → 外观 → 按钮角落和边距。
</details>

<details>
<summary><b>只要视频。</b></summary>

设置 → 外观 → 要下载的媒体：只留视频。
</details>

<details>
<summary><b>选了 JPG，下下来还是 PNG。</b></summary>

用 1.0.4 或更新。脚本按文件头再编码，光改 CDN 的 `format=jpg` 不够。
</details>

<details>
<summary><b>会不会把时间线传到服务器？</b></summary>

不会。[PRIVACY.zh-CN.md](PRIVACY.zh-CN.md)。
</details>

---

## 🛠️ 开发

`npm test` 会编译 `dist/x-media-saver.user.js`，再跑 unit 和无头 Chrome e2e。步骤和门禁：[CONTRIBUTING.md](CONTRIBUTING.md)、[AGENTS.md](AGENTS.md)、[PROJECT.md](PROJECT.md)。

---

## 🤝 支持

觉得有用的话，点个 Star，或请作者喝杯咖啡：

- [爱发电 (Afdian)](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

### 同作者、也给 X 用的

- **[PostPress](https://github.com/Shirolin/postpress)** — 推文排成出版级卡片，复制到剪贴板
- **[X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit)** — 切图、拼长图
- **[Imaget](https://github.com/Shirolin/Imaget)** — 网页图片嗅探和批量下载

---

## 📄 许可

[MIT](LICENSE)。与 X Corp. 无关。先前实现见 [CREDITS.md](CREDITS.md)。

<sub>X 与 Twitter 是 X Corp. 的商标。本项目为独立开源工具，与 X Corp. 无关联或背书。</sub>

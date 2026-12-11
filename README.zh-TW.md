<div align="center">
  <img src="docs/images/icon.png" width="108" height="108" alt="X Media Saver" />

  <h1>X Media Saver</h1>
  <p>
    <b>一鍵儲存 Twitter / X 的圖片、影片、GIF 和組圖——原圖、最高位元率 MP4，多圖一次下完。</b>
  </p>

  <p>
    <a href="README.md">English</a>
    · <a href="README.zh-CN.md">简体中文</a>
    | 繁體中文
    · <a href="README.ja.md">日本語</a>
    · <a href="README.ko.md">한국어</a>
  </p>

  <p>
    <a href="https://greasyfork.org/zh-TW/scripts/609511-x-media-saver"><img src="https://img.shields.io/badge/Greasy%20Fork-%E5%AE%89%E8%A3%85-670000?logo=greasyfork&logoColor=white" alt="在 Greasy Fork 安裝" /></a>
    <a href="https://greasyfork.org/zh-TW/scripts/609511-x-media-saver"><img src="https://img.shields.io/greasyfork/dt/609511?label=installs" alt="Greasy Fork 安裝量" /></a>
    <a href="https://github.com/Shirolin/x-media-saver/releases/latest"><img src="https://img.shields.io/github/v/release/Shirolin/x-media-saver?color=success&label=Release" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License" /></a>
  </p>

  <p>
    <code>油猴腳本</code>
    · <code>Tampermonkey / Violentmonkey</code>
    · <code>x.com · twitter.com</code>
    · <code>五語介面</code>
    · <code>純本機</code>
  </p>
</div>

---

## 🚀 專案概述

**X Media Saver** 給 [x.com](https://x.com) / [twitter.com](https://twitter.com) 上每張圖、每個影片、每個 GIF 一顆儲存按鈕。同一則推文有兩份及以上媒體時，操作列會出現 **Save All**，跟書籤、分享排在一起。

按鈕和設定跟 X 的 Light、Dim、Lights Out 走。原圖保持原圖；JPG / WebP 在本機轉碼。推文裡有多檔位元率時下載最高的 MP4。

---

## 📸 效果預覽

<p align="center">
  <img src="docs/images/feed-overlay.png" alt="時間軸上圖片和影片的下載按鈕" width="720" />
</p>

<p align="center">
  <img src="docs/images/settings-dark.png" alt="設定面板" width="420" />
</p>

---

## ✨ 功能

#### 儲存
- 每張圖、每個影片、每個 GIF 一顆按鈕；兩份及以上時有 **Save All**
- 原圖，或在本機轉 JPG / WebP
- 推文裡有的話下載最高位元率 MP4

#### 貼合時間軸
- 四角和 0–96px 邊距，避免擋住別的腳本
- 圖片、影片、GIF 分開開關
- 按鈕跟 X Light / Dim / Lights Out

#### 檔案和語言
- 檔名範本、下載歷史，可匯入 Twitter Click'n'Save
- 英 / 簡 / 繁 / 日 / 韓
- `Alt+S` 設定 · 燈箱 `S` 儲存 · `Shift+點選` 複製直連

---

## 📦 安裝

1. 先裝 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)（Greasemonkey、AdGuard Extra、Safari 的 Userscripts 也可以）。
2. 打開 [Greasy Fork — X Media Saver](https://greasyfork.org/zh-TW/scripts/609511-x-media-saver)，點綠色安裝按鈕。這份副本從 Greasy Fork 更新。
3. 重新整理 X。滑鼠移到圖或影片上會出現儲存按鈕（預設右上）。

從本機 [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) 或 GitHub URL 安裝的，**不會**跟 Greasy Fork 更新。管理器一直向當初那個 URL 查更新。

---

## 🔒 隱私

腳本只在 `x.com` 和 `twitter.com` 執行。它讀的是目前分頁已經拉過的 GraphQL，再從 Twimg CDN 下載媒體。無統計、無帳號、不把時間軸打到遠端。

完整說明：[PRIVACY.md](PRIVACY.md)。

---

## ❓ 常見問題

<details>
<summary><b>怎麼下載原圖，不要縮圖？</b></summary>

點圖上的按鈕。腳本走 orig，不是時間軸小圖。
</details>

<details>
<summary><b>影片怎麼存成 MP4？</b></summary>

影片上同一顆按鈕。有多種位元率時選最高的。
</details>

<details>
<summary><b>多圖怎麼一次儲存？</b></summary>

操作列的 **Save All**（這則推文至少 2 個已開啟類型的媒體）。
</details>

<details>
<summary><b>按鈕擋住別的擴充功能。</b></summary>

設定 → 外觀 → 按鈕角落和邊距。
</details>

<details>
<summary><b>只要影片。</b></summary>

設定 → 外觀 → 要下載的媒體：只留影片。
</details>

<details>
<summary><b>選了 JPG，下載下來還是 PNG。</b></summary>

用 1.0.4 或更新。腳本依檔案頭再編碼，只改 CDN 的 `format=jpg` 不夠。
</details>

<details>
<summary><b>會不會把時間軸傳到伺服器？</b></summary>

不會。[PRIVACY.md](PRIVACY.md)。
</details>

---

## 🛠️ 開發

`npm test` 會編譯 `dist/x-media-saver.user.js`，再跑 unit 和無頭 Chrome e2e。步驟與門禁：[CONTRIBUTING.md](CONTRIBUTING.md)、[AGENTS.md](AGENTS.md)、[PROJECT.md](PROJECT.md)。

---

## 🤝 支持

覺得有用的話，點個 Star，或請作者喝杯咖啡：

- [愛發電 (Afdian)](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

### 同作者、也給 X 用的

- **[PostPress](https://github.com/Shirolin/postpress)** — 推文排成出版級卡片，複製到剪貼簿
- **[X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit)** — 切圖、拼長圖
- **[Imaget](https://github.com/Shirolin/Imaget)** — 網頁圖片嗅探和批次下載

---

## 📄 授權

[MIT](LICENSE)。與 X Corp. 無關。先前實作見 [CREDITS.md](CREDITS.md)。

<sub>X 與 Twitter 是 X Corp. 的商標。本專案為獨立開源工具，與 X Corp. 無關聯或背書。</sub>

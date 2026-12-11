<p>
  <img src="docs/images/icon.png" alt="X Media Saver" width="96" height="96" />
</p>

# X Media Saver

在 [x.com](https://x.com) / [twitter.com](https://twitter.com) **一鍵儲存圖片、影片、GIF 和組圖**。按鈕和設定跟 X 的 Light、Dim、Lights Out 走。

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/zh-TW/scripts/609511-x-media-saver)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<p>
  <img src="docs/images/feed-overlay.png" alt="時間軸上圖片和影片的下載按鈕" width="720" />
</p>

## 安裝

1. 先裝 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)（Greasemonkey、AdGuard Extra、Safari 的 Userscripts 也可以）。
2. 打開 [Greasy Fork — X Media Saver](https://greasyfork.org/zh-TW/scripts/609511-x-media-saver)，點綠色安裝按鈕。這份副本從 Greasy Fork 更新。
3. 重新整理 X。滑鼠移到圖或影片上會出現儲存按鈕（預設右上）。

從本機 [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) 或 GitHub URL 安裝的，**不會**跟 Greasy Fork 更新。管理器一直向當初那個 URL 查更新。

## 功能

- 每張圖、每個影片、每個 GIF 一顆按鈕；兩張及以上時推文上有 **Save All**
- 原圖，或在本機轉 JPG / WebP
- 推文裡有的話下載最高位元率 MP4
- 按鈕可調四角和 0–96px 邊距，避免擋住別的腳本
- 檔名範本、下載歷史，可匯入 Twitter Click'n'Save
- 介面 英 / 簡 / 繁 / 日 / 韓（`Alt+S` 設定；燈箱 `S` 儲存；`Shift+點選` 複製直連）

<p>
  <img src="docs/images/settings-dark.png" alt="設定面板" width="400" />
</p>

## 常見問題

**怎麼下載原圖，不要縮圖？**  
點圖上的按鈕。腳本走 orig，不是時間軸小圖。

**影片怎麼存成 MP4？**  
影片上同一顆按鈕。有多種位元率時選最高的。

**多圖怎麼一次儲存？**  
操作列的 **Save All**（這則推文至少 2 個已開啟類型的媒體）。

**按鈕擋住別的擴充功能。**  
設定 → 一般 → 按鈕角落和邊距。

**只要影片。**  
設定 → 一般 → 辨識的媒體類型：只留影片。

**選了 JPG，下載下來還是 PNG。**  
用 1.0.4 或更新。腳本依檔案頭再編碼，只改 CDN 的 `format=jpg` 不夠。

**會不會把時間軸傳到伺服器？**  
不會。[PRIVACY.md](PRIVACY.md)。

## 開發

`npm test` 會編譯 `dist/x-media-saver.user.js`，再跑 unit 和無頭 Chrome e2e。步驟與門禁：[CONTRIBUTING.md](CONTRIBUTING.md)、[AGENTS.md](AGENTS.md)、[PROJECT.md](PROJECT.md)。

## 支持

覺得有用的話，點個 Star，或請作者喝杯咖啡：

- [愛發電 (Afdian)](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

同作者、也給 X 用的：[PostPress](https://github.com/Shirolin/postpress)（推文排成卡片）、[X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit)（切圖拼長圖）。

## 授權

[MIT](LICENSE)。與 X Corp. 無關。先前實作見 [CREDITS.md](CREDITS.md)。

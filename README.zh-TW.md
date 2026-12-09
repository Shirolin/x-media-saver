# X Media Saver — 推特 / Twitter / X 圖片影片下載

**推特圖片影片下載**油猴腳本，在 [x.com](https://x.com) / [twitter.com](https://twitter.com) 時間軸、推文詳情、燈箱裡一鍵儲存原圖、最高位元率 MP4、GIF 和組圖。按鈕和設定面板跟 X 的 Light / Dim / Lights Out 走。

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [在 Greasy Fork 安裝](https://greasyfork.org/zh-TW/scripts/609511-x-media-saver)（Tampermonkey / Violentmonkey）

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/zh-TW/scripts/609511-x-media-saver)
[![userscript](https://img.shields.io/badge/userscript-.user.js-yellow)](https://update.greasyfork.org/scripts/609511/X%20Media%20Saver.user.js)

<p>
  <img src="docs/images/feed-overlay.png" alt="Twitter / X（推特）時間軸上的圖片影片下載按鈕" width="720" />
</p>

## 下載 Twitter / X（推特）圖片、影片、GIF

1. 先裝腳本管理器：[Tampermonkey](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/)、Greasemonkey、AdGuard Extra，或 Userscripts（Safari）。
2. **正式安裝：** [Greasy Fork — 推特圖片影片下載](https://greasyfork.org/zh-TW/scripts/609511-x-media-saver) 的綠色按鈕。這份副本只從 Greasy Fork 更新。
3. **GitHub：** [Releases](https://github.com/Shirolin/x-media-saver/releases/latest) 或 `release` 分支上的 raw 檔。管理器之後一直向**當初那個 URL** 查更新。
4. 重新整理 X。滑鼠移到圖或影片上，設定的角落（預設右上）會出現圓形儲存按鈕。

從本機 [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) 安裝不會自動更新。發佈流程：[docs/RELEASING.md](docs/RELEASING.md)。

## 功能

- 每張推特圖片 / 影片 / GIF 一顆儲存按鈕；多圖推文操作列有 **Save All**
- **辨識的媒體類型**：圖片、影片、GIF 分開開關，關掉的類型不掛按鈕
- **按鈕位置**：四角 + 0–96px 邊距，避免和其他腳本/外掛疊在一起
- **原圖 / JPG / WebP**：JPG、WebP 在本機 canvas 轉碼，不只改 CDN 的 `format=`
- 推文 payload 裡有的話，下載 `video.twimg.com` 最高位元率 MP4
- 檔名範本（`src/constants.ts` 的 `TEMPLATE_TOKENS`）和四套預設
- 下載歷史（依媒體或依推文）；可匯入 Twitter Click'n'Save 的 JSON
- 解析順序：頁面 GraphQL 快取 → `TweetResultByRestId` → 公開 syndication
- 設定面板在 Shadow DOM；介面語言 英 / 簡 / 繁 / 日 / 韓，跟瀏覽器
- `Alt+S` 開關設定；燈箱裡 `S` 儲存目前圖；`Shift+點選` 複製直連

<p>
  <img src="docs/images/settings-dark.png" alt="推特下載腳本設定面板（Lights Out）" width="360" />
  <img src="docs/images/settings-dim.png" alt="推特檔名範本設定（Dim）" width="360" />
  <img src="docs/images/settings-light.png" alt="推特下載歷史（Light）" width="360" />
  <img src="docs/images/settings-download.png" alt="Twitter / X 下載選項（Lights Out）" width="360" />
</p>

## 常見問題

**怎麼下載推特原圖？**  
滑鼠移到圖上點 overlay。腳本走 orig CDN，不是時間軸縮圖。

**怎麼下載 Twitter / X 影片成 MP4？**  
影片上同一顆按鈕。推文 payload 裡有多種位元率時，選 `video.twimg.com` 最高位元率 MP4。

**多圖推文怎麼一次儲存？**  
操作列的 **Save All**（目前推文至少 2 個已開啟類型的媒體）。

**會不會把時間軸傳到伺服器？**  
不會。[PRIVACY.md](PRIVACY.md)。

## 授權

[MIT](LICENSE)。與 X Corp. 無關。

# X Media Saver

在 [x.com](https://x.com) / [twitter.com](https://twitter.com)（Twitter / X / 推特）**一鍵下載儲存圖片、影片、GIF 和組圖** 的油猴腳本。時間軸、推文詳情、燈箱裡每張媒體一顆按鈕，多圖推文可以 **Save All** 批次儲存。按鈕和設定跟 X 的 Light / Dim / Lights Out 走。

請用本頁的綠色安裝按鈕安裝。需要先有腳本管理器：[Tampermonkey](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/)、Greasemonkey、AdGuard Extra，或 Userscripts（Safari）。

![時間軸按鈕](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/feed-overlay.png)

## 功能

- 儲存 Twitter 原圖（orig），不只縮圖；也可下載推特影片和 GIF
- 多圖 / 多影片推文一鍵批次儲存
- 圖片、影片、GIF 分開開關
- 按鈕可調四角和 0–96px 邊距，避免擋住別的腳本
- 原圖 / JPG / WebP — JPG、WebP 在**本機**轉碼
- 推文裡有的話下載最高位元率 MP4
- 檔名範本和下載歷史（可匯入 Twitter Click'n'Save）
- `Alt+S` 開啟設定；燈箱裡 `S` 儲存；`Shift+點選` 複製直連

![設定](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/settings-dark.png)

## 權限

只在 `x.com` 和 `twitter.com` 執行。觀察的是 X 分頁**已經發出**的 GraphQL，再用 `GM_xmlhttpRequest` 從 Twimg CDN 下載媒體。

`@connect *` 和 `pbs.twimg.com`、`video.twimg.com`、`cdn.syndication.twimg.com` 寫在一起。Tampermonkey 需要這個萬用字元，影片主機名稱變動時才能出現「一律允許所有網域」。程式碼只請求從你點選的推文裡解析出的 URL。

沒有統計、沒有帳號、不會把時間軸傳到遠端。政策：[PRIVACY.md](https://github.com/Shirolin/x-media-saver/blob/release/PRIVACY.md)。

## 原始碼

TypeScript 原始碼、更新日誌和 issue：[github.com/Shirolin/x-media-saver](https://github.com/Shirolin/x-media-saver)。請在 GitHub 回報 bug。

覺得有用：[愛發電](https://ifdian.net/a/shirolin) · [Ko-fi](https://ko-fi.com/shirolin)

與 X Corp. 無關。X、Twitter 是 X Corp. 的商標。

# X Media Saver — Twitter / X 画像・動画ダウンローダー

**Twitter / X の画像・動画ダウンローダー**（ユーザースクリプト）。[x.com](https://x.com) / [twitter.com](https://twitter.com) のタイムライン、投稿、ライトボックスから原寸画像、最高ビットレート MP4、GIF、複数枚をワンクリック保存。ボタンと設定は X の Light / Dim / Lights Out に合わせます。

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Greasy Fork でインストール](https://greasyfork.org/ja/scripts/609511-x-media-saver)（Tampermonkey / Violentmonkey）

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/ja/scripts/609511-x-media-saver)
[![userscript](https://img.shields.io/badge/userscript-.user.js-yellow)](https://update.greasyfork.org/scripts/609511/X%20Media%20Saver.user.js)

<p>
  <img src="docs/images/feed-overlay.png" alt="Twitter / X タイムラインの画像・動画ダウンロードボタン" width="720" />
</p>

## Twitter / X の画像・動画・GIF を保存

1. 先にスクリプトマネージャを入れてください：[Tampermonkey](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/)、Greasemonkey、AdGuard Extra、Userscripts（Safari）。
2. **正式インストール：** [Greasy Fork — X Media Saver](https://greasyfork.org/ja/scripts/609511-x-media-saver) の緑のボタン。このコピーは Greasy Fork から更新されます。
3. **GitHub：** [Releases](https://github.com/Shirolin/x-media-saver/releases/latest) または `release` ブランチの raw。マネージャは**インストールした URL** を見続けます。
4. X を再読み込み。画像や動画にマウスを置くと、設定した隅（既定は右上）に保存ボタンが出ます。

ローカルの [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) は自動更新しません。公開手順：[docs/RELEASING.md](docs/RELEASING.md)。

## 機能

- 各 Twitter / X 画像・動画・GIF に保存ボタン。複数枚には操作バーの **Save All**
- **メディア種類**：画像・動画・GIF を個別にオフにするとボタンも消える
- **ボタン位置**：四隅 + 0–96px 余白。他スクリプトと重ねない
- **原寸 / JPG / WebP**：JPG と WebP は端末の canvas で再エンコード（CDN の `format=` だけではない）
- 投稿にあれば `video.twimg.com` の最高ビットレート MP4
- ファイル名テンプレート（`src/constants.ts` の `TEMPLATE_TOKENS`）と 4 つのプリセット
- ダウンロード履歴（メディア単位または投稿単位）。Twitter Click'n'Save の JSON を取り込み可
- 解析順：ページの GraphQL キャッシュ → `TweetResultByRestId` → 公開 syndication
- 設定は Shadow DOM。UI は英 / 簡 / 繁 / 日 / 韓、ブラウザ言語に追従
- `Alt+S` で設定。ライトボックスでは `S` で保存。`Shift+クリック` で直リンクをコピー

<p>
  <img src="docs/images/settings-dark.png" alt="Twitter ダウンローダー設定（Lights Out）" width="360" />
  <img src="docs/images/settings-dim.png" alt="Twitter ファイル名テンプレート（Dim）" width="360" />
  <img src="docs/images/settings-light.png" alt="Twitter ダウンロード履歴（Light）" width="360" />
  <img src="docs/images/settings-download.png" alt="Twitter / X ダウンロード設定（Lights Out）" width="360" />
</p>

## よくある質問

**Twitter / X の原寸画像を保存するには？**  
画像にマウスを置いて overlay をクリック。タイムラインのサムネイルではなく orig CDN を使います。

**Twitter 動画を MP4 で保存するには？**  
動画の同じボタン。投稿に複数ビットレートがあれば `video.twimg.com` の最高を選びます。

**複数枚を一度に保存できる？**  
操作バーの **Save All**（その投稿で有効なメディアが 2 件以上のとき）。

**タイムラインをサーバーに送る？**  
送りません。[PRIVACY.md](PRIVACY.md)。

## ライセンス

[MIT](LICENSE)。X Corp. とは無関係です。

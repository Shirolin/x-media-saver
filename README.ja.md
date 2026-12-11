<p>
  <img src="docs/images/icon.png" alt="X Media Saver" width="96" height="96" />
</p>

# X Media Saver

[x.com](https://x.com) / [twitter.com](https://twitter.com) の **画像・動画・GIF・複数枚をワンクリック保存**。ボタンと設定は X の Light / Dim / Lights Out に合わせます。

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/ja/scripts/609511-x-media-saver)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<p>
  <img src="docs/images/feed-overlay.png" alt="タイムライン上の画像・動画ダウンロードボタン" width="720" />
</p>

## インストール

1. [Tampermonkey](https://www.tampermonkey.net/) または [Violentmonkey](https://violentmonkey.github.io/) を入れる（Greasemonkey、AdGuard Extra、Safari の Userscripts も可）。
2. [Greasy Fork — X Media Saver](https://greasyfork.org/ja/scripts/609511-x-media-saver) を開き、緑のインストールボタンを押す。このコピーは Greasy Fork から更新されます。
3. X を再読み込み。画像や動画にマウスを置くと保存ボタンが出ます（既定は右上）。

[`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) をローカルや GitHub URL から入れた場合、Greasy Fork の更新は**追従しません**。マネージャはインストールした URL を見続けます。

## 機能

- 各画像・動画・GIF にボタン。2 件以上なら投稿に **Save All**
- 原寸、または端末上で JPG / WebP に変換
- 投稿にあれば最高ビットレートの MP4
- 四隅と 0–96px の余白で、他スクリプトと重ねない
- ファイル名テンプレート、ダウンロード履歴、Twitter Click'n'Save の JSON 取り込み
- UI は英 / 簡 / 繁 / 日 / 韓（`Alt+S` で設定、ライトボックスは `S`、`Shift+クリック` で直リンクをコピー）

<p>
  <img src="docs/images/settings-dark.png" alt="設定パネル" width="400" />
</p>

## よくある質問

**サムネイルではなく原寸を保存するには？**  
画像のボタンをクリック。orig の CDN を使います。

**動画を MP4 で保存するには？**  
動画の同じボタン。複数ビットレートがあれば最も高いものを選びます。

**複数枚を一度に保存できる？**  
操作バーの **Save All**（その投稿で有効なメディアが 2 件以上のとき）。

**ボタンが他の拡張機能と重なる。**  
設定 → 一般 → ボタンの位置と余白。

**動画だけ欲しい。**  
設定 → 一般 → 対象メディア：動画だけ残す。

**JPG にしたのに PNG のまま。**  
1.0.4 以降を使ってください。ファイル先頭から再エンコードします。CDN の `format=jpg` だけでは足りません。

**タイムラインをサーバーに送る？**  
送りません。[PRIVACY.md](PRIVACY.md)。

## 開発

`npm test` は `dist/x-media-saver.user.js` をビルドし、unit とヘッドレス Chrome e2e を回します。手順：[CONTRIBUTING.md](CONTRIBUTING.md)、[AGENTS.md](AGENTS.md)、[PROJECT.md](PROJECT.md)。

## サポート

役に立ったら Star を付けるか、コーヒーをおごってください：

- [Afdian（愛発電）](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

同じ作者の X 向けツール：[PostPress](https://github.com/Shirolin/postpress)（投稿を紙カードに）、[X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit)（画像の分割と結合）。

## ライセンス

[MIT](LICENSE)。X Corp. とは無関係です。先行実装は [CREDITS.md](CREDITS.md)。

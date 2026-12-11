<div align="center">
  <img src="docs/images/icon.png" width="108" height="108" alt="X Media Saver" />

  <h1>X Media Saver</h1>
  <p>
    <b>Twitter / X の画像・動画・GIF・ギャラリーをワンクリック保存。原寸、最高ビットレート MP4、一括 Save All。</b>
  </p>

  <p>
    <a href="README.md">English</a>
    · <a href="README.zh-CN.md">简体中文</a>
    · <a href="README.zh-TW.md">繁體中文</a>
    | 日本語
    · <a href="README.ko.md">한국어</a>
  </p>

  <p>
    <a href="https://greasyfork.org/ja/scripts/609511-x-media-saver"><img src="https://img.shields.io/badge/Greasy%20Fork-install-670000?logo=greasyfork&logoColor=white" alt="Greasy Fork でインストール" /></a>
    <a href="https://greasyfork.org/ja/scripts/609511-x-media-saver"><img src="https://img.shields.io/greasyfork/dt/609511?label=installs" alt="Greasy Fork installs" /></a>
    <a href="https://github.com/Shirolin/x-media-saver/releases/latest"><img src="https://img.shields.io/github/v/release/Shirolin/x-media-saver?color=success&label=Release" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License" /></a>
  </p>

  <p>
    <code>Userscript</code>
    · <code>Tampermonkey / Violentmonkey</code>
    · <code>x.com · twitter.com</code>
    · <code>5 言語</code>
    · <code>完全ローカル</code>
  </p>
</div>

---

## 🚀 概要

**X Media Saver** は [x.com](https://x.com) / [twitter.com](https://twitter.com) の各画像・動画・GIF に保存ボタンを付けます。同じ投稿に 2 件以上あるときは操作バーに **Save All** が出て、ブックマークや共有の隣に並びます。

ボタンと設定は X の Light / Dim / Lights Out に合わせます。原寸はそのまま。JPG / WebP は端末上で変換。複数ビットレートがあれば最も高い MP4 を選びます。

---

## 📸 プレビュー

<p align="center">
  <img src="docs/images/feed-overlay.png" alt="タイムライン上の画像・動画ダウンロードボタン" width="720" />
</p>

<p align="center">
  <img src="docs/images/settings-dark.png" alt="設定パネル" width="420" />
</p>

---

## ✨ 機能

#### 保存
- 各画像・動画・GIF にボタン。2 件以上なら **Save All**
- 原寸、または端末上で JPG / WebP に変換
- 投稿にあれば最高ビットレートの MP4

#### タイムラインに合わせる
- 四隅と 0–96px の余白で、他スクリプトと重ねない
- 画像・動画・GIF を個別にオン／オフ
- Light / Dim / Lights Out に追従

#### ファイルと言語
- ファイル名テンプレート、ダウンロード履歴、Twitter Click'n'Save の JSON 取り込み
- 英 / 簡 / 繁 / 日 / 韓
- `Alt+S` で設定 · ライトボックスは `S` · `Shift+クリック` で直リンクをコピー

---

## 📦 インストール

1. [Tampermonkey](https://www.tampermonkey.net/) または [Violentmonkey](https://violentmonkey.github.io/) を入れる（Greasemonkey、AdGuard Extra、Safari の Userscripts も可）。
2. [Greasy Fork — X Media Saver](https://greasyfork.org/ja/scripts/609511-x-media-saver) を開き、緑のインストールボタンを押す。このコピーは Greasy Fork から更新されます。
3. X を再読み込み。画像や動画にマウスを置くと保存ボタンが出ます（既定は右上）。

[`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) をローカルや GitHub URL から入れた場合、Greasy Fork の更新は**追従しません**。マネージャはインストールした URL を見続けます。

---

## 🔒 プライバシー

スクリプトは `x.com` と `twitter.com` だけで動きます。タブが既に取得した GraphQL を読み、Twimg CDN からメディアを落とします。計測なし、アカウントなし、タイムラインを外部へ送りません。

方針: [PRIVACY.md](PRIVACY.md)。

---

## ❓ よくある質問

<details>
<summary><b>サムネイルではなく原寸を保存するには？</b></summary>

画像のボタンをクリック。orig の CDN を使います。
</details>

<details>
<summary><b>動画を MP4 で保存するには？</b></summary>

動画の同じボタン。複数ビットレートがあれば最も高いものを選びます。
</details>

<details>
<summary><b>複数枚を一度に保存できる？</b></summary>

操作バーの **Save All**（その投稿で有効なメディアが 2 件以上のとき）。
</details>

<details>
<summary><b>ボタンが他の拡張機能と重なる。</b></summary>

設定 → 外観 → ボタンの位置と余白。
</details>

<details>
<summary><b>動画だけ欲しい。</b></summary>

設定 → 外観 → 保存するメディア：動画だけ残す。
</details>

<details>
<summary><b>JPG にしたのに PNG のまま。</b></summary>

1.0.4 以降を使ってください。ファイル先頭から再エンコードします。CDN の `format=jpg` だけでは足りません。
</details>

<details>
<summary><b>タイムラインをサーバーに送る？</b></summary>

送りません。[PRIVACY.md](PRIVACY.md)。
</details>

---

## 🛠️ 開発

`npm test` は `dist/x-media-saver.user.js` をビルドし、unit とヘッドレス Chrome e2e を回します。手順：[CONTRIBUTING.md](CONTRIBUTING.md)、[AGENTS.md](AGENTS.md)、[PROJECT.md](PROJECT.md)。

---

## 🤝 サポート

役に立ったら Star を付けるか、コーヒーをおごってください：

- [Afdian（愛発電）](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

### 同じ作者の X 向けツール

- **[PostPress](https://github.com/Shirolin/postpress)** — 投稿を出版級カードにしてクリップボードへ
- **[X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit)** — 画像の分割と結合
- **[Imaget](https://github.com/Shirolin/Imaget)** — ページ上の画像を嗅ぎ分けて一括保存

---

## 📄 ライセンス

[MIT](LICENSE)。X Corp. とは無関係です。先行実装は [CREDITS.md](CREDITS.md)。

<sub>X および Twitter は X Corp. の商標です。本プロジェクトは独立したオープンソースツールです。</sub>

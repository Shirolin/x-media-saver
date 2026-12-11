# X Media Saver

[x.com](https://x.com) / [twitter.com](https://twitter.com) で **Twitter / X の画像・動画・GIF・複数枚投稿をワンクリック保存**するユーザースクリプトです。タイムライン・投稿詳細・ライトボックスの各メディアに保存ボタン、複数枚には **Save All**。ボタンと設定は X の Light / Dim / Lights Out に合わせます。

この Greasy Fork ページの緑のボタンからインストールしてください。先にスクリプトマネージャが必要です：[Tampermonkey](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/)、Greasemonkey、AdGuard Extra、Userscripts（Safari）。

![タイムラインのボタン](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/feed-overlay.png)

## できること

- Twitter の原寸画像（orig）、動画、GIF をタイムライン / 投稿 / ライトボックスから保存
- 複数枚・複数動画の投稿を **Save All** で一括保存
- 画像・動画・GIF を個別にオン/オフ
- 四隅と 0–96px の余白で、他スクリプトと重ならない位置へ
- 原寸 / JPG / WebP — JPG と WebP は**端末上**で再エンコード
- 投稿に含まれていれば最高ビットレートの MP4
- ファイル名テンプレートとダウンロード履歴（Twitter Click'n'Save の JSON を取り込み可）
- 設定は `Alt+S`。ライトボックスでは `S` で保存。`Shift+クリック` で直リンクをコピー

![設定](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/settings-dark.png)

## 権限

`x.com` と `twitter.com` でのみ動作します。X タブが**既に送った** GraphQL を観察し、Twimg CDN から `GM_xmlhttpRequest` でメディアを取得します。

`@connect *` は `pbs.twimg.com`、`video.twimg.com`、`cdn.syndication.twimg.com` と**一緒に**書いてあります。Tampermonkey は動画ホストが変わったときに「すべてのドメインを常に許可」を出すためにワイルドカードが必要です。コードはクリックした投稿から解析した URL だけを要求します。

計測なし、アカウントなし、タイムラインを遠隔へ送りません。方針：[PRIVACY.md](https://github.com/Shirolin/x-media-saver/blob/release/PRIVACY.md)。

## ソース

TypeScript ソース、変更履歴、issue：[github.com/Shirolin/x-media-saver](https://github.com/Shirolin/x-media-saver)。不具合は GitHub へ。

役に立ったら：[Afdian](https://ifdian.net/a/shirolin) · [Ko-fi](https://ko-fi.com/shirolin)

X Corp. とは無関係です。X と Twitter は X Corp. の商標です。

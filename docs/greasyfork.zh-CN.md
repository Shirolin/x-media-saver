# X Media Saver

在 [x.com](https://x.com) / [twitter.com](https://twitter.com)（Twitter / X / 推特）**一键下载保存图片、视频、GIF 和组图** 的油猴脚本。时间线、推文详情、灯箱里每张媒体一颗按钮，多图推文可以 **Save All** 批量保存。按钮和设置跟 X 的 Light / Dim / Lights Out 走。

请用本页的绿色安装按钮安装。需要先有脚本管理器：[Tampermonkey](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/)、Greasemonkey、AdGuard Extra，或 Userscripts（Safari）。

![时间线按钮](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/feed-overlay.png)

## 功能

- 保存 Twitter 原图（orig），不只缩略图；也可下推特视频和 GIF
- 多图 / 多视频推文一键批量保存
- 图片、视频、GIF 分开开关
- 按钮可调四角和 0–96px 边距，避免挡住别的脚本
- 原图 / JPG / WebP — JPG、WebP 在**本机**转码
- 推文里有的话下最高码率 MP4
- 文件名模板和下载历史（可导入 Twitter Click'n'Save）
- `Alt+S` 打开设置；灯箱里 `S` 保存；`Shift+点击` 复制直链

![设置](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/settings-dark.png)

## 权限

只在 `x.com` 和 `twitter.com` 运行。观察的是 X 标签页**已经发出**的 GraphQL，再用 `GM_xmlhttpRequest` 从 Twimg CDN 下载媒体。

`@connect *` 和 `pbs.twimg.com`、`video.twimg.com`、`cdn.syndication.twimg.com` 写在一起。Tampermonkey 需要这个通配符，视频主机名变动时才能出现「始终允许所有域名」。代码只请求从你点击的推文里解析出的 URL。

没有统计、没有账号、不会把时间线传到远程。政策：[PRIVACY.zh-CN.md](https://github.com/Shirolin/x-media-saver/blob/release/PRIVACY.zh-CN.md)。

## 源码

TypeScript 源码、更新日志和 issue：[github.com/Shirolin/x-media-saver](https://github.com/Shirolin/x-media-saver)。请在 GitHub 报 bug。

觉得有用：[爱发电](https://ifdian.net/a/shirolin) · [Ko-fi](https://ko-fi.com/shirolin)

与 X Corp. 无关。X、Twitter 是 X Corp. 的商标。

# 隐私政策 — X Media Saver

最近更新：2026-12-07

X Media Saver 是装在脚本管理器里的 **userscript**（Tampermonkey、Violentmonkey、Greasemonkey、AdGuard Extra、Userscripts）。只在 `x.com` 和 `twitter.com` 运行。

本项目没有云端、没有统计 SDK、没有账号体系。

## 脚本会读什么

在上述两个站点上，脚本会：

- **观察** X 网页自己已经发出的 GraphQL / 媒体响应，用来解析你点击的那条推文的原图、视频地址。
- 从该响应和 DOM 读取推文 ID、用户名、媒体 URL、时间，用于文件名和按钮位置。
- 在 GraphQL 没有给出媒体时，可选请求公开的 syndication 接口（`cdn.syndication.twimg.com/tweet-result`）。可在设置里关闭 `enableSyndicationFallback`。

不会把时间线后台同步到远程服务器，也不会上传推文内容。

## 存在你机器上的数据

设置和下载历史优先写在脚本管理器的存储里；没有则用 IndexedDB（`x_media_saver_db`）或 X 源上的 `localStorage`。

历史是媒体 ID / 推文 ID 的去重集合。导出、导入是你选的 JSON 文件。若本源已有 [Twitter Click'n'Save](https://github.com/AlttiRi/twitter-click-and-save) 的 localStorage 键，会做一次可选迁移。

卸载脚本或清空该脚本的管理器存储即删除。

## 网络

下载走管理器的 `GM_xmlhttpRequest`（或回落 `fetch`），目标是 X / Twimg 自己用的 CDN。元数据里的 `@connect *` 是因为视频主机名会变；代码只请求从推文媒体解析出来的 URL，不会对你没点过的站点乱发请求。

没有崩溃上报、使用统计或许可证校验离开浏览器。

## 权限（userscript grants）

脚本头申请存储、菜单命令、剪贴板（可选复制直链）、`GM_xmlhttpRequest` / `GM_download`、`GM_addElement`、`unsafeWindow`。`unsafeWindow` 只用来在页面 realm 挂钩，避免弄坏 X 自己的 `fetch`。细节见 [AGENTS.md](AGENTS.md)。

## 变更

实质变更会记入 [CHANGELOG.md](CHANGELOG.md) 和本文顶部日期。

English: [PRIVACY.md](PRIVACY.md)

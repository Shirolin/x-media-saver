# Domain Glossary

本仓库里这些词的固定说法。写 issue、注释、文档时沿用。

## Overlay button

挂在单条媒体（图 / 视频 / GIF）上的圆形下载按钮。状态有 idle、queued、downloading、saved-now、saved-before、warning、error。角落与边距由用户设置驱动，不是写死在 CSS 选择器里。

## Save All

推文操作栏里的「保存全部」。只下载当前开启的媒体类型；关掉图片后，四图推文上的 Save All 会一起消失。

## Media kind

脚本识别的三种媒体：`photo`、`video`、`animated_gif`。设置里的「识别的媒体类型」分别对应它们。`banner` 跟图片走；时间线宫格上的 `multi` 在任一类型开启时显示。

## Page-world hook

注入到页面 MAIN realm 的 `fetch` / `XHR` 包装，用来被动捕获 X 自己已经发出的 GraphQL。不是从 sandbox 去改 `window.fetch`。

## Tweet cache

拦截到的推文记录的内存 LRU。下载时优先读缓存，避免再打接口。

## Syndication fallback

GraphQL 没命中时，用公开的 `cdn.syndication.twimg.com/tweet-result` 解析媒体。受 `enableSyndicationFallback` 控制。

## Image transcode

「图片保存格式」选 JPG / WebP 时，在本地用 canvas 把已下载字节再编码。只改 CDN `format=` 查询参数不算转码。

## History

已下载去重集合。默认按单个媒体；可改为按推文 ID。可导入原版 Twitter Click'n'Save 导出的 JSON。

## Compat layer

对 Tampermonkey / Violentmonkey / Greasemonkey / AdGuard / Userscripts 的 `GM_*` / `GM.*` 差异做一层。存储回落顺序：GM storage → IndexedDB → `localStorage`。

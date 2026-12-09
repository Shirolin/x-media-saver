# 上线发布

油猴脚本的「发布」是两件事：**Greasy Fork 给用户安装和自动更新**，**GitHub 放源码和 Release 产物**。管理器认的是 `@name` + `@namespace` + `@version`，不是 git tag。

规则出处：[Greasy Fork 代码规则](https://greasyfork.org/en/help/code-rules)、[元数据](https://greasyfork.org/en/help/meta-keys)、[外链脚本](https://greasyfork.org/en/help/external-scripts)、[Tampermonkey @connect](https://www.tampermonkey.net/documentation.php?locale=en&q=connect)。

## 安装身份（发布后不要改）

| 键 | 值 | 为什么 |
|---|---|---|
| `@name` | `X Media Saver` | 和管理器、Greasy Fork 列表标题 |
| `@namespace` | `package.json` 的 `homepage` | 和 `@name` 一起决定「是不是已安装的同一个脚本」。改了用户会装出第二份 |
| `@version` | `package.json` 的 `version` | 管理器只在版本变高时更新。回滚也要升号 |
| `@license` | `MIT` | SPDX，Greasy Fork 列表会显示 |

`scripts/build.mjs` 从 `package.json` 写这些键。`npm test` 里的 `scripts/lint-meta.mjs` 会核对产物头。

## 刻意不做的事

- **不写 `@updateURL` / `@downloadURL` / `@installURL`。** Greasy Fork 会剥掉它们，让 GF 安装的副本只从 GF 更新。GitHub 安装则用用户当时的安装 URL。写死 `releases/latest` 会在第一次 Release 前 404。
- **不 minify。** Greasy Fork 要求打包后仍保留空白和变量名，上限 2 MB。本仓库 bun/esbuild 都不开 minify。
- **不在 GF 附加说明里推「请改去 GitHub / jsDelivr 安装」。** 规则禁止把用户从 GF 副本引到别的下载源。GitHub 只标「源码」。
- **不同步 `main` 上的每一次 WIP。** GF 的同步 URL 指向 `release` 分支上的 `dist/x-media-saver.user.js`。只有打 tag 的工作流才更新那根分支。

## 发一版

1. 改代码，跑 `npm test`（build → lint-meta → unit → e2e）。
2. 升 `package.json` 的 `version`（SemVer）。同一号不能重发。
3. 在 [CHANGELOG.md](../CHANGELOG.md) 的 `Unreleased` 下面写成一节。
4. 再跑一次 `npm run build`，把新的 `dist/x-media-saver.user.js` 一起提交。GF webhook 只认 **modified**，仓库里必须已经有这个文件。
5. 打 tag：`v` + 版本号，例如 `v1.0.6`，push tag。
6. `.github/workflows/release.yml` 校验 tag 与 `package.json` 一致，创建 GitHub Release 并挂上 `.user.js`，把同一份文件推到 `release` 分支。
7. Greasy Fork 若已配 webhook，会拉 `release` 分支的 raw URL。也可在脚本管理页点一次 Sync。

回滚：不要复用旧版本号。新号、旧代码、再走上面流程。

## 第一次上架 Greasy Fork

仓库要先公开到 `package.json` 的 `homepage`（默认 `https://github.com/Shirolin/x-media-saver`）。

1. 至少有一次带 `dist/x-media-saver.user.js` 的提交，并存在 `release` 分支（或先用 `main` 上已有的 dist 手动贴上去，再改成 `release`）。
2. 登录 Greasy Fork → 发布新脚本 → **从 URL 同步**，不是粘贴压缩代码。
3. 同步 URL：

   `https://raw.githubusercontent.com/Shirolin/x-media-saver/release/dist/x-media-saver.user.js`

4. 附加说明（Additional info）分别同步：
   - 默认 / en：[docs/greasyfork.md](greasyfork.md)
   - zh-CN：[docs/greasyfork.zh-CN.md](greasyfork.zh-CN.md)
   - zh-TW：[docs/greasyfork.zh-TW.md](greasyfork.zh-TW.md)
   - ja：[docs/greasyfork.ja.md](greasyfork.ja.md)
   - ko：[docs/greasyfork.ko.md](greasyfork.ko.md)
5. 分类选 Twitter / Download。不要勾成人内容。不要为了搜索去堆无关 `@match`。
6. 在 Greasy Fork 用户页的 [webhook-info](https://greasyfork.org/en/users/webhook-info) 复制 Payload URL，到 GitHub 仓库 Settings → Webhooks：
   - Content type: `application/json`
   - 事件：`push`（以及可选 `release`）
7. 把得到的脚本数字 ID 写进 README 的安装徽章。当前 listing：https://greasyfork.org/scripts/609511-x-media-saver （ID `609511`）。Webhook Payload URL 在 [webhook-info](https://greasyfork.org/zh-CN/users/webhook-info)，GitHub 仓库 Settings → Webhooks 已接 `push`。

`@connect *` 不是 `@antifeature`。它和已知的 `pbs.twimg.com` / `video.twimg.com` 写在一起，是 Tampermonkey 文档里「常见域名 + `*` 才能出现 Always allow all domains」的写法。附加说明里要写清：只请求从推文媒体解析出的 URL。

## GitHub 安装（开发者 / 上架前）

管理器「从 URL 安装」：

`https://raw.githubusercontent.com/Shirolin/x-media-saver/release/dist/x-media-saver.user.js`

上架前 `release` 分支还不存在时，用本地 [`dist/x-media-saver.user.js`](../dist/x-media-saver.user.js) 从文件安装。管理器之后会向**当初那个 URL** 查更新；换源等于重装。

## 检查清单

- [ ] `package.json` 版本已升，CHANGELOG 已写
- [ ] `npm test` 全绿
- [ ] 产物头没有 `@updateURL` / `@downloadURL`
- [ ] 产物未 minify（`lint-meta` 已查 `class CompatLayer`）
- [ ] `@name` / `@namespace` 相对上一公开发布未改
- [ ] `dist/x-media-saver.user.js` 已提交
- [ ] tag `v*` 与 `@version` 一致
- [ ] Greasy Fork 同步的是 `release` 上的 raw 文件，且 webhook 记录里该文件是 **modified**

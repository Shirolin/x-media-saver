# X DOM / API 判据

选择器与接口假设以**代码 + `tests/` 夹具**为准，不凭记忆补。X 会改 DOM 和 GraphQL queryId。

## 可靠性

| 档 | 信号 | 本仓库怎么用 |
|---|---|---|
| 强 | `a[href*="/status/"]`、`time[datetime]`、snowflake 推文 ID、`/i/api/graphql/` 的 `operationName` | 推文归属、文件名、拦截匹配 |
| 中 | `article`、`[data-testid="tweet"]`、`[data-testid="tweetPhoto"]`、`[data-testid="videoComponent"]` | 挂载按钮与 Save All；未登录页可能没有 testid |
| 中 | 2026 结构：`[data-slot="embedded-tweet-frame"]`、`[data-href*="/status/"]`、`user.core.screen_name` | 引用推文归属（Issue #67：主贴视频不要吃到引用贴） |
| 弱 | `aria-label="GIF"`、界面文案 | 只作 GIF 辅助判断，主路径看 `tweet_video_thumb` |
| 不用 | 混淆类名 `r-*` / `css-*`、写死的 GraphQL queryId 当契约 | queryId 只作冷启动 fallback |

## 已验证不要再试

- 给 `[data-xms-wrapper]` 加 `position: relative !important`：X 配图 `<a>` 经常是 `absolute inset-0`，强制 relative 会把高度压没，时间线图片空白。
- 把 Tampermonkey sandbox 的 `fetch` 赋给 `unsafeWindow.fetch`：读页面 `Request` 抛错，原始请求根本发不出去。
- 假定 mock/真实 GraphQL 永远返回同一条 tweetId：Save All 会下错贴。解析器必须按当前推文 ID 取缓存。

采集日期之后 X 若改版，先用真实 `article` 的 outerHTML 更新 e2e 夹具，再改选择器。

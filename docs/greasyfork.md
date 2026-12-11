# X Media Saver

A Tampermonkey / Violentmonkey userscript to **download Twitter / X images, videos, GIFs, and multi-photo posts** from [x.com](https://x.com) and [twitter.com](https://twitter.com). One save button on each photo or video, plus **Save All** on the tweet. Overlay buttons follow X Light / Dim / Lights Out.

Install from the green button on this Greasy Fork page. You need a userscript manager first: [Tampermonkey](https://www.tampermonkey.net/), [Violentmonkey](https://violentmonkey.github.io/), Greasemonkey, AdGuard Extra, or Userscripts (Safari).

![Timeline overlay](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/feed-overlay.png)

## What it does

- Save Twitter images (original / orig), videos, and GIFs from the timeline, tweet page, or lightbox
- **Save All** on multi-image tweets and video posts
- Turn photos, videos, and GIFs on or off independently
- Move the button (four corners, 0–96px inset) so it does not cover other scripts
- Original / JPG / WebP — JPG and WebP are transcoded **on your machine**
- Highest-bitrate MP4 when the tweet payload has it
- Filename templates and download history (optional import from Twitter Click'n'Save)
- Settings: `Alt+S`. Lightbox: `S` to save. `Shift+click` copies the direct URL

![Settings](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/settings-dark.png)

## Permissions

The script runs only on `x.com` and `twitter.com`. It watches GraphQL that the X tab **already requested**, then downloads media from Twimg CDNs with `GM_xmlhttpRequest`.

`@connect *` is listed **together with** `pbs.twimg.com`, `video.twimg.com`, and `cdn.syndication.twimg.com`. Tampermonkey needs the wildcard so it can show “Always allow all domains” when a video host rotates. The code requests URLs parsed from the tweet you clicked, not arbitrary sites.

No analytics, no account, no remote log of your timeline. Policy: [PRIVACY.md](https://github.com/Shirolin/x-media-saver/blob/release/PRIVACY.md).

## Source

TypeScript source, changelog, and issues: [github.com/Shirolin/x-media-saver](https://github.com/Shirolin/x-media-saver). Please report bugs there.

If this script helps: [Afdian](https://ifdian.net/a/shirolin) · [Ko-fi](https://ko-fi.com/shirolin)

Not affiliated with X Corp. X and Twitter are trademarks of X Corp.

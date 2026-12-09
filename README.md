# X Media Saver — Twitter / X Image & Video Downloader

**Twitter / X (推特) media downloader** userscript for [x.com](https://x.com) and [twitter.com](https://twitter.com): one-click save of original images, highest-bitrate MP4 videos, GIFs, and multi-photo galleries. Overlay buttons follow X Light / Dim / Lights Out.

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Install on Greasy Fork](https://greasyfork.org/en/scripts/609511-x-media-saver) (Tampermonkey / Violentmonkey)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/en/scripts/609511-x-media-saver)
[![userscript](https://img.shields.io/badge/userscript-.user.js-yellow)](https://update.greasyfork.org/scripts/609511/X%20Media%20Saver.user.js)

<p>
  <img src="docs/images/feed-overlay.png" alt="Twitter / X timeline with one-click image and video download buttons" width="720" />
</p>

## Download Twitter / X images, videos, and GIFs

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/), [Violentmonkey](https://violentmonkey.github.io/), Greasemonkey, AdGuard Extra, or Userscripts (Safari).
2. **Canonical install:** the green button on [Greasy Fork — Twitter / X Media Saver](https://greasyfork.org/en/scripts/609511-x-media-saver). That copy auto-updates from Greasy Fork.
3. **GitHub:** [Releases](https://github.com/Shirolin/x-media-saver/releases/latest) or the raw file on the `release` branch. Managers keep checking **the URL you installed from**.
4. Reload X. Hover a photo or video: a circular save button appears (default top-right).

A local file install of [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) does not auto-update. How we publish: [docs/RELEASING.md](docs/RELEASING.md).

## Features

- Save button on each Twitter / X photo, video, or GIF, plus **Save All** on the tweet action bar
- **Media types**: turn photos, videos, GIFs on or off independently — disabled kinds get no button
- **Button position**: four corners and 0–96px inset, so it does not sit on top of other scripts
- **Original / JPG / WebP**: JPG and WebP are transcoded locally (canvas), not only a CDN `format=` rewrite
- Highest-bitrate MP4 from `video.twimg.com` when the tweet payload has it
- Filename templates (`TEMPLATE_TOKENS` in `src/constants.ts`) and four presets
- Download history (per media or per tweet); optional import of Twitter Click'n'Save JSON
- GraphQL cache from the page, then `TweetResultByRestId`, then public syndication fallback
- Settings in Shadow DOM; English / 简体 / 繁體 / 日本語 / 한국어 from the browser locale
- `Alt+S` opens settings; `S` in the photo lightbox saves; `Shift+click` copies the direct URL

<p>
  <img src="docs/images/settings-dark.png" alt="Twitter downloader settings on X Lights Out" width="360" />
  <img src="docs/images/settings-dim.png" alt="Twitter filename template settings on X Dim" width="360" />
  <img src="docs/images/settings-light.png" alt="Twitter download history on X Light" width="360" />
  <img src="docs/images/settings-download.png" alt="Twitter / X download options on X Lights Out" width="360" />
</p>

## How it works

```text
X page fetch/XHR  →  page-world hook  →  tweet cache
user click        →  resolver (cache → GraphQL → syndication)
                  →  download queue + optional transcode
                  →  history in GM storage / IndexedDB / localStorage
```

The hook runs in the **page** realm so Tampermonkey’s sandbox never touches X’s `Request` objects. Architecture and the live feature list: [PROJECT.md](PROJECT.md). Terms: [GLOSSARY.md](GLOSSARY.md).

## Development

Commands live in `package.json`. `npm test` builds `dist/x-media-saver.user.js`, then unit tests, then headless Chrome e2e. Agent constraints: [AGENTS.md](AGENTS.md). How to send a change: [CONTRIBUTING.md](CONTRIBUTING.md).

## FAQ

**How do I download original Twitter / X images?**  
Hover the photo, click the overlay. The script prefers the orig CDN URL, not the timeline thumbnail.

**How do I download Twitter videos as MP4?**  
Same overlay on the video. If the tweet payload lists variants, it picks the highest-bitrate MP4 from `video.twimg.com`.

**Can I save every image in a tweet at once?**  
Yes — **Save All** on the action bar when the tweet has two or more enabled media items.

**Is this a Twitter Click'n'Save alternative?**  
Same job (overlay save, filenames, history). History import understands Click'n'Save JSON. This repo is a separate TypeScript implementation, not a fork. See [CREDITS.md](CREDITS.md).

**Timeline images went blank after I enabled the script.**  
That was the 1.0.0 sandbox-`fetch` bug. Current builds patch `fetch` only in the page world. Reinstall `dist/x-media-saver.user.js` ≥ 1.0.1 and hard-refresh X.

**The button covers another extension.**  
Settings → General → button corner and offsets.

**I only want videos.**  
Settings → General → media types: leave Videos on, turn Photos and GIFs off. Save All follows the same filter.

**I picked JPG but the file is still PNG.**  
Need ≥ 1.0.4. The script sniffs magic bytes and re-encodes; a `format=jpg` URL is not enough if the CDN still returns PNG.

**Does this send my timeline to a server?**  
No. See [PRIVACY.md](PRIVACY.md).

## Docs

| File | What it is |
|---|---|
| [README.zh-CN.md](README.zh-CN.md) / [README.zh-TW.md](README.zh-TW.md) / [README.ja.md](README.ja.md) / [README.ko.md](README.ko.md) | Simplified / Traditional Chinese, Japanese, Korean |
| [PRIVACY.md](PRIVACY.md) / [PRIVACY.zh-CN.md](PRIVACY.zh-CN.md) | What the script reads and stores |
| [SECURITY.md](SECURITY.md) | How to report a vulnerability |
| [AGENTS.md](AGENTS.md) | Gates and gotchas for agents |
| [PROJECT.md](PROJECT.md) | Layout, data flow, capability inventory |
| [GLOSSARY.md](GLOSSARY.md) | Domain words used in this repo |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Dev setup and docs hygiene |
| [CHANGELOG.md](CHANGELOG.md) | Keep a Changelog |
| [CREDITS.md](CREDITS.md) | Prior art and trademarks |
| [docs/detection-audit.md](docs/detection-audit.md) | X DOM / GraphQL reliability tiers |
| [docs/RELEASING.md](docs/RELEASING.md) | Greasy Fork + GitHub Release |
| [docs/greasyfork.md](docs/greasyfork.md) | Greasy Fork additional info (en / zh-CN / zh-TW / ja / ko) |

## License

[MIT](LICENSE). Not affiliated with X Corp. Prior art: [CREDITS.md](CREDITS.md).

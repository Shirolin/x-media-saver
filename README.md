<p>
  <img src="docs/images/icon.png" alt="X Media Saver" width="96" height="96" />
</p>

# X Media Saver

One-click save for **images, videos, GIFs, and galleries** on [x.com](https://x.com) / [twitter.com](https://twitter.com). Buttons follow X Light, Dim, and Lights Out.

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/en/scripts/609511-x-media-saver)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<p>
  <img src="docs/images/feed-overlay.png" alt="Download buttons on photos and videos in an X timeline" width="720" />
</p>

## Install

1. Add [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/) (Greasemonkey, AdGuard Extra, and Userscripts for Safari also work).
2. Open [Greasy Fork — X Media Saver](https://greasyfork.org/en/scripts/609511-x-media-saver) and click the green install button. That copy updates from Greasy Fork.
3. Reload X. Hover a photo or video — a save button appears (default: top-right).

Installing [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) from a local file or a GitHub URL does **not** follow Greasy Fork updates. The manager keeps checking the URL you installed from.

## Features

- A button on every photo, video, and GIF; **Save All** on the tweet when there are two or more
- Original quality, or local JPG / WebP transcode on your machine
- Highest-bitrate MP4 when the tweet has it
- Move the button (four corners, 0–96px inset) so it does not cover other scripts
- Filename templates, download history, optional import from Twitter Click'n'Save
- UI in English, 简体中文, 繁體中文, 日本語, 한국어 (`Alt+S` for settings; `S` in the lightbox; `Shift+click` copies the direct URL)

<p>
  <img src="docs/images/settings-dark.png" alt="Settings panel" width="400" />
</p>

## FAQ

**How do I get the original image, not the thumbnail?**  
Click the overlay on the photo. The script uses the orig CDN URL.

**How do I save a video as MP4?**  
Same overlay on the video. If the tweet lists several bitrates, it picks the highest.

**Can I save every image in a tweet at once?**  
Yes — **Save All** on the action bar when that tweet has two or more enabled media items.

**The button sits on another extension.**  
Settings → General → button corner and offsets.

**I only want videos.**  
Settings → General → media types: leave Videos on, turn Photos and GIFs off.

**I chose JPG but the file is still PNG.**  
Use 1.0.4 or later. The script re-encodes from the file header; a `format=jpg` URL is not enough.

**Does this send my timeline to a server?**  
No. [PRIVACY.md](PRIVACY.md).

## Develop

`npm test` builds `dist/x-media-saver.user.js`, then unit tests, then headless Chrome e2e. Setup and gates: [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), [PROJECT.md](PROJECT.md).

## Support

If this script helps, a Star or a coffee is appreciated:

- [Afdian (爱发电)](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

Same author, also for X: [PostPress](https://github.com/Shirolin/postpress) (print-grade post cards), [X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit) (split and stitch images).

## License

[MIT](LICENSE). Not affiliated with X Corp. Prior art: [CREDITS.md](CREDITS.md).

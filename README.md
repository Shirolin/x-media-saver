<div align="center">
  <img src="docs/images/icon.png" width="108" height="108" alt="X Media Saver" />

  <h1>X Media Saver</h1>
  <p>
    <b>One-click save for Twitter / X images, videos, GIFs, and galleries — original quality, highest-bitrate MP4, batch Save All.</b>
  </p>

  <p>
    English
    | <a href="README.zh-CN.md">简体中文</a>
    · <a href="README.zh-TW.md">繁體中文</a>
    · <a href="README.ja.md">日本語</a>
    · <a href="README.ko.md">한국어</a>
  </p>

  <p>
    <a href="https://greasyfork.org/en/scripts/609511-x-media-saver"><img src="https://img.shields.io/badge/Greasy%20Fork-install-670000?logo=greasyfork&logoColor=white" alt="Install on Greasy Fork" /></a>
    <a href="https://greasyfork.org/en/scripts/609511-x-media-saver"><img src="https://img.shields.io/greasyfork/dt/609511?label=installs" alt="Greasy Fork installs" /></a>
    <a href="https://github.com/Shirolin/x-media-saver/releases/latest"><img src="https://img.shields.io/github/v/release/Shirolin/x-media-saver?color=success&label=Release" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License" /></a>
  </p>

  <p>
    <code>Userscript</code>
    · <code>Tampermonkey / Violentmonkey</code>
    · <code>x.com · twitter.com</code>
    · <code>5 languages</code>
    · <code>100% local</code>
  </p>
</div>

---

## 🚀 Overview

**X Media Saver** puts a save button on every photo, video, and GIF on [x.com](https://x.com) / [twitter.com](https://twitter.com). Two or more items on a tweet get **Save All** on the action bar, next to bookmark and share.

Buttons follow X Light, Dim, and Lights Out. Original files stay original; JPG / WebP transcode on your machine. Highest-bitrate MP4 when the tweet has it.

---

## 📸 Preview

<p align="center">
  <img src="docs/images/feed-overlay.png" alt="Download buttons on photos and videos in an X timeline" width="720" />
</p>

<p align="center">
  <img src="docs/images/settings-dark.png" alt="Settings panel" width="420" />
</p>

---

## ✨ Features

#### Save
- A button on every photo, video, and GIF; **Save All** when a tweet has two or more
- Original quality, or local JPG / WebP transcode
- Highest-bitrate MP4 when the tweet lists several

#### Fit the timeline
- Four corners and 0–96px inset, so it does not cover other scripts
- Photos, videos, and GIFs on or off independently
- Overlay follows X Light / Dim / Lights Out

#### Files and language
- Filename templates, download history, optional import from Twitter Click'n'Save
- English, 简体中文, 繁體中文, 日本語, 한국어
- `Alt+S` settings · `S` in the lightbox · `Shift+click` copies the direct URL

---

## 📦 Install

1. Add [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/) (Greasemonkey, AdGuard Extra, and Userscripts for Safari also work).
2. Open [Greasy Fork — X Media Saver](https://greasyfork.org/en/scripts/609511-x-media-saver) and click the green install button. That copy updates from Greasy Fork.
3. Reload X. Hover a photo or video — a save button appears (default: top-right).

Installing [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) from a local file or a GitHub URL does **not** follow Greasy Fork updates. The manager keeps checking the URL you installed from.

---

## 🔒 Privacy

The script runs only on `x.com` and `twitter.com`. It reads GraphQL the tab already fetched, then downloads media from Twimg CDNs. No analytics, no account, no remote log of your timeline.

Full policy: [PRIVACY.md](PRIVACY.md).

---

## ❓ FAQ

<details>
<summary><b>How do I get the original image, not the thumbnail?</b></summary>

Click the overlay on the photo. The script uses the orig CDN URL.
</details>

<details>
<summary><b>How do I save a video as MP4?</b></summary>

Same overlay on the video. If the tweet lists several bitrates, it picks the highest.
</details>

<details>
<summary><b>Can I save every image in a tweet at once?</b></summary>

Yes — **Save All** on the action bar when that tweet has two or more enabled media items.
</details>

<details>
<summary><b>The button sits on another extension.</b></summary>

Settings → Look → button corner and offsets.
</details>

<details>
<summary><b>I only want videos.</b></summary>

Settings → Look → What to save: leave Videos on, turn Photos and GIFs off.
</details>

<details>
<summary><b>I chose JPG but the file is still PNG.</b></summary>

Use 1.0.4 or later. The script re-encodes from the file header; a `format=jpg` URL is not enough.
</details>

<details>
<summary><b>Does this send my timeline to a server?</b></summary>

No. [PRIVACY.md](PRIVACY.md).
</details>

---

## 🛠️ Develop

`npm test` builds `dist/x-media-saver.user.js`, then unit tests, then headless Chrome e2e. Setup and gates: [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), [PROJECT.md](PROJECT.md).

---

## 🤝 Support

If this script helps, a Star or a coffee is appreciated:

- [Afdian (爱发电)](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

### More tools for X by the same author

- **[PostPress](https://github.com/Shirolin/postpress)** — print-grade post cards, copy to clipboard
- **[X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit)** — split and stitch images for X
- **[Imaget](https://github.com/Shirolin/Imaget)** — sniff and batch-download images on any page

---

## 📄 License

[MIT](LICENSE). Not affiliated with X Corp. Prior art: [CREDITS.md](CREDITS.md).

<sub>X and Twitter are trademarks of X Corp. This is an independent open-source tool.</sub>

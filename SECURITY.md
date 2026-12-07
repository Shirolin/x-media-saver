# Security Policy

## Supported versions

Only the `package.json` version that `scripts/build.mjs` stamps into `dist/x-media-saver.user.js` is supported. Older copies in a script manager are unpatched until you reinstall that file.

## What this script is allowed to do

It runs on `x.com` / `twitter.com` inside a userscript sandbox. It hooks the **page's** `fetch`/`XHR` so it can read GraphQL bodies X already fetched, then downloads media from Twimg CDNs via `GM_xmlhttpRequest`.

`@connect *` is in the header because video hostnames rotate. Treat extra `@connect` hosts as a review item: the downloader must only request URLs parsed from tweet media, not a user-supplied arbitrary URL.

`unsafeWindow` exists solely to install that page-world hook. Assigning sandbox `fetch` onto `unsafeWindow.fetch` is a user-facing outage (blank timeline images) and a privilege mix-up; the intended shape is in [AGENTS.md](AGENTS.md).

## Reporting

Open a private GitHub security advisory on https://github.com/Shirolin/x-media-saver. If advisories are not enabled, email the maintainer listed on that repo. Public bugs go to `@supportURL` (GitHub Issues), not a Greasy Fork comment with cookies attached.

Include:

- Userscript manager and version (Tampermonkey / Violentmonkey / …)
- `dist/x-media-saver.user.js` `@version` you installed
- Whether the issue is in the page-world hook, download path, or stored history
- A minimal reproduction that does **not** include session tokens or private DMs

Do not file a public issue that contains cookies, `auth_token`, or GraphQL responses from a logged-in session. Redact those first.

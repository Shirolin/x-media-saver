# Privacy Policy — X Media Saver

Last updated: 2026-12-07

X Media Saver is a **userscript** you install in a script manager (Tampermonkey, Violentmonkey, Greasemonkey, AdGuard Extra, or Userscripts). It runs only on `x.com` and `twitter.com`.

There is no vendor cloud, no analytics SDK, and no account for this project.

## Data the script reads

On those two hosts the script:

- Observes GraphQL and media responses that **the X web app already requested**, so it can resolve original-quality photo and video URLs from the tweet you clicked.
- Reads tweet id, screen name, media URLs, and timestamps from that payload and from the DOM, to name files and to place overlay buttons.
- Optionally calls X's public syndication endpoint (`cdn.syndication.twimg.com/tweet-result`) when GraphQL did not yield media. You can turn this off in settings (`enableSyndicationFallback`).

It does not scrape your timeline in the background for a remote server. It does not upload tweet contents anywhere.

## Data stored on your machine

Settings and download history stay in the script manager's storage when available; otherwise IndexedDB (`x_media_saver_db`) or `localStorage` on the X origin.

History is a set of media ids / tweet ids used for de-duplication. Export/import is a JSON file you choose. There is an optional one-time import of [Twitter Click'n'Save](https://github.com/AlttiRi/twitter-click-and-save) localStorage keys if those keys already exist in the same origin.

Cleared when you uninstall the userscript or wipe the manager's storage for this script.

## Network

Downloads use the manager's `GM_xmlhttpRequest` (or `fetch` as fallback) so the browser can reach X/Twimg CDNs that the page itself uses (`pbs.twimg.com`, `video.twimg.com`, `cdn.syndication.twimg.com`, and similar). The script metadata uses a broad `@connect *` because video hosts rotate; the code only requests URLs it parsed from X tweet media, not arbitrary sites you did not click.

No crash reports, usage pings, or license checks leave your browser.

## Permissions (userscript grants)

The header asks for storage, menu commands, clipboard (optional copy-link), `GM_xmlhttpRequest` / `GM_download`, `GM_addElement`, and `unsafeWindow`. `unsafeWindow` is used only to install a page-world hook so X's own `fetch` is not broken. Details: [AGENTS.md](AGENTS.md).

## Changes

Material changes to this policy are recorded in [CHANGELOG.md](CHANGELOG.md) and in the date at the top of this file.

简体中文：[PRIVACY.zh-CN.md](PRIVACY.zh-CN.md)

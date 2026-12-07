# Credits

## Prior art

[AlttiRi/twitter-click-and-save](https://github.com/AlttiRi/twitter-click-and-save) is the userscript this project is measured against: overlay buttons on X media, GraphQL capture, filename templates, and download history. History import understands that script's localStorage keys (`ALTTIRI_LS_KEYS` in `src/constants.ts`). This codebase is a separate implementation (TypeScript modules, page-world hook, media-type filters, local image transcode), not a fork of that file.

## X / Twitter

X and Twitter are trademarks of X Corp. This project is not affiliated with, endorsed by, or sponsored by X Corp. It is a client-side helper that runs in *your* browser on pages you already opened.

## Managers

The script targets the grant APIs documented by Tampermonkey, Violentmonkey, Greasemonkey, AdGuard Extra, and Userscripts for Safari. Behaviour differences are isolated in `src/compat.ts`.

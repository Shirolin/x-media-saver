import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const pkg = JSON.parse(readFileSync(path.join(rootDir, "package.json"), "utf8"));

const distDir = path.join(rootDir, "dist");
mkdirSync(distDir, { recursive: true });

function githubRaw(homepage, branch, repoPath) {
  const m = String(homepage).match(/^https:\/\/github\.com\/([^/]+\/[^/]+)/);
  if (!m) return `${String(homepage).replace(/\/$/, "")}/${repoPath}`;
  return `https://raw.githubusercontent.com/${m[1]}/${branch}/${repoPath}`;
}

const homepage = String(pkg.homepage ?? "").replace(/\/$/, "");
const supportURL = pkg.bugs?.url ?? `${homepage}/issues`;
const iconURL = githubRaw(homepage, "main", "docs/images/icon.svg");

// Greasy Fork reads @name/@namespace/@version/@license/@supportURL/@compatible.
// Do not emit @updateURL/@downloadURL/@installURL: GF strips them, and GitHub
// installs should keep updating from the URL the user installed from.
const banner = `// ==UserScript==
// @name         X Media Saver
// @name:zh-CN   X (Twitter) 媒体一键保存增强版
// @name:ja      X (Twitter) メディア一括保存
// @namespace    ${homepage}
// @version      ${pkg.version}
// @description  Fast, theme-adaptive, high-compatibility one-click media downloader for X (Twitter) images, videos, GIFs, and galleries.
// @description:zh-CN 高性能、原生主题适配、全管理器兼容的 X (Twitter) 图片/视频/GIF 一键与批量保存脚本。
// @description:ja    高性能・テーマ対応・高互換性の X (Twitter) 画像・動画・GIF ワンクリック保存スクリプト。
// @author       ${pkg.author}
// @license      MIT
// @homepageURL  ${homepage}
// @supportURL   ${supportURL}
// @icon         ${iconURL}
// @match        https://x.com/*
// @match        https://twitter.com/*
// @match        https://mobile.x.com/*
// @match        https://mobile.twitter.com/*
// @compatible   chrome
// @compatible   firefox
// @compatible   edge
// @compatible   safari
// @compatible   opera
// @compatible   brave
// @connect      pbs.twimg.com
// @connect      video.twimg.com
// @connect      abs.twimg.com
// @connect      amp.twimg.com
// @connect      cdn.syndication.twimg.com
// @connect      x.com
// @connect      twitter.com
// @connect      *
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// @grant        GM_download
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.deleteValue
// @grant        GM.xmlHttpRequest
// @grant        GM.download
// @grant        GM.registerMenuCommand
// @grant        GM.setClipboard
// @grant        GM_addElement
// @grant        GM.addElement
// @grant        unsafeWindow
// @run-at       document-start
// @noframes
// ==/UserScript==
`;

const prelude = `// Bundled from src/*.ts. Not minified (Greasy Fork code rules).
// Source and issues: ${homepage}
`;

const entryPath = path.join(rootDir, "src", "main.ts");
const outPath = path.join(distDir, "x-media-saver.user.js");
const tmpBundlePath = path.join(distDir, "_bundle.tmp.js");

function bundleWithBun() {
  execFileSync(
    "bun",
    [
      "build",
      entryPath,
      "--outfile",
      tmpBundlePath,
      "--target",
      "browser",
      "--format",
      "iife",
      "--define",
      `__XMS_VERSION__=${JSON.stringify(pkg.version)}`,
    ],
    { cwd: rootDir, stdio: "inherit" }
  );
}

function bundleWithEsbuild() {
  execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    [
      "--yes",
      "esbuild",
      entryPath,
      "--bundle",
      "--format=iife",
      "--platform=browser",
      "--target=es2022",
      "--keep-names",
      `--define:__XMS_VERSION__=${JSON.stringify(pkg.version)}`,
      `--outfile=${tmpBundlePath}`,
    ],
    { cwd: rootDir, stdio: "inherit" }
  );
}

let usedBundler = "bun";
try {
  bundleWithBun();
} catch {
  usedBundler = "esbuild";
  bundleWithEsbuild();
}

const code = readFileSync(tmpBundlePath, "utf8");
const output = `${banner}\n${prelude}\n${code}`;
writeFileSync(outPath, output, "utf8");

try {
  unlinkSync(tmpBundlePath);
} catch {
  // ignore
}

const sizeKB = (Buffer.byteLength(output, "utf8") / 1024).toFixed(1);
console.log(`[build] Built ${path.relative(rootDir, outPath)} (${sizeKB} KB) using ${usedBundler}`);

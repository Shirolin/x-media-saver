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
// @name:zh-CN   X (Twitter) 图片视频一键下载保存
// @name:zh-TW   X (Twitter) 圖片影片一鍵下載儲存
// @name:ja      X (Twitter) 画像・動画ダウンローダー
// @name:ko      X (Twitter) 이미지·동영상 다운로더
// @namespace    ${homepage}
// @version      ${pkg.version}
// @description  Download Twitter / X images, videos, GIFs, and galleries in one click. Original or local JPG/WebP, highest-bitrate MP4, batch Save All.
// @description:zh-CN 一键下载 Twitter / X（推特）图片、视频、GIF 和组图。原图或本机转 JPG/WebP，最高码率 MP4，支持批量保存。
// @description:zh-TW 一鍵下載 Twitter / X（推特）圖片、影片、GIF 與組圖。原圖或本機轉 JPG/WebP，最高位元率 MP4，支援批次儲存。
// @description:ja    Twitter / X の画像・動画・GIF・ギャラリーをワンクリック保存。原寸または JPG/WebP、最高ビットレート MP4、一括保存。
// @description:ko    Twitter / X 이미지, 동영상, GIF, 갤러리를 원클릭 저장. 원본 또는 로컬 JPG/WebP, 최고 비트레이트 MP4, 일괄 저장.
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

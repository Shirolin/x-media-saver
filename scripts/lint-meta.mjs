import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const pkg = JSON.parse(readFileSync(path.join(rootDir, "package.json"), "utf8"));
const distPath = path.join(rootDir, "dist", "x-media-saver.user.js");

const MAX_BYTES = 2 * 1024 * 1024;
const FORBIDDEN_UPDATE_KEYS = ["@updateURL", "@downloadURL", "@installURL"];

function fail(message) {
  console.error(`[lint-meta] ${message}`);
  process.exitCode = 1;
}

function parseHeader(source) {
  const start = source.indexOf("// ==UserScript==");
  const end = source.indexOf("// ==/UserScript==");
  if (start !== 0) fail("userscript header must start at byte 0 (managers like ScriptCat require it)");
  if (end < 0) fail("missing // ==/UserScript==");
  const block = source.slice(start, end);
  /** @type {Map<string, string[]>} */
  const keys = new Map();
  for (const line of block.split(/\r?\n/)) {
    const match = line.match(/^\/\/ @([^\s]+)\s*(.*)$/);
    if (!match) continue;
    const key = `@${match[1]}`;
    const value = match[2].trim();
    const list = keys.get(key) ?? [];
    list.push(value);
    keys.set(key, list);
  }
  return { keys, header: block, body: source.slice(end + "// ==/UserScript==".length) };
}

function first(keys, name) {
  return keys.get(name)?.[0] ?? "";
}

const source = readFileSync(distPath, "utf8");
const bytes = statSync(distPath).size;
const homepage = String(pkg.homepage ?? "").replace(/\/$/, "");
const { keys, body } = parseHeader(source);

if (bytes > MAX_BYTES) fail(`dist is ${bytes} bytes; Greasy Fork limit is ${MAX_BYTES}`);

if (first(keys, "@name") !== "X Media Saver") fail("@name must stay 'X Media Saver' (install identity)");
if (first(keys, "@namespace") !== homepage) fail(`@namespace must equal package.json homepage (${homepage})`);
if (first(keys, "@version") !== pkg.version) fail(`@version ${first(keys, "@version")} != package.json ${pkg.version}`);
if (first(keys, "@license") !== "MIT") fail("@license must be the SPDX id MIT");
if (first(keys, "@author") !== pkg.author) fail(`@author must equal package.json author (${pkg.author})`);
if (first(keys, "@homepageURL") !== homepage) fail("@homepageURL must equal package.json homepage");
if (first(keys, "@supportURL") !== (pkg.bugs?.url ?? `${homepage}/issues`)) fail("@supportURL must point at GitHub issues");
if (!first(keys, "@description")) fail("@description is required by Greasy Fork");
if (!first(keys, "@name:zh-CN") || !first(keys, "@name:ja")) fail("localized @name:zh-CN and @name:ja are required");
if (!first(keys, "@description:zh-CN") || !first(keys, "@description:ja")) fail("localized @description:zh-CN and @description:ja are required");
if (!first(keys, "@icon")) fail("@icon is required so managers show a listing icon");

const matches = keys.get("@match") ?? [];
for (const host of ["https://x.com/*", "https://twitter.com/*"]) {
  if (!matches.includes(host)) fail(`@match must include ${host}`);
}

const connects = keys.get("@connect") ?? [];
for (const host of ["pbs.twimg.com", "video.twimg.com", "cdn.syndication.twimg.com", "*"]) {
  if (!connects.includes(host)) fail(`@connect must include ${host} (known CDNs plus * per Tampermonkey)`);
}

const grants = keys.get("@grant") ?? [];
for (const grant of ["GM_xmlhttpRequest", "GM.xmlHttpRequest", "unsafeWindow", "GM_addElement"]) {
  if (!grants.includes(grant)) fail(`@grant must include ${grant}`);
}

if (!keys.has("@noframes")) fail("@noframes is required (do not run inside embeds)");
if (first(keys, "@run-at") !== "document-start") {
  fail("@run-at document-start is required for the page-world fetch hook");
}

for (const key of FORBIDDEN_UPDATE_KEYS) {
  if (keys.has(key)) {
    fail(`${key} must be omitted: Greasy Fork strips it, and GitHub installs should update from the install URL`);
  }
}

const bodyLines = body.split(/\r?\n/).filter((line) => line.length > 0);
const avgLen = bodyLines.reduce((sum, line) => sum + line.length, 0) / Math.max(bodyLines.length, 1);
if (avgLen > 400) fail(`bundle looks minified (average line ${avgLen.toFixed(0)} chars); Greasy Fork requires retained whitespace and names`);
if (!body.includes("class CompatLayer")) fail("bundle dropped CompatLayer; build must keep original names (no minify)");

if (process.exitCode) {
  process.exit(process.exitCode);
}
console.log(`[lint-meta] ok ${path.relative(rootDir, distPath)} v${pkg.version} (${(bytes / 1024).toFixed(1)} KB)`);

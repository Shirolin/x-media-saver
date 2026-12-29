import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FILENAME_PRESETS, TEMPLATE_TOKEN_DEFS } from "../../src/constants.ts";
import { localeFromLanguageTag, t } from "../../src/i18n.ts";
import type { ResolvedLocale } from "../../src/types.ts";

const LOCALES: ResolvedLocale[] = ["en", "zh-CN", "zh-TW", "ja", "ko"];

describe("i18n dictionaries", () => {
  it("resolves every bundled locale for core UI keys", () => {
    for (const loc of LOCALES) {
      assert.notEqual(t(loc, "retry"), "retry", `${loc} retry`);
      assert.notEqual(t(loc, "btnDownloadAll"), "btnDownloadAll", `${loc} btnDownloadAll`);
      assert.notEqual(t(loc, "settingsTitle"), "settingsTitle", `${loc} settingsTitle`);
      assert.notEqual(t(loc, "lightboxShortcut"), "lightboxShortcut", `${loc} lightboxShortcut`);
      assert.notEqual(t(loc, "btnQueued"), "btnQueued", `${loc} btnQueued`);
      assert.notEqual(t(loc, "btnDownloading"), "btnDownloading", `${loc} btnDownloading`);
      assert.notEqual(t(loc, "btnDownloadWarning"), "btnDownloadWarning", `${loc} btnDownloadWarning`);
      assert.notEqual(t(loc, "btnDownloadError"), "btnDownloadError", `${loc} btnDownloadError`);
      assert.notEqual(t(loc, "fabActiveDownloads"), "fabActiveDownloads", `${loc} fabActiveDownloads`);
      assert.notEqual(t(loc, "dismissNotification"), "dismissNotification", `${loc} dismissNotification`);
      assert.ok(t(loc, "retry").length > 0);
    }
  });

  it("uses settings as the panel title and keeps token labels", () => {
    assert.equal(t("zh-CN", "settingsTitle"), "设置");
    assert.equal(t("en", "settingsTitle"), "Settings");
    for (const def of TEMPLATE_TOKEN_DEFS) {
      for (const loc of LOCALES) {
        assert.notEqual(t(loc, def.labelKey), def.labelKey, `${loc} ${def.labelKey}`);
      }
    }
    for (const preset of FILENAME_PRESETS) {
      for (const loc of LOCALES) {
        assert.notEqual(t(loc, preset.labelKey), preset.labelKey, `${loc} ${preset.labelKey}`);
      }
    }
  });

  it("keeps Traditional Chinese distinct from Simplified", () => {
    assert.notEqual(t("zh-TW", "close"), t("zh-CN", "close"));
    assert.equal(t("zh-TW", "close"), "關閉");
    assert.equal(t("zh-CN", "close"), "关闭");
    assert.equal(t("zh-TW", "enableVideos"), "影片");
    assert.equal(t("zh-CN", "enableVideos"), "视频");
  });

  it("maps browser language tags to bundled locales", () => {
    assert.equal(localeFromLanguageTag("en-US"), "en");
    assert.equal(localeFromLanguageTag("zh"), "zh-CN");
    assert.equal(localeFromLanguageTag("zh-CN"), "zh-CN");
    assert.equal(localeFromLanguageTag("zh-Hans-CN"), "zh-CN");
    assert.equal(localeFromLanguageTag("zh-TW"), "zh-TW");
    assert.equal(localeFromLanguageTag("zh_TW"), "zh-TW");
    assert.equal(localeFromLanguageTag("zh-Hant-TW"), "zh-TW");
    assert.equal(localeFromLanguageTag("zh-HK"), "zh-TW");
    assert.equal(localeFromLanguageTag("zh-MO"), "zh-TW");
    assert.equal(localeFromLanguageTag("ja"), "ja");
    assert.equal(localeFromLanguageTag("ja-JP"), "ja");
    assert.equal(localeFromLanguageTag("ko"), "ko");
    assert.equal(localeFromLanguageTag("ko-KR"), "ko");
    assert.equal(localeFromLanguageTag("fr-FR"), "en");
  });
});

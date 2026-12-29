import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getOverlayStyles, getShadowStyles } from "../../src/styles.ts";

type RGBA = [number, number, number, number];
type ThemeName = "dark" | "dim" | "light";

function parseColor(raw: string): RGBA {
  const s = raw.trim().toLowerCase();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        1,
      ];
    }
    assert.equal(hex.length, 6, `Unsupported hex color: ${raw}`);
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
      1,
    ];
  }
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  assert.ok(m, `Unsupported CSS color: ${raw}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
}

function compositeOver(fg: RGBA, bg: RGBA): RGBA {
  const a = fg[3];
  return [
    fg[0] * a + bg[0] * (1 - a),
    fg[1] * a + bg[1] * (1 - a),
    fg[2] * a + bg[2] * (1 - a),
    1,
  ];
}

function relativeLuminance(c: RGBA): number {
  const [r, g, b] = c.slice(0, 3).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: RGBA, b: RGBA): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|\\n)[ \\t]*${escaped}\\s*\\{([^}]*)\\}`, "g");
  const blocks: string[] = [];
  for (const m of css.matchAll(re)) {
    const startIdx = m.index ?? 0;
    const prefix = css.slice(Math.max(0, startIdx - 10), startIdx).trimEnd();
    if (!prefix.endsWith(",")) {
      blocks.push(m[1]);
    }
  }
  assert.ok(blocks.length > 0, `Missing CSS block for selector: ${selector}`);
  return blocks.join("\n");
}

function extractVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
}

function extractProp(block: string, prop: string): string {
  const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[;\\s])${escaped}\\s*:\\s*([^;]+);`, "m");
  const m = block.match(re);
  assert.ok(m, `Missing CSS property "${prop}" in block:\n${block}`);
  return m[1].replace(/\s*!important\s*$/, "").trim();
}

describe("semantic theme tokens & WCAG 2.2 contrast", () => {
  const shadowCss = getShadowStyles();
  const overlayCss = getOverlayStyles();
  const rootVars = extractVars(extractBlock(shadowCss, ".root"));
  const themeVars: Record<ThemeName, Record<string, string>> = {
    dark: { ...rootVars, ...extractVars(extractBlock(shadowCss, '.root[data-theme="dark"]')) },
    dim: { ...rootVars, ...extractVars(extractBlock(shadowCss, '.root[data-theme="dim"]')) },
    light: { ...rootVars, ...extractVars(extractBlock(shadowCss, '.root[data-theme="light"]')) },
  };
  const toastBgByTheme: Record<ThemeName, string> = {
    dark: extractProp(extractBlock(shadowCss, ".toast"), "background"),
    dim: extractProp(extractBlock(shadowCss, '.root[data-theme="dim"] .toast'), "background"),
    light: extractProp(extractBlock(shadowCss, '.root[data-theme="light"] .toast'), "background"),
  };

  it("removes overloaded legacy tokens and routes components to semantic fill, ink, and border-control tokens", () => {
    assert.equal(
      shadowCss.match(/var\(--(?:accent|accent-hover|success|danger)\)/g),
      null,
      "shadow CSS should not reference legacy overloaded tokens"
    );

    assert.equal(extractProp(extractBlock(shadowCss, ".btn-primary"), "background"), "var(--accent-fill)");
    assert.equal(extractProp(extractBlock(shadowCss, ".btn-primary:hover"), "background"), "var(--accent-fill-hover)");
    assert.equal(extractProp(extractBlock(shadowCss, ".fab-badge"), "background"), "var(--accent-fill)");
    assert.equal(extractProp(extractBlock(shadowCss, ".btn-danger"), "color"), "var(--danger-ink)");
    assert.equal(extractProp(extractBlock(shadowCss, ".btn-danger:hover"), "background"), "var(--danger-fill)");
    assert.equal(extractProp(extractBlock(shadowCss, ".diag-ok"), "color"), "var(--success-ink)");
    assert.equal(extractProp(extractBlock(shadowCss, ".chip.active"), "color"), "var(--accent-ink)");
    assert.equal(extractProp(extractBlock(shadowCss, ".preview-box"), "color"), "var(--accent-ink)");
    assert.equal(extractProp(extractBlock(shadowCss, ".range-val"), "color"), "var(--accent-ink)");
    assert.equal(extractProp(extractBlock(shadowCss, ".toast-retry"), "color"), "var(--accent-ink)");

    assert.match(extractProp(extractBlock(shadowCss, ".fab"), "border"), /var\(--border-control\)/);
    assert.match(extractProp(extractBlock(shadowCss, ".btn"), "border"), /var\(--border-control\)/);
    assert.match(extractProp(extractBlock(shadowCss, ".chip"), "border"), /var\(--border-control\)/);
    assert.equal(extractProp(extractBlock(shadowCss, ".switch-track"), "background"), "var(--border-control)");
    assert.match(extractProp(extractBlock(shadowCss, 'select,\ninput[type="text"]'), "border"), /var\(--border-control\)/);
    assert.match(extractProp(extractBlock(shadowCss, '.range-row input[type="range"]'), "background"), /var\(--border-control\)/);

    // Decorative dividers retain subtle --border styling
    assert.match(extractProp(extractBlock(shadowCss, ".modal-header"), "border-bottom"), /var\(--border\)/);
    assert.match(extractProp(extractBlock(shadowCss, ".tabs"), "border-bottom"), /var\(--border\)/);
    assert.match(extractProp(extractBlock(shadowCss, ".diag-row"), "border-bottom"), /var\(--border\)/);
  });

  it("satisfies WCAG 2.2 SC 1.4.3 (>= 4.5:1) for all text pairings across Dark, Dim, and Light themes", () => {
    const white = parseColor("#ffffff");

    assert.ok(contrastRatio(white, parseColor(rootVars["--accent-fill"])) >= 4.5, ".btn-primary / .fab-badge");
    assert.ok(contrastRatio(white, parseColor(rootVars["--accent-fill-hover"])) >= 4.5, ".btn-primary:hover");
    assert.ok(contrastRatio(white, parseColor(rootVars["--danger-fill"])) >= 4.5, ".btn-danger:hover");

    for (const theme of ["dark", "dim", "light"] as const) {
      const vars = themeVars[theme];
      const bg = parseColor(vars["--bg"]);
      const surface = parseColor(vars["--surface"]);
      const toastBg = parseColor(toastBgByTheme[theme]);
      const accentSoftOnBg = compositeOver(parseColor(vars["--accent-soft"]), bg);
      const dangerSoftOnBg = compositeOver(parseColor(vars["--danger-soft"]), bg);

      const textChecks: Array<[string, RGBA, RGBA]> = [
        [`${theme} --muted on --surface`, parseColor(vars["--muted"]), surface],
        [`${theme} --muted on --bg`, parseColor(vars["--muted"]), bg],
        [`${theme} .preview-box (--accent-ink on --surface)`, parseColor(vars["--accent-ink"]), surface],
        [`${theme} .range-val (--accent-ink on --bg)`, parseColor(vars["--accent-ink"]), bg],
        [`${theme} .chip.active (--accent-ink on --accent-soft)`, parseColor(vars["--accent-ink"]), accentSoftOnBg],
        [`${theme} .toast-retry (--accent-ink on .toast)`, parseColor(vars["--accent-ink"]), toastBg],
        [`${theme} .btn-danger (--danger-ink on --danger-soft)`, parseColor(vars["--danger-ink"]), dangerSoftOnBg],
        [`${theme} .diag-ok (--success-ink on --surface)`, parseColor(vars["--success-ink"]), surface],
      ];

      for (const [label, fg, background] of textChecks) {
        const ratio = contrastRatio(fg, background);
        assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)}:1 is below 4.5:1`);
      }
    }
  });

  it("satisfies WCAG 2.2 SC 1.4.11 (>= 3.0:1) for borders, switches, tracks, focus rings, and toast icons", () => {
    const warnSoft = parseColor("rgba(245, 158, 11, 0.16)");

    for (const theme of ["dark", "dim", "light"] as const) {
      const vars = themeVars[theme];
      const bg = parseColor(vars["--bg"]);
      const surface = parseColor(vars["--surface"]);
      const toastBg = parseColor(toastBgByTheme[theme]);
      const borderControl = parseColor(vars["--border-control"]);
      const accentInk = parseColor(vars["--accent-ink"]);
      const accentFill = parseColor(vars["--accent-fill"]);
      const dangerInk = parseColor(vars["--danger-ink"]);
      const successInk = parseColor(vars["--success-ink"]);
      const warnIconColor = parseColor(theme === "light" ? "#b45309" : "#f59e0b");

      const nonTextChecks: Array<[string, RGBA, RGBA]> = [
        [`${theme} --border-control on --bg`, borderControl, bg],
        [`${theme} --border-control on --surface`, borderControl, surface],
        [`${theme} checked .switch-track (--accent-fill on --bg)`, accentFill, bg],
        [`${theme} focus ring (--accent-ink on --bg)`, accentInk, bg],
        [`${theme} focus ring (--accent-ink on --surface)`, accentInk, surface],
        [`${theme} .toast-icon info`, accentInk, compositeOver(parseColor(vars["--accent-soft"]), toastBg)],
        [`${theme} .toast-icon success`, successInk, compositeOver(parseColor(vars["--success-soft"]), toastBg)],
        [`${theme} .toast-icon error`, dangerInk, compositeOver(parseColor(vars["--danger-soft"]), toastBg)],
        [`${theme} .toast-icon warning`, warnIconColor, compositeOver(warnSoft, toastBg)],
      ];

      for (const [label, fg, background] of nonTextChecks) {
        const ratio = contrastRatio(fg, background);
        assert.ok(ratio >= 3.0, `${label} contrast ${ratio.toFixed(2)}:1 is below 3.0:1`);
      }
    }
  });

  it("satisfies >= 4.5:1 contrast for overlay warning/error buttons and theme-aware visited links", () => {
    const white = parseColor("#ffffff");
    const black = parseColor("#000000");

    const warnBg = parseColor(extractProp(extractBlock(overlayCss, '.xms-btn[data-state="warning"]'), "background"));
    const errBg = parseColor(extractProp(extractBlock(overlayCss, '.xms-btn[data-state="error"]'), "background"));

    assert.ok(contrastRatio(white, compositeOver(warnBg, white)) >= 4.5, "warning overlay button over white");
    assert.ok(contrastRatio(white, compositeOver(warnBg, black)) >= 4.5, "warning overlay button over black");
    assert.ok(contrastRatio(white, compositeOver(errBg, white)) >= 4.5, "error overlay button over white");
    assert.ok(contrastRatio(white, compositeOver(errBg, black)) >= 4.5, "error overlay button over black");

    const visitedDefault = parseColor(
      extractProp(extractBlock(overlayCss, 'html[data-xms-visited="true"] a[href^="http"]:visited'), "color")
    );
    const visitedLight = parseColor(
      extractProp(
        extractBlock(overlayCss, 'html[data-xms-visited="true"][data-xms-theme="light"] a[href^="http"]:visited'),
        "color"
      )
    );

    assert.ok(contrastRatio(visitedDefault, parseColor("#000000")) >= 4.5, "visited link in dark theme");
    assert.ok(contrastRatio(visitedDefault, parseColor("#15202b")) >= 4.5, "visited link in dim theme");
    assert.ok(contrastRatio(visitedLight, parseColor("#ffffff")) >= 4.5, "visited link in light theme");
  });

  it("allows multi-line wrapping and reflow for toasts and Settings modal tabs (WCAG 2.2 SC 1.4.10 & 1.4.4)", () => {
    const toastRowBlock = extractBlock(shadowCss, ".toast-row");
    assert.equal(extractProp(toastRowBlock, "align-items"), "flex-start");
    assert.equal(extractProp(toastRowBlock, "flex-wrap"), "wrap");

    const toastTitleBlock = extractBlock(shadowCss, ".toast-title");
    assert.equal(extractProp(toastTitleBlock, "white-space"), "normal");
    assert.equal(extractProp(toastTitleBlock, "overflow-wrap"), "anywhere");
    assert.equal(extractProp(toastTitleBlock, "line-height"), "1.35");
    assert.doesNotMatch(toastTitleBlock, /white-space\s*:\s*nowrap/i);
    assert.doesNotMatch(toastTitleBlock, /text-overflow\s*:\s*ellipsis/i);
    assert.doesNotMatch(toastTitleBlock, /overflow\s*:\s*hidden/i);

    const tabsBlock = extractBlock(shadowCss, ".tabs");
    assert.equal(extractProp(tabsBlock, "display"), "flex");
    assert.equal(extractProp(tabsBlock, "flex-wrap"), "wrap");
    assert.match(extractProp(tabsBlock, "border-bottom"), /var\(--border\)/);
    assert.doesNotMatch(tabsBlock, /grid-template-columns/i);
    assert.doesNotMatch(tabsBlock, /overflow-x\s*:\s*auto/i);

    const tabBlock = extractBlock(shadowCss, ".tab");
    assert.equal(extractProp(tabBlock, "position"), "relative");
    assert.equal(extractProp(tabBlock, "flex"), "1 1 auto");
    assert.equal(extractProp(tabBlock, "min-width"), "0");
    assert.equal(extractProp(tabBlock, "white-space"), "normal");
    assert.equal(extractProp(tabBlock, "overflow-wrap"), "break-word");
    assert.equal(extractProp(tabBlock, "line-height"), "1.3");
    assert.doesNotMatch(tabBlock, /white-space\s*:\s*nowrap/i);
    assert.doesNotMatch(tabBlock, /text-overflow\s*:\s*ellipsis/i);
  });

  it("satisfies WCAG 2.2 SC 1.4.3 (>= 4.5:1) for .xms-btn badge text over white media in always, touch auto, and downloading states", () => {
    const white = parseColor("#ffffff");
    const black = parseColor("#000000");

    const btnBlock = extractBlock(overlayCss, ".xms-btn");
    const badgeColor = parseColor(extractProp(extractBlock(overlayCss, ".xms-btn-badge"), "color"));
    const restingBg = parseColor(extractProp(btnBlock, "background"));
    const alwaysOpacity = Number(extractProp(extractBlock(overlayCss, 'html[data-xms-visibility="always"] .xms-btn'), "opacity"));
    const touchAutoOpacity = Number(extractProp(extractBlock(overlayCss, 'html[data-xms-visibility="auto"] .xms-btn'), "opacity"));
    const downloadingBg = parseColor(extractProp(extractBlock(overlayCss, ".xms-btn::before"), "background"));

    assert.equal(alwaysOpacity, 1, "always visibility mode should keep .xms-btn at opacity: 1");
    assert.equal(touchAutoOpacity, 1, "touch auto visibility mode should keep .xms-btn at opacity: 1");

    const applyOpacityOverWhite = (color: RGBA, opacity: number): RGBA =>
      compositeOver([color[0], color[1], color[2], opacity], white);

    const restingOverWhite = compositeOver(restingBg, white);
    const alwaysBg = applyOpacityOverWhite(restingOverWhite, alwaysOpacity);
    const alwaysFg = applyOpacityOverWhite(badgeColor, alwaysOpacity);
    assert.ok(
      contrastRatio(alwaysFg, alwaysBg) >= 4.5,
      `always mode .xms-btn over white contrast ${contrastRatio(alwaysFg, alwaysBg).toFixed(2)}:1 is below 4.5:1`
    );

    const touchAutoBg = applyOpacityOverWhite(restingOverWhite, touchAutoOpacity);
    const touchAutoFg = applyOpacityOverWhite(badgeColor, touchAutoOpacity);
    assert.ok(
      contrastRatio(touchAutoFg, touchAutoBg) >= 4.5,
      `touch auto .xms-btn over white contrast ${contrastRatio(touchAutoFg, touchAutoBg).toFixed(2)}:1 is below 4.5:1`
    );

    const downloadingOverWhite = compositeOver(downloadingBg, restingOverWhite);
    const downloadingOverBlack = compositeOver(downloadingBg, compositeOver(restingBg, black));
    assert.ok(
      contrastRatio(badgeColor, downloadingOverWhite) >= 4.5,
      `downloading .xms-btn over white contrast ${contrastRatio(badgeColor, downloadingOverWhite).toFixed(2)}:1 is below 4.5:1`
    );
    assert.ok(
      contrastRatio(badgeColor, downloadingOverBlack) >= 4.5,
      `downloading .xms-btn over black contrast ${contrastRatio(badgeColor, downloadingOverBlack).toFixed(2)}:1 is below 4.5:1`
    );
  });

  it("satisfies WCAG 2.2 SC 1.4.11 & SC 2.4.7 (>= 3.0:1) for .corner-cell active and focus rings over .pos-preview-stage across all themes", () => {
    const stageBg = extractProp(extractBlock(shadowCss, ".pos-preview-stage"), "background");
    const radialMatch = stageBg.match(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([\d.]+)\s*\)/i);
    const hexStops = [...stageBg.matchAll(/#[0-9a-f]{6}/gi)].map((m) => parseColor(m[0]));
    assert.ok(hexStops.length > 0, "Expected linear-gradient hex stops in .pos-preview-stage");

    const lightestBaseStop = hexStops.reduce((brightest, stop) =>
      relativeLuminance(stop) > relativeLuminance(brightest) ? stop : brightest
    );
    const brightestStageColor = radialMatch
      ? compositeOver([255, 255, 255, Number(radialMatch[1])], lightestBaseStop)
      : lightestBaseStop;

    const pressedBlock = extractBlock(shadowCss, '.corner-cell[aria-pressed="true"]');
    const focusBlock = extractBlock(shadowCss, ".corner-cell:focus-visible");
    assert.match(extractProp(pressedBlock, "box-shadow"), /var\(--stage-ring\)/);
    assert.doesNotMatch(pressedBlock, /var\(--accent-ink\)/);
    assert.equal(extractProp(focusBlock, "outline"), "2px solid var(--stage-ring)");
    assert.doesNotMatch(focusBlock, /var\(--accent-ink\)/);

    for (const theme of ["dark", "dim", "light"] as const) {
      const stageRing = parseColor(themeVars[theme]["--stage-ring"]);
      const ratio = contrastRatio(stageRing, brightestStageColor);
      assert.ok(
        ratio >= 3.0,
        `${theme} .corner-cell --stage-ring over brightest .pos-preview-stage contrast ${ratio.toFixed(2)}:1 is below 3.0:1`
      );
    }
  });

  it("satisfies WCAG 2.2 SC 1.4.11 (>= 3.0:1) for checked .switch-track over .toggle-row:hover and against the thumb across all themes", () => {
    const white = parseColor("#ffffff");
    const checkedBlock = extractBlock(shadowCss, ".switch input:checked + .switch-track");
    assert.equal(extractProp(checkedBlock, "background"), "var(--switch-checked-bg)");

    for (const theme of ["dark", "dim", "light"] as const) {
      const vars = themeVars[theme];
      const switchBg = parseColor(vars["--switch-checked-bg"]);
      const surfaceHover = parseColor(vars["--surface-hover"]);
      const bg = parseColor(vars["--bg"]);

      const vsHover = contrastRatio(switchBg, surfaceHover);
      const vsBg = contrastRatio(switchBg, bg);
      const vsThumb = contrastRatio(white, switchBg);

      assert.ok(vsHover >= 3.0, `${theme} checked .switch-track over .toggle-row:hover (${vsHover.toFixed(2)}:1) is below 3.0:1`);
      assert.ok(vsBg >= 3.0, `${theme} checked .switch-track over --bg (${vsBg.toFixed(2)}:1) is below 3.0:1`);
      assert.ok(vsThumb >= 3.0, `${theme} checked .switch-track vs #ffffff thumb (${vsThumb.toFixed(2)}:1) is below 3.0:1`);
    }
  });

  it("preserves focus outlines on select and input[type=\"text\"] with shared :focus-visible ring", () => {
    const inputBlock = extractBlock(shadowCss, 'select,\ninput[type="text"]');
    assert.doesNotMatch(
      inputBlock,
      /(?:^|[;\s])outline\s*:\s*(?:none|0)\b/i,
      'select and input[type="text"] must not strip focus outline (WCAG F78)'
    );

    const focusVisibleBlock = extractBlock(shadowCss, 'select:focus-visible,\ninput[type="text"]:focus-visible');
    assert.equal(extractProp(focusVisibleBlock, "outline"), "2px solid var(--accent-ink)");
    assert.equal(extractProp(focusVisibleBlock, "outline-offset"), "2px");

    for (const theme of ["dark", "dim", "light"] as const) {
      const vars = themeVars[theme];
      const accentInk = parseColor(vars["--accent-ink"]);
      const inputBg = parseColor(theme === "light" ? "#ffffff" : vars["--input-bg"]);
      const bg = parseColor(vars["--bg"]);
      const surface = parseColor(vars["--surface"]);

      assert.ok(contrastRatio(accentInk, bg) >= 3.0, `${theme} input focus ring vs --bg`);
      assert.ok(contrastRatio(accentInk, surface) >= 3.0, `${theme} input focus ring vs --surface`);
      assert.ok(contrastRatio(accentInk, inputBg) >= 3.0, `${theme} input focus ring vs input background`);
    }
  });
});

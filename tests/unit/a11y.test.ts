import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DEFAULT_SETTINGS, normalizeLightboxShortcut } from "../../src/constants.ts";
import { isEditableEventTarget, matchesLightboxShortcut } from "../../src/dom-engine.ts";

function makeKeyEvent(overrides: Partial<KeyboardEvent> & { path?: EventTarget[] } = {}) {
  const { path, ...rest } = overrides;
  return {
    key: "s",
    code: "KeyS",
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    target: null as EventTarget | null,
    composedPath: () => path ?? [],
    ...rest,
  };
}

describe("accessibility shortcut & editable target guards", () => {
  it("normalizes lightboxShortcut values with safe fallback", () => {
    assert.equal(DEFAULT_SETTINGS.lightboxShortcut, "s");
    assert.equal(normalizeLightboxShortcut("off"), "off");
    assert.equal(normalizeLightboxShortcut("alt+shift+s"), "alt+shift+s");
    assert.equal(normalizeLightboxShortcut("ctrl+shift+s"), "ctrl+shift+s");
    assert.equal(normalizeLightboxShortcut("invalid"), "s");
    assert.equal(normalizeLightboxShortcut(null, "off"), "off");
  });

  it("matches configured lightbox shortcut modes accurately", () => {
    const bareS = makeKeyEvent({ key: "s", code: "KeyS" });
    const altShiftS = makeKeyEvent({ key: "S", code: "KeyS", altKey: true, shiftKey: true });
    const macAltShiftS = makeKeyEvent({ key: "Í", code: "KeyS", altKey: true, shiftKey: true });
    const ctrlShiftS = makeKeyEvent({ key: "S", code: "KeyS", ctrlKey: true, shiftKey: true });

    assert.equal(matchesLightboxShortcut(bareS, "s"), true);
    assert.equal(matchesLightboxShortcut(altShiftS, "s"), false);
    assert.equal(matchesLightboxShortcut(bareS, "off"), false);
    assert.equal(matchesLightboxShortcut(altShiftS, "off"), false);

    assert.equal(matchesLightboxShortcut(bareS, "alt+shift+s"), false);
    assert.equal(matchesLightboxShortcut(altShiftS, "alt+shift+s"), true);
    assert.equal(matchesLightboxShortcut(macAltShiftS, "alt+shift+s"), true);
    assert.equal(matchesLightboxShortcut(ctrlShiftS, "alt+shift+s"), false);

    assert.equal(matchesLightboxShortcut(bareS, "ctrl+shift+s"), false);
    assert.equal(matchesLightboxShortcut(ctrlShiftS, "ctrl+shift+s"), true);
    assert.equal(matchesLightboxShortcut(altShiftS, "ctrl+shift+s"), false);
  });

  it("detects editable targets inside Shadow DOM via composedPath()", () => {
    const shadowHost = { tagName: "DIV", isContentEditable: false } as unknown as EventTarget;
    const shadowInput = { tagName: "INPUT", isContentEditable: false } as unknown as EventTarget;
    const shadowTextarea = { tagName: "TEXTAREA", isContentEditable: false } as unknown as EventTarget;
    const shadowSelect = { tagName: "SELECT", isContentEditable: false } as unknown as EventTarget;
    const contentEditableDiv = {
      tagName: "DIV",
      isContentEditable: true,
    } as unknown as EventTarget;
    const ariaTextbox = {
      tagName: "DIV",
      isContentEditable: false,
      getAttribute: (name: string) => (name === "role" ? "textbox" : null),
    } as unknown as EventTarget;
    const plainButton = { tagName: "BUTTON", isContentEditable: false } as unknown as EventTarget;

    // Retargeted event where ev.target is the shadow host, but composedPath starts at the Shadow DOM <input>
    assert.equal(
      isEditableEventTarget(makeKeyEvent({ target: shadowHost, path: [shadowInput, shadowHost] })),
      true
    );
    assert.equal(
      isEditableEventTarget(makeKeyEvent({ target: shadowHost, path: [shadowTextarea, shadowHost] })),
      true
    );
    assert.equal(
      isEditableEventTarget(makeKeyEvent({ target: shadowHost, path: [shadowSelect, shadowHost] })),
      true
    );
    assert.equal(
      isEditableEventTarget(makeKeyEvent({ target: shadowHost, path: [contentEditableDiv, shadowHost] })),
      true
    );
    assert.equal(
      isEditableEventTarget(makeKeyEvent({ target: shadowHost, path: [ariaTextbox, shadowHost] })),
      true
    );
    assert.equal(
      isEditableEventTarget(makeKeyEvent({ target: plainButton, path: [plainButton] })),
      false
    );
  });
});

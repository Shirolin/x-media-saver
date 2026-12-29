import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "node:test";

import { DEFAULT_SETTINGS, normalizeLightboxShortcut } from "../../src/constants.ts";
import { isEditableEventTarget, matchesLightboxShortcut } from "../../src/dom-engine.ts";
import { getShadowStyles } from "../../src/styles.ts";
import { UiController, type UiCallbacks } from "../../src/ui.ts";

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

class MockToastElement {
  tagName: string;
  className = "";
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: MockToastElement[] = [];
  parentElement: MockToastElement | null = null;
  textContent = "";
  type = "";
  classList = {
    classes: new Set<string>(),
    add(...names: string[]) {
      for (const n of names) this.classes.add(n);
    },
  };
  private _innerHTML = "";

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get innerHTML() {
    return this._innerHTML;
  }
  set innerHTML(val: string) {
    this._innerHTML = val;
    if (val === "") {
      for (const child of this.children) child.parentElement = null;
      this.children = [];
    }
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  appendChild(child: MockToastElement) {
    if (child.parentElement) child.remove();
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }
  addEventListener() {
    // no-op for unit test
  }
}

function createStubCallbacks(): UiCallbacks {
  return {
    getSettings: () => ({ ...DEFAULT_SETTINGS }),
    updateSettings: () => {},
    resetSettings: () => {},
    getHistoryStats: () => ({ images: 0, videos: 0, tweets: 0, total: 0 }),
    getDiagnostics: () => ({
      version: "1.2.0",
      manager: "test",
      storageBackend: "localStorage",
      hasGmXhr: false,
      hasGmDownload: false,
      hasClipboard: false,
      interceptorActive: false,
      interceptedResponses: 0,
      cachedTweets: 0,
      capturedQueryIds: [],
      resolvedTheme: "dark",
    }),
    onExportHistory: () => {},
    onImportHistory: async () => {},
    onClearHistory: async () => {},
  };
}

describe("modal toast live-region routing & WCAG 2.2 SC 4.1.3", () => {
  const origDocument = globalThis.document;

  afterEach(() => {
    if (origDocument === undefined) {
      delete (globalThis as { document?: Document }).document;
    } else {
      globalThis.document = origDocument;
    }
  });

  function createToastHarness() {
    (globalThis as unknown as { document: { createElement: (tag: string) => MockToastElement } }).document = {
      createElement: (tag: string) => new MockToastElement(tag),
    };
    const ui = new UiController(createStubCallbacks());
    const toastStack = new MockToastElement("div");
    const modalToastRegion = new MockToastElement("div");
    const internal = ui as unknown as {
      toastStack: MockToastElement;
      modalToastRegion: MockToastElement;
      isOpen: boolean;
    };
    internal.toastStack = toastStack;
    internal.modalToastRegion = modalToastRegion;
    internal.isOpen = true;
    return { ui, internal, toastStack, modalToastRegion };
  }

  it("routes inModal toasts into modalToastRegion while open and sets role='alert' only on error toasts", () => {
    const { ui, toastStack, modalToastRegion } = createToastHarness();

    // Success toast in modal
    ui.showToast({ id: "hist-export", kind: "success", title: "Exported", inModal: true, durationMs: 60_000 });
    assert.equal(modalToastRegion.children.length, 1);
    assert.equal(toastStack.children.length, 0);
    assert.equal(modalToastRegion.children[0].dataset.kind, "success");
    assert.equal(modalToastRegion.children[0].getAttribute("role"), null);

    // Error toast in modal replaces previous modal toast and gets role="alert"
    ui.showToast({ id: "hist-err", kind: "error", title: "Invalid file", inModal: true, durationMs: 60_000 });
    assert.equal(modalToastRegion.children.length, 1);
    assert.equal(toastStack.children.length, 0);
    assert.equal(modalToastRegion.children[0].dataset.kind, "error");
    assert.equal(modalToastRegion.children[0].getAttribute("role"), "alert");

    // Updating the same toast id from error to info removes role="alert"
    ui.showToast({ id: "hist-err", kind: "info", title: "Cleared", inModal: true, durationMs: 60_000 });
    assert.equal(modalToastRegion.children.length, 1);
    assert.equal(modalToastRegion.children[0].dataset.kind, "info");
    assert.equal(modalToastRegion.children[0].getAttribute("role"), null);

    // Background toast without inModal renders in toastStack without displacing modal toast
    ui.showToast({ id: "bg-dl", kind: "success", title: "Saved", durationMs: 60_000 });
    assert.equal(modalToastRegion.children.length, 1);
    assert.equal(toastStack.children.length, 1);

    ui.dismissToast("hist-err");
    ui.dismissToast("bg-dl");
  });

  it("falls back to toastStack when inModal toast fires after the modal has closed", () => {
    const { ui, internal, toastStack, modalToastRegion } = createToastHarness();
    internal.isOpen = false;

    ui.showToast({ id: "hist-import", kind: "success", title: "Imported", inModal: true, durationMs: 60_000 });
    assert.equal(modalToastRegion.children.length, 0);
    assert.equal(toastStack.children.length, 1);
    assert.equal(toastStack.children[0].getAttribute("role"), null);

    ui.showToast({ id: "hist-err", kind: "error", title: "Invalid file", inModal: true, durationMs: 60_000 });
    assert.equal(modalToastRegion.children.length, 0);
    assert.equal(toastStack.children.length, 1);
    assert.equal(toastStack.children[0].getAttribute("role"), "alert");

    ui.dismissToast("hist-err");
  });

  it("keeps .modal-toast-region:empty in the accessibility tree without display: none", () => {
    const css = getShadowStyles();
    const match = css.match(/\.modal-toast-region:empty\s*\{([^}]*)\}/);
    assert.ok(match, "Expected .modal-toast-region:empty rule in shadow styles");
    const block = match[1];
    assert.equal(/display\s*:\s*none/.test(block), false, ".modal-toast-region:empty must not use display: none");
    assert.match(block, /height\s*:\s*0\b/);
    assert.match(block, /padding\s*:\s*0\b/);
    assert.match(block, /border-top-width\s*:\s*0\b/);
    assert.match(block, /overflow\s*:\s*hidden\b/);
  });

  it("passes inModal: true on all five History tab showToast calls in src/main.ts", () => {
    const mainSrc = readFileSync(new URL("../../src/main.ts", import.meta.url), "utf8");
    for (const id of ["hist-export", "hist-import", "hist-merge", "hist-err", "hist-clear"]) {
      const re = new RegExp(`showToast\\(\\{[^}]*id:\\s*"${id}"[^}]*inModal:\\s*true[^}]*\\}\\)`, "s");
      assert.match(mainSrc, re, `Expected showToast for ${id} in src/main.ts to pass inModal: true`);
    }
  });
});

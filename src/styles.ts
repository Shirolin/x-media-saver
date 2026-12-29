export function getOverlayStyles(): string {
  return `
/* === X Media Saver — Scoped Overlay & Live Enhancement Styles === */
:root {
  --xms-btn-size: 34px;
  --xms-btn-offset-x: 10px;
  --xms-btn-offset-y: 10px;
  --xms-accent: #1d9bf0;
  --xms-success: #00ba7c;
  --xms-success-bright: #5ce1b6;
  --xms-warn: #f59e0b;
  --xms-error: #f4212e;
}

html[data-xms-size="compact"] {
  --xms-btn-size: 28px;
}

[data-xms-anchor-parent="true"] {
  position: relative;
}

.xms-anchor-overlay {
  position: absolute;
  pointer-events: none;
  z-index: 30;
  margin: 0;
  padding: 0;
  border: 0;
}

.xms-anchor-overlay > .xms-btn {
  pointer-events: auto;
}

.xms-btn {
  all: initial;
  box-sizing: border-box;
  position: absolute;
  z-index: 30;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--xms-btn-size);
  height: var(--xms-btn-size);
  padding: 0;
  border-radius: 9999px;
  overflow: hidden;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #ffffff;
  background: rgba(0, 0, 0, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.32);
  box-shadow:
    0 2px 10px rgba(0, 0, 0, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(14px) saturate(1.25);
  -webkit-backdrop-filter: blur(14px) saturate(1.25);
  opacity: 0;
  transform: scale(0.94);
  transition:
    opacity 160ms cubic-bezier(0.2, 0.8, 0.2, 1),
    transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1),
    background-color 160ms ease,
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.xms-btn.xms-has-badge {
  padding: 0 9px 0 7px;
  gap: 4px;
}

/* Corner + inset driven live by html[data-xms-corner] and --xms-btn-offset-* */
html[data-xms-corner="top-right"] .xms-btn,
.xms-btn {
  top: var(--xms-btn-offset-y);
  right: var(--xms-btn-offset-x);
  left: auto;
  bottom: auto;
}

html[data-xms-corner="top-left"] .xms-btn {
  top: var(--xms-btn-offset-y);
  left: var(--xms-btn-offset-x);
  right: auto;
  bottom: auto;
}

html[data-xms-corner="bottom-right"] .xms-btn {
  bottom: var(--xms-btn-offset-y);
  right: var(--xms-btn-offset-x);
  top: auto;
  left: auto;
}

html[data-xms-corner="bottom-left"] .xms-btn {
  bottom: var(--xms-btn-offset-y);
  left: var(--xms-btn-offset-x);
  top: auto;
  right: auto;
}

/* Reveal rules */
article:hover .xms-btn,
li:hover .xms-btn,
[data-xms-wrapper="true"]:hover > .xms-btn,
[data-xms-wrapper="true"]:hover > .xms-anchor-overlay > .xms-btn,
[data-href*="/status/"]:hover .xms-btn,
.xms-btn:hover,
.xms-btn:focus-visible {
  opacity: 1;
  transform: scale(1);
}

.xms-btn:focus-visible {
  outline: 2px solid var(--xms-accent);
  outline-offset: 2px;
}

.xms-btn:hover {
  background: rgba(0, 0, 0, 0.78);
  border-color: rgba(29, 155, 240, 0.85);
  box-shadow:
    0 4px 16px rgba(0, 0, 0, 0.4),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

.xms-btn:active {
  transform: scale(0.92);
}

/* Always-visible mode */
html[data-xms-visibility="always"] .xms-btn {
  opacity: 1;
  transform: scale(1);
}

/* Touch / coarse pointer auto-visibility */
@media (hover: none), (pointer: coarse) {
  html[data-xms-visibility="auto"] .xms-btn {
    opacity: 1;
    transform: scale(1);
  }
}

/* Keep active/completed/error states visible */
.xms-btn[data-state="queued"],
.xms-btn[data-state="downloading"],
.xms-btn[data-state="saved-now"],
.xms-btn[data-state="warning"],
.xms-btn[data-state="error"] {
  opacity: 1;
  transform: scale(1);
}

.xms-btn[data-state="warning"] {
  background: rgba(154, 76, 0, 0.96);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn[data-state="error"] {
  background: rgba(201, 24, 37, 0.96);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn[data-state="saved-now"] {
  border-color: rgba(92, 225, 182, 0.55);
}

.xms-btn[data-state="saved-now"] .xms-btn-icon {
  color: var(--xms-success-bright);
}

.xms-btn-icon {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 17px;
  height: 17px;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

html[data-xms-size="compact"] .xms-btn-icon {
  width: 14px;
  height: 14px;
}

.xms-btn-icon svg {
  width: 100%;
  height: 100%;
  display: block;
}

.xms-btn-badge {
  position: relative;
  z-index: 1;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
  color: #ffffff;
  display: inline-block;
}

html[data-xms-badges="false"] .xms-btn-badge {
  display: none;
}
html[data-xms-badges="false"] .xms-btn.xms-has-badge {
  padding: 0;
  gap: 0;
}

/* Progress fill follows the pill, not a circle */
.xms-btn::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: rgba(11, 92, 168, 0.92);
  transform: scaleX(var(--xms-progress, 0));
  transform-origin: left center;
  pointer-events: none;
  opacity: 0;
  z-index: 0;
  transition: transform 120ms linear, opacity 120ms ease;
}

.xms-btn[data-state="downloading"]::before,
.xms-btn[data-state="queued"]::before {
  opacity: 1;
}

.xms-btn[data-state="queued"]::before {
  transform: none;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(11, 92, 168, 0.68) 50%,
    transparent 100%
  );
  background-size: 220% 100%;
  animation: xms-fill-sweep 1.1s ease-in-out infinite;
}

@keyframes xms-fill-sweep {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: -120% 0;
  }
}

/* Outer button must not add UA padding; the cloned pill's px-3 is the gap. */
.xms-save-all-btn {
  cursor: pointer;
}

.xms-save-all-btn.x-engagement-button {
  appearance: none;
  -webkit-appearance: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
}

.xms-save-all-icon {
  display: flex;
  width: 1.25rem;
  height: 1.25rem;
}

.xms-save-all-btn:not(.x-engagement-button) {
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.625rem 0.75rem;
  margin: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  user-select: none;
}

.xms-save-all-btn:not(.x-engagement-button) svg,
.xms-save-all-icon svg {
  width: 1.25rem;
  height: 1.25rem;
  display: block;
}

.xms-save-all-btn:hover,
.xms-save-all-btn[data-state="downloading"] {
  color: var(--xms-accent);
}

html[data-xms-save-all="false"] .xms-save-all-btn {
  display: none !important;
}

/* Optional live enhancement: Highlight visited external links */
html[data-xms-visited="true"] a[href^="http"]:visited {
  color: #f59e0b !important;
}

html[data-xms-visited="true"][data-xms-theme="light"] a[href^="http"]:visited {
  color: #9a4c00 !important;
}

/* Optional live enhancement: Expand multimedia carousel into 2-column grid */
html[data-xms-carousel-grid="true"] [role="article"] [data-testid="ScrollSnap-List"] {
  display: grid !important;
  grid-template-columns: repeat(2, 1fr) !important;
  grid-auto-flow: row !important;
  grid-auto-rows: minmax(180px, auto) !important;
  gap: 3px !important;
}

html[data-xms-carousel-grid="true"] [role="article"] [data-testid="ScrollSnap-List"] > *:first-child:nth-last-child(odd):not(:nth-last-child(3)) {
  grid-column: 1 / -1;
}

html[data-xms-carousel-grid="true"] [role="article"] [data-testid="ScrollSnap-prevButtonWrapper"],
html[data-xms-carousel-grid="true"] [role="article"] [data-testid="ScrollSnap-nextButtonWrapper"] {
  display: none !important;
}

@media (prefers-reduced-motion: reduce) {
  .xms-btn,
  .xms-btn::before,
  .xms-save-all-btn {
    transition: none !important;
    animation: none !important;
  }
}
`;
}

export function getShadowStyles(): string {
  return `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", Helvetica, Arial, sans-serif;
  font-size: 14px;
  line-height: 1.45;
  color: var(--text);
}

*, *::before, *::after {
  box-sizing: border-box;
}

[hidden] {
  display: none !important;
}

.root {
  --accent-fill: #0f6fc5;
  --accent-fill-hover: #0b5ca8;
  --accent-soft: rgba(29, 155, 240, 0.12);
  --switch-checked-bg: #0f6fc5;
  --stage-ring: #ffffff;
  --stage-ring-halo: rgba(13, 24, 34, 0.72);
  --success-soft: rgba(0, 186, 124, 0.15);
  --warn: #ffd400;
  --danger-fill: #c91825;
  --danger-soft: rgba(244, 33, 46, 0.12);
  --radius-sm: 12px;
  --radius-md: 16px;
  --radius-lg: 16px;
}

.root[data-theme="dark"] {
  --bg: #000000;
  --surface: #16181c;
  --surface-hover: #1e2024;
  --border: rgb(47, 51, 54);
  --border-strong: rgb(62, 65, 68);
  --border-control: #71767b;
  --text: #e7e9ea;
  --muted: #8b9197;
  --accent-ink: #3ea6ff;
  --danger-ink: #ff6b74;
  --success-ink: #00ba7c;
  --backdrop: rgba(0, 0, 0, 0.6);
  --shadow: 0 12px 40px rgba(0, 0, 0, 0.55);
  --input-bg: #16181c;
}

.root[data-theme="dim"] {
  --bg: #15202b;
  --surface: #192734;
  --surface-hover: #22303c;
  --border: #38444d;
  --border-strong: #536471;
  --border-control: #7a8b99;
  --text: #f7f9f9;
  --muted: #96a4b3;
  --accent-ink: #4db5ff;
  --switch-checked-bg: #167bd6;
  --danger-ink: #ff757e;
  --success-ink: #00ba7c;
  --backdrop: rgba(21, 32, 43, 0.62);
  --shadow: 0 12px 40px rgba(0, 0, 0, 0.42);
  --input-bg: #192734;
}

.root[data-theme="light"] {
  --bg: #ffffff;
  --surface: #f7f9f9;
  --surface-hover: #eff3f4;
  --border: #eff3f4;
  --border-strong: #cfd9de;
  --border-control: #768491;
  --text: #0f1419;
  --muted: #536471;
  --accent-ink: #0b63a8;
  --danger-ink: #b91522;
  --success-ink: #007a52;
  --backdrop: rgba(15, 20, 25, 0.3);
  --shadow: 0 12px 40px rgba(15, 20, 25, 0.16);
  --input-bg: #f7f9f9;
}

/* Floating launcher (X-style circular compose sibling) */
.fab {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483000;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 9999px;
  border: 1px solid var(--border-control);
  background: var(--bg);
  color: var(--text);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.22);
  cursor: pointer;
  font-size: 13px;
  font-weight: 700;
  transition: transform 150ms ease, border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease;
}

.fab.hidden {
  display: none;
}

.fab:hover {
  transform: scale(1.04);
  border-color: var(--accent-ink);
  background: var(--surface-hover);
}

.fab:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.fab-icon {
  width: 17px;
  height: 17px;
  display: inline-flex;
  color: var(--accent-ink);
}

.fab-icon svg {
  width: 100%;
  height: 100%;
}

.fab-badge {
  display: none;
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 9999px;
  background: var(--accent-fill);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--bg);
}

.fab-badge.active {
  display: inline-flex;
}

.toast-stack {
  position: fixed;
  left: 50%;
  bottom: 32px;
  z-index: 2147483001;
  display: flex;
  justify-content: center;
  width: max-content;
  max-width: min(360px, calc(100vw - 32px));
  transform: translateX(-50%);
  pointer-events: none;
}

.toast {
  pointer-events: auto;
  max-width: 100%;
  padding: 10px 18px 10px 12px;
  border: 0;
  border-radius: 16px;
  background: #1e2024;
  color: #e7e9ea;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  animation: toast-in 160ms ease-out;
}

.root[data-theme="dim"] .toast {
  background: #1e2732;
  color: #f7f9f9;
}

.root[data-theme="light"] .toast {
  background: #ffffff;
  color: #0f1419;
  box-shadow: 0 4px 18px rgba(15, 20, 25, 0.16);
}

@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.toast-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.toast-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.toast-icon svg {
  width: 14px;
  height: 14px;
  display: block;
}

.toast[data-kind="success"] .toast-icon {
  background: var(--success-soft);
  color: var(--success-ink);
}

.toast[data-kind="error"] .toast-icon {
  background: var(--danger-soft);
  color: var(--danger-ink);
}

.toast[data-kind="warning"] .toast-icon {
  background: rgba(245, 158, 11, 0.16);
  color: #f59e0b;
}

.toast[data-kind="info"] .toast-icon {
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.root[data-theme="light"] .toast[data-kind="warning"] .toast-icon {
  color: #b45309;
}

.toast-icon-progress {
  background: transparent;
}

.toast-icon-progress::after {
  content: "";
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--accent-soft);
  border-top-color: var(--accent-ink);
  animation: xms-spin 0.9s linear infinite;
}

@keyframes xms-spin {
  to {
    transform: rotate(360deg);
  }
}

.toast-title {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 400;
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.toast-retry {
  all: unset;
  cursor: pointer;
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 700;
  line-height: 16px;
  color: var(--accent-ink);
}

.toast-retry:hover {
  text-decoration: underline;
}

.toast-retry:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
  border-radius: 4px;
}

.toast-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: inherit;
  opacity: 0.72;
  cursor: pointer;
  flex-shrink: 0;
  transition: opacity 120ms ease, background-color 120ms ease;
}

.toast-close:hover {
  opacity: 1;
  background: rgba(255, 255, 255, 0.12);
}

.root[data-theme="light"] .toast-close:hover {
  background: rgba(15, 20, 25, 0.08);
}

.toast-close:focus-visible {
  opacity: 1;
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.toast-close svg {
  width: 14px;
  height: 14px;
  display: block;
}

.modal-toast-region {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 16px;
  border-top: 1px solid var(--border);
  background: var(--surface);
}

.modal-toast-region:empty {
  height: 0;
  padding: 0;
  border-top-width: 0;
  overflow: hidden;
}

.modal-toast-region .toast {
  width: 100%;
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  box-shadow: none;
  background: var(--bg);
  color: var(--text);
}

/* Modal Backdrop & Shell */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483002;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  background: var(--backdrop);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.modal-backdrop.open {
  display: flex;
}

.modal {
  width: min(600px, 100%);
  max-height: min(86vh, 780px);
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  box-shadow: var(--shadow);
  overflow: hidden;
  animation: modal-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes modal-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}

.header-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-title {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.2;
}

.modal-product {
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1.5;
  color: var(--muted);
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 9999px;
  border: 0;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.icon-btn:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.icon-btn:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: -2px;
}

.icon-btn svg {
  width: 18px;
  height: 18px;
}

/* Tabs */
.tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0;
  padding: 0;
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
  scrollbar-width: none;
}

.tabs::-webkit-scrollbar {
  display: none;
}

.tab {
  position: relative;
  padding: 14px 8px 13px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  text-align: center;
  transition: color 120ms ease, background-color 120ms ease;
}

.tab:hover {
  color: var(--text);
  background: var(--surface-hover);
}

.tab:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: -3px;
  border-radius: 10px;
  z-index: 1;
}

.tab[aria-selected="true"] {
  color: var(--text);
  font-weight: 700;
}

.tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  left: 12%;
  right: 12%;
  bottom: 0;
  height: 4px;
  border-radius: 9999px 9999px 0 0;
  background: var(--accent-ink);
}

/* Panel Body */
.modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}

.tab-panel {
  display: none;
  flex-direction: column;
  gap: 18px;
}

.tab-panel.active {
  display: flex;
}

.section-heading {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--muted);
  margin: 8px 0 -6px;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 540px) {
  .field-grid {
    grid-template-columns: 1fr;
  }
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}

.field-hint {
  font-size: 12px;
  line-height: 1.4;
  color: var(--muted);
}

.position-row {
  display: flex;
  align-items: stretch;
  gap: 16px;
}

.offset-sliders {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
  min-width: 0;
}

.pos-preview {
  position: relative;
  width: 168px;
  height: 104px;
  flex-shrink: 0;
}

.pos-preview-stage {
  position: absolute;
  inset: 0;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border);
  background:
    radial-gradient(120% 90% at 22% 12%, rgba(255, 255, 255, 0.24), transparent 52%),
    linear-gradient(160deg, #38698a 0%, #1c3a54 46%, #0d1822 100%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.06),
    inset 0 -22px 36px rgba(0, 0, 0, 0.32);
  pointer-events: none;
}

.pos-preview-stage::before {
  content: "";
  position: absolute;
  inset: 0;
  background:
    linear-gradient(to right, transparent 49.6%, rgba(255, 255, 255, 0.12) 50%, transparent 50.4%),
    linear-gradient(to bottom, transparent 49.6%, rgba(255, 255, 255, 0.12) 50%, transparent 50.4%);
}

.pos-preview-btn {
  position: absolute;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 9999px;
  color: #fff;
  background: rgba(0, 0, 0, 0.62);
  border: 1px solid rgba(255, 255, 255, 0.42);
  box-shadow:
    0 2px 8px rgba(0, 0, 0, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.pos-preview-btn svg {
  width: 11px;
  height: 11px;
}

.pos-preview[data-preview-corner="top-right"] .pos-preview-btn {
  top: calc(var(--preview-oy) * 0.42px);
  right: calc(var(--preview-ox) * 0.42px);
  left: auto;
  bottom: auto;
}

.pos-preview[data-preview-corner="top-left"] .pos-preview-btn {
  top: calc(var(--preview-oy) * 0.42px);
  left: calc(var(--preview-ox) * 0.42px);
  right: auto;
  bottom: auto;
}

.pos-preview[data-preview-corner="bottom-right"] .pos-preview-btn {
  bottom: calc(var(--preview-oy) * 0.42px);
  right: calc(var(--preview-ox) * 0.42px);
  top: auto;
  left: auto;
}

.pos-preview[data-preview-corner="bottom-left"] .pos-preview-btn {
  bottom: calc(var(--preview-oy) * 0.42px);
  left: calc(var(--preview-ox) * 0.42px);
  top: auto;
  right: auto;
}

.corner-picker {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0;
  width: auto;
  height: auto;
  border: 0;
  border-radius: 12px;
  overflow: hidden;
  background: transparent;
  z-index: 2;
}

.corner-cell {
  position: relative;
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  transition: background-color 120ms ease, box-shadow 120ms ease;
}

.corner-cell:hover {
  background: rgba(255, 255, 255, 0.08);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
}

.corner-cell[aria-pressed="true"] {
  background: radial-gradient(circle at 50% 50%, rgba(29, 155, 240, 0.34), rgba(29, 155, 240, 0.12) 72%);
  box-shadow:
    inset 0 0 0 2px var(--stage-ring),
    inset 0 0 0 4px var(--stage-ring-halo),
    inset 0 0 22px rgba(29, 155, 240, 0.22);
}

.corner-cell:focus-visible {
  outline: 2px solid var(--stage-ring);
  outline-offset: -2px;
  box-shadow: inset 0 0 0 4px var(--stage-ring-halo);
  z-index: 1;
}

@media (max-width: 540px) {
  .position-row {
    flex-direction: column;
    align-items: flex-start;
  }
}

select,
input[type="text"] {
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid var(--border-control);
  background: var(--input-bg);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  text-overflow: ellipsis;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

select:hover,
input[type="text"]:hover {
  border-color: var(--muted);
}

select:focus,
input[type="text"]:focus {
  border-color: var(--accent-ink);
  box-shadow: 0 0 0 2px var(--accent-soft);
}

select:focus-visible,
input[type="text"]:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.root[data-theme="light"] select,
.root[data-theme="light"] input[type="text"] {
  background: #ffffff;
}

.toggle-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--bg);
  overflow: hidden;
}

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  cursor: pointer;
  border-bottom: 1px solid var(--border);
  transition: background-color 120ms ease;
}

.toggle-row:last-child {
  border-bottom: 0;
}

.toggle-row:hover {
  background: var(--surface-hover);
}

.toggle-text {
  font-size: 15px;
  font-weight: 400;
  color: var(--text);
  line-height: 1.3;
}

.switch {
  position: relative;
  width: 40px;
  height: 22px;
  flex-shrink: 0;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
  position: absolute;
}

.switch-track {
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  background: var(--border-control);
  transition: background-color 150ms ease;
}

.switch-track::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
  transition: transform 150ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.switch input:checked + .switch-track {
  background: var(--switch-checked-bg);
}

.switch input:checked + .switch-track::after {
  transform: translateX(18px);
}

.switch input:focus-visible + .switch-track {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

/* Chips & Presets */
.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 9999px;
  border: 1px solid var(--border-control);
  background: transparent;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
}

.chip:hover {
  border-color: var(--accent-ink);
  color: var(--accent-ink);
}

.chip:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.chip.active {
  background: var(--accent-soft);
  border-color: var(--accent-ink);
  color: var(--accent-ink);
  font-weight: 600;
}

.chip.active::before {
  content: "";
  width: 4px;
  height: 8px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(40deg) translateY(-1px);
  flex-shrink: 0;
}

.token-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  border-style: dashed;
  font-size: 12px;
  padding: 5px 10px;
}

.token-label {
  font-weight: 600;
}

.token-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--muted);
}

.preview-box {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  color: var(--accent-ink);
  word-break: break-all;
}

/* Range slider */
.range-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.range-row input[type="range"] {
  flex: 1;
  height: 6px;
  accent-color: var(--accent-fill);
  background: linear-gradient(
    90deg,
    var(--accent-fill) 0,
    var(--accent-fill) var(--range-pct, 0%),
    var(--border-control) var(--range-pct, 0%),
    var(--border-control) 100%
  );
  border-radius: 9999px;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}

.range-row input[type="range"]:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 6px;
}

.range-row input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--accent-fill);
  border: 2px solid #ffffff;
  box-shadow:
    0 0 0 3px var(--accent-soft),
    0 1px 4px rgba(0, 0, 0, 0.3);
  cursor: pointer;
}

.range-val {
  min-width: 28px;
  text-align: center;
  font-weight: 700;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--accent-ink);
}

/* Stats & Diagnostics */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: linear-gradient(180deg, var(--surface), var(--bg));
}

.stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  flex-shrink: 0;
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.stat-icon svg {
  width: 18px;
  height: 18px;
  display: block;
}

.stat-card[data-kind="videos"] .stat-icon {
  background: var(--success-soft);
  color: var(--success-ink);
}

@media (max-width: 540px) {
  .stat-card {
    padding: 11px 12px;
    gap: 10px;
  }

  .stat-icon {
    width: 28px;
    height: 28px;
    border-radius: 9px;
  }

  .stat-icon svg {
    width: 15px;
    height: 15px;
  }
}

.stat-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.stat-label {
  font-size: 12px;
  line-height: 1.3;
  color: var(--muted);
}

.stat-value {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
  color: var(--text);
}

.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 9999px;
  border: 1px solid var(--border-control);
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}

.btn:hover {
  background: var(--surface-hover);
  border-color: var(--accent-ink);
}

.btn:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: 2px;
}

.btn-primary {
  background: var(--accent-fill);
  border-color: var(--accent-fill);
  color: #ffffff;
}

.btn-primary:hover {
  background: var(--accent-fill-hover);
  border-color: var(--accent-fill-hover);
  color: #ffffff;
}

.btn-danger {
  color: var(--danger-ink);
  border-color: var(--danger-ink);
  background: var(--danger-soft);
}

.btn-danger:hover {
  background: var(--danger-fill);
  border-color: var(--danger-fill);
  color: #ffffff;
}

.diag-table {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface);
  overflow: hidden;
}

.diag-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
}

.diag-row:last-child {
  border-bottom: 0;
}

.diag-key {
  color: var(--muted);
}

.diag-val {
  font-weight: 600;
  color: var(--text);
  text-align: right;
  word-break: break-word;
}

.diag-ok {
  color: var(--success-ink);
}

.fold {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--bg);
  overflow: hidden;
}

.fold > summary {
  cursor: pointer;
  padding: 12px 16px;
  font-size: 13px;
  font-weight: 700;
  color: var(--muted);
  list-style: none;
}

.fold > summary::-webkit-details-marker {
  display: none;
}

.fold > summary:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: -2px;
  border-radius: 16px;
}

.fold > summary::after {
  content: "";
  float: right;
  width: 7px;
  height: 7px;
  margin-top: 5px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(45deg);
}

.fold[open] > summary {
  color: var(--text);
  border-bottom: 1px solid var(--border);
}

.fold[open] > summary::after {
  margin-top: 8px;
  transform: rotate(-135deg);
}

.fold-body {
  padding: 12px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.callout {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 13px;
  line-height: 1.4;
  color: var(--text);
}

.shortcut-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
}

.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--text);
}

.shortcut-keys {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background: var(--bg);
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  color: var(--text);
}

/* Modal Footer */
.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px 12px;
  border-top: 1px solid var(--border);
  background: var(--bg);
}

.modal-footer .btn {
  height: auto;
  min-height: 34px;
  max-width: 70%;
  white-space: normal;
  line-height: 1.25;
  padding: 6px 12px;
  text-align: center;
}

.footer-hint {
  font-size: 13px;
  color: var(--muted);
}

@media (prefers-reduced-motion: reduce) {
  .modal, .toast, .fab, .switch-track::after, .toast-icon-progress::after {
    animation: none !important;
    transition: none !important;
  }
}
`;
}

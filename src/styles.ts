export function getOverlayStyles(): string {
  return `
/* === X Media Saver — Scoped Overlay & Live Enhancement Styles === */
:root {
  --xms-btn-size: 34px;
  --xms-btn-offset-x: 10px;
  --xms-btn-offset-y: 10px;
  --xms-accent: #1d9bf0;
  --xms-success: #00ba7c;
  --xms-warn: #f59e0b;
  --xms-error: #f4212e;
}

html[data-xms-size="compact"] {
  --xms-btn-size: 28px;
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
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  color: #ffffff;
  background: rgba(0, 0, 0, 0.58);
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

/* Always-subtle visibility mode */
html[data-xms-visibility="always"] .xms-btn {
  opacity: 0.78;
  transform: scale(1);
}

/* Touch / coarse pointer auto-visibility */
@media (hover: none), (pointer: coarse) {
  html[data-xms-visibility="auto"] .xms-btn {
    opacity: 0.88;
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

.xms-btn[data-state="saved-before"] {
  background: rgba(29, 155, 240, 0.86);
  border-color: rgba(255, 255, 255, 0.35);
}

.xms-btn[data-state="saved-now"] {
  background: rgba(0, 186, 124, 0.92);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn[data-state="warning"] {
  background: rgba(245, 158, 11, 0.92);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn[data-state="error"] {
  background: rgba(244, 33, 46, 0.92);
  border-color: rgba(255, 255, 255, 0.4);
}

.xms-btn-icon {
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

/* Circular SVG progress ring */
.xms-ring {
  position: absolute;
  inset: -2px;
  width: calc(100% + 4px);
  height: calc(100% + 4px);
  pointer-events: none;
  opacity: 0;
  transform: rotate(-90deg);
  transition: opacity 120ms ease;
}

.xms-btn[data-state="downloading"] .xms-ring,
.xms-btn[data-state="queued"] .xms-ring {
  opacity: 1;
}

.xms-ring-track {
  fill: none;
  stroke: rgba(255, 255, 255, 0.2);
  stroke-width: 2.5;
}

.xms-ring-fill {
  fill: none;
  stroke: var(--xms-accent);
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-dasharray: 94.25;
  stroke-dashoffset: var(--xms-ring-offset, 94.25);
  transition: stroke-dashoffset 120ms linear;
}

.xms-btn[data-state="queued"] .xms-ring-fill {
  stroke-dashoffset: 68;
  animation: xms-spin 1s linear infinite;
  transform-origin: center;
}

@keyframes xms-spin {
  to {
    transform: rotate(360deg);
  }
}

/* Same 20×20 slot as bookmark/share. Count is a corner glyph, not extra width. */
.xms-save-all-btn {
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  margin: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  user-select: none;
  flex: none;
  vertical-align: middle;
  position: relative;
}

.xms-save-all-icon {
  position: relative;
  display: block;
  width: 20px;
  height: 20px;
}

.xms-save-all-icon::before {
  content: "";
  position: absolute;
  inset: -7px;
  border-radius: 9999px;
  background: transparent;
  pointer-events: none;
}

.xms-save-all-btn svg {
  width: 20px;
  height: 20px;
  display: block;
}

.xms-save-all-count {
  position: absolute;
  right: -1px;
  bottom: -1px;
  z-index: 1;
  box-sizing: border-box;
  min-width: 10px;
  height: 10px;
  padding: 0 2px;
  border-radius: 999px;
  font-size: 8px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 10px;
  text-align: center;
  color: inherit;
  background: currentColor;
  -webkit-text-fill-color: #fff;
  pointer-events: none;
}

.xms-save-all-btn[data-digits="2"] .xms-save-all-count {
  font-size: 7px;
  min-width: 12px;
}

.xms-save-all-btn:hover {
  color: var(--xms-accent);
}

.xms-save-all-btn:hover .xms-save-all-icon::before {
  background: rgba(29, 155, 240, 0.1);
}

.xms-save-all-btn:focus {
  outline: none;
}

.xms-save-all-btn:focus-visible .xms-save-all-icon::before {
  background: rgba(29, 155, 240, 0.1);
}

.xms-save-all-btn[data-state="downloading"] {
  color: var(--xms-accent);
}

.xms-save-all-btn[data-state="saved-now"] {
  color: var(--xms-success);
}

html[data-xms-save-all="false"] .xms-save-all-btn {
  display: none !important;
}

/* Optional live enhancement: Highlight visited external links */
html[data-xms-visited="true"] a[href^="http"]:visited {
  color: #f59e0b !important;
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
  .xms-ring,
  .xms-ring-fill,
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

.root {
  --accent: #1d9bf0;
  --accent-hover: #1a8cd8;
  --accent-soft: rgba(29, 155, 240, 0.12);
  --success: #00ba7c;
  --success-soft: rgba(0, 186, 124, 0.15);
  --warn: #ffd400;
  --danger: #f4212e;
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
  --text: #e7e9ea;
  --muted: #71767b;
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
  --text: #f7f9f9;
  --muted: #8b98a5;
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
  --text: #0f1419;
  --muted: #536471;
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
  border: 1px solid var(--border);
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

.fab-label {
  display: none;
}

.fab:hover {
  transform: scale(1.04);
  border-color: var(--accent);
  background: var(--surface-hover);
}

.fab:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.fab-icon {
  width: 17px;
  height: 17px;
  display: inline-flex;
  color: var(--accent);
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
  background: var(--accent);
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

/* Toast Stack */
.toast-stack {
  position: fixed;
  right: 16px;
  bottom: 68px;
  z-index: 2147483001;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(320px, calc(100vw - 32px));
  pointer-events: none;
}

.toast {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 14px 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  background: var(--bg);
  color: var(--text);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
  animation: toast-in 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.toast[data-kind="success"] { border-left-color: var(--success); }
.toast[data-kind="warning"] { border-left-color: var(--warn); }
.toast[data-kind="error"] { border-left-color: var(--danger); }

@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.toast-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.toast-title {
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}

.toast-dot {
  display: none;
}

.toast-detail {
  font-size: 12px;
  color: var(--muted);
  word-break: break-all;
}

.toast-bar {
  height: 3px;
  border-radius: 9999px;
  background: var(--surface-hover);
  overflow: hidden;
  margin-top: 4px;
}

.toast-bar-fill {
  height: 100%;
  background: var(--accent);
  transition: width 140ms linear;
}

.toast-retry {
  all: unset;
  cursor: pointer;
  padding: 3px 9px;
  border-radius: 9999px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-soft);
}
.toast-retry:hover {
  background: var(--accent);
  color: #fff;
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

.header-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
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

.version-pill {
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
  padding: 0;
  background: none;
}

.modal-subtitle {
  display: none;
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
  background: var(--accent);
}

/* Panel Body */
.modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}

.tab-panel {
  display: none;
  flex-direction: column;
  gap: 16px;
}

.tab-panel.active {
  display: flex;
}

.section-heading {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
  margin: 4px 0 -4px;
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

.corner-picker {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  width: 120px;
  height: 88px;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  background: var(--border);
}

.corner-cell {
  position: relative;
  border: 0;
  padding: 0;
  background: var(--surface);
  cursor: pointer;
  transition: background-color 120ms ease;
}

.corner-cell:hover {
  background: var(--surface-hover);
}

.corner-cell[aria-pressed="true"] {
  background: rgba(29, 155, 240, 0.28);
}

.corner-cell:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
  z-index: 1;
}

.corner-dot {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--muted);
}

.corner-cell[aria-pressed="true"] .corner-dot {
  background: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.corner-cell[data-corner="top-left"] .corner-dot { top: 8px; left: 8px; }
.corner-cell[data-corner="top-right"] .corner-dot { top: 8px; right: 8px; }
.corner-cell[data-corner="bottom-left"] .corner-dot { bottom: 8px; left: 8px; }
.corner-cell[data-corner="bottom-right"] .corner-dot { bottom: 8px; right: 8px; }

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
  border: 1px solid var(--border);
  background: var(--input-bg);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  outline: none;
  text-overflow: ellipsis;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

select:hover,
input[type="text"]:hover {
  border-color: var(--border-strong);
}

select:focus,
input[type="text"]:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-soft);
}

.root[data-theme="light"] select,
.root[data-theme="light"] input[type="text"] {
  background: #ffffff;
  border-color: #cfd9de;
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
  background: #71767b;
  transition: background-color 150ms ease;
}

.root[data-theme="light"] .switch-track {
  background: #cfd9de;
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
  background: var(--accent);
}

.switch input:checked + .switch-track::after {
  transform: translateX(18px);
}

.switch input:focus-visible + .switch-track {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* Chips & Presets */
.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  padding: 6px 12px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease;
}

.chip:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.chip.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
  font-weight: 600;
}

.token-chip {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  padding: 4px 8px;
}

.preview-box {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  color: var(--accent);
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
  accent-color: var(--accent);
  background: var(--border-strong);
  border-radius: 9999px;
  -webkit-appearance: none;
  appearance: none;
}

.range-row input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--accent);
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1px rgba(29, 155, 240, 0.35);
  cursor: pointer;
}

.range-val {
  min-width: 28px;
  text-align: center;
  font-weight: 700;
  font-size: 13px;
  color: var(--accent);
}

/* Stats & Diagnostics */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.stat-card {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.stat-label {
  font-size: 12px;
  color: var(--muted);
}

.stat-value {
  font-size: 18px;
  font-weight: 700;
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
  border: 1px solid var(--border-strong);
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
  border-color: var(--accent);
}

.btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
}

.btn-primary:hover {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
  color: #ffffff;
}

.btn-danger {
  color: var(--danger);
  border-color: rgba(244, 33, 46, 0.35);
  background: var(--danger-soft);
}

.btn-danger:hover {
  background: var(--danger);
  border-color: var(--danger);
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
  color: var(--success);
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

.btn-text {
  all: unset;
  cursor: pointer;
  font-size: 14px;
  font-weight: 700;
  color: var(--accent);
  padding: 8px 4px;
  border-radius: 8px;
}

.btn-text:hover {
  text-decoration: underline;
}

.footer-hint {
  font-size: 13px;
  color: var(--muted);
}

@media (prefers-reduced-motion: reduce) {
  .modal, .toast, .fab, .switch-track::after {
    animation: none !important;
    transition: none !important;
  }
}
`;
}

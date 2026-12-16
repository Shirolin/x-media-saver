import {
  APP_VERSION,
  BUTTON_OFFSET_MAX,
  BUTTON_OFFSET_MIN,
  DEFAULT_SETTINGS,
  FILENAME_PRESETS,
  ICONS,
  TEMPLATE_TOKEN_DEFS,
} from "./constants.ts";
import { renderFilename } from "./filename.ts";
import { resolveLocale, t, type MessageKey } from "./i18n.ts";
import { getShadowStyles } from "./styles.ts";
import type {
  ButtonCorner,
  HistoryStats,
  ResolvedLocale,
  ResolvedTheme,
  RuntimeDiagnostics,
  ToastMessage,
  UserSettings,
} from "./types.ts";

export interface UiCallbacks {
  getSettings: () => UserSettings;
  updateSettings: (patch: Partial<UserSettings>) => void;
  resetSettings: () => void;
  getHistoryStats: () => HistoryStats;
  getDiagnostics: () => RuntimeDiagnostics;
  onExportHistory: () => void;
  onImportHistory: (file: File, mode: "replace" | "merge") => Promise<void>;
  onClearHistory: () => Promise<void>;
}

export class UiController {
  private readonly callbacks: UiCallbacks;
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private rootEl: HTMLElement | null = null;
  private modalBackdrop: HTMLElement | null = null;
  private fabBtn: HTMLButtonElement | null = null;
  private fabBadge: HTMLElement | null = null;
  private toastStack: HTMLElement | null = null;
  private activeTab = "general";
  private isOpen = false;
  private confirmClearPending = false;
  private confirmResetPending = false;
  private confirmReplacePending = false;
  private theme: ResolvedTheme = "dark";
  private locale: ResolvedLocale = "zh-CN";
  private toasts = new Map<string, { el: HTMLElement; timer: ReturnType<typeof setTimeout> | null }>();

  constructor(callbacks: UiCallbacks) {
    this.callbacks = callbacks;
  }

  mount(initialTheme: ResolvedTheme): void {
    if (this.host) return;
    this.theme = initialTheme;
    this.locale = resolveLocale(this.callbacks.getSettings().locale);

    const host = document.createElement("div");
    host.id = "xms-shadow-host";
    host.style.cssText =
      "position:fixed;top:0;left:0;width:0;height:0;margin:0;padding:0;border:0;overflow:visible;pointer-events:none;z-index:2147483000;";
    const shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = getShadowStyles();
    shadow.appendChild(style);

    const root = document.createElement("div");
    root.className = "root";
    root.dataset.theme = this.theme;
    shadow.appendChild(root);

    const fab = document.createElement("button");
    fab.type = "button";
    fab.className = "fab";
    fab.style.pointerEvents = "auto";
    fab.setAttribute("aria-label", this.msg("menuOpenSettings"));
    fab.innerHTML = `<span class="fab-icon">${ICONS.settings}</span><span class="fab-badge">0</span>`;
    fab.addEventListener("click", () => this.openModal());
    root.appendChild(fab);

    const toastStack = document.createElement("div");
    toastStack.className = "toast-stack";
    toastStack.setAttribute("role", "status");
    toastStack.setAttribute("aria-live", "polite");
    root.appendChild(toastStack);

    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.style.pointerEvents = "auto";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) this.closeModal();
    });
    backdrop.addEventListener("keydown", (e) => {
      if (e.key !== "Tab" || !this.isOpen) return;
      const focusables = Array.from(
        backdrop.querySelectorAll<HTMLElement>(
          'button:not([disabled]), select:not([disabled]), input:not([disabled]):not([type="hidden"]), summary, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = (this.shadow?.activeElement as HTMLElement | null) || null;
      if (e.shiftKey) {
        if (!active || active === first || !focusables.includes(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !focusables.includes(active)) {
        e.preventDefault();
        first.focus();
      }
    });
    root.appendChild(backdrop);

    document.documentElement.appendChild(host);

    this.host = host;
    this.shadow = shadow;
    this.rootEl = root;
    this.modalBackdrop = backdrop;
    this.fabBtn = fab;
    this.fabBadge = fab.querySelector(".fab-badge");
    this.toastStack = toastStack;

    this.syncFabVisibility();

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.isOpen) {
        e.preventDefault();
        this.closeModal();
      } else if (e.altKey && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        this.toggleModal();
      }
    });
  }

  private msg(key: MessageKey): string {
    return t(this.locale, key);
  }

  setTheme(theme: ResolvedTheme): void {
    this.theme = theme;
    if (this.rootEl) {
      this.rootEl.dataset.theme = theme;
    }
  }

  refreshLocale(): void {
    this.locale = resolveLocale(this.callbacks.getSettings().locale);
    if (this.fabBtn) {
      this.fabBtn.setAttribute("aria-label", this.msg("menuOpenSettings"));
    }
    if (this.isOpen) {
      this.renderModalContent();
    }
  }

  syncFabVisibility(): void {
    if (!this.fabBtn) return;
    const show = this.callbacks.getSettings().showFloatingTrigger;
    this.fabBtn.classList.toggle("hidden", !show);
  }

  setQueueCount(totalBusy: number): void {
    if (!this.fabBadge) return;
    this.fabBadge.textContent = String(totalBusy);
    this.fabBadge.classList.toggle("active", totalBusy > 0);
  }

  toggleModal(): void {
    if (this.isOpen) {
      this.closeModal();
    } else {
      this.openModal();
    }
  }

  openModal(): void {
    if (!this.modalBackdrop) return;
    this.isOpen = true;
    this.confirmClearPending = false;
    this.confirmResetPending = false;
    this.confirmReplacePending = false;
    this.locale = resolveLocale(this.callbacks.getSettings().locale);
    this.renderModalContent();
    this.modalBackdrop.classList.add("open");
    const focusTarget =
      this.modalBackdrop.querySelector<HTMLElement>('.tab[aria-selected="true"]') ||
      this.modalBackdrop.querySelector<HTMLElement>(".icon-btn");
    focusTarget?.focus();
  }

  closeModal(): void {
    if (!this.modalBackdrop) return;
    const wasOpen = this.isOpen;
    this.isOpen = false;
    this.confirmClearPending = false;
    this.confirmResetPending = false;
    this.confirmReplacePending = false;
    this.modalBackdrop.classList.remove("open");
    if (wasOpen && this.fabBtn && !this.fabBtn.classList.contains("hidden")) {
      this.fabBtn.focus();
    }
  }

  showToast(toast: ToastMessage): void {
    if (!this.toastStack) return;

    for (const id of [...this.toasts.keys()]) {
      if (id !== toast.id) this.dismissToast(id);
    }

    const existing = this.toasts.get(toast.id);
    if (existing) {
      if (existing.timer) clearTimeout(existing.timer);
      this.updateToastEl(existing.el, toast);
      existing.timer = this.scheduleToastDismiss(toast);
      return;
    }

    const el = document.createElement("div");
    el.className = "toast";
    this.updateToastEl(el, toast);
    this.toastStack.appendChild(el);

    const timer = this.scheduleToastDismiss(toast);
    this.toasts.set(toast.id, { el, timer });
  }

  dismissToast(id: string): void {
    const entry = this.toasts.get(id);
    if (!entry) return;
    if (entry.timer) clearTimeout(entry.timer);
    entry.el.remove();
    this.toasts.delete(id);
  }

  private scheduleToastDismiss(toast: ToastMessage): ReturnType<typeof setTimeout> | null {
    if (toast.kind === "progress") return null;
    const ms = toast.durationMs ?? (toast.kind === "error" ? 5500 : 2800);
    return setTimeout(() => this.dismissToast(toast.id), ms);
  }

  private updateToastEl(el: HTMLElement, toast: ToastMessage): void {
    el.dataset.kind = toast.kind;
    el.innerHTML = "";

    const row = document.createElement("div");
    row.className = "toast-row";

    const icon = document.createElement("span");
    icon.className = "toast-icon";
    icon.setAttribute("aria-hidden", "true");
    if (toast.kind === "progress") {
      icon.classList.add("toast-icon-progress");
    } else if (toast.kind === "success") {
      icon.innerHTML = ICONS.check;
    } else if (toast.kind === "warning") {
      icon.innerHTML = ICONS.warning;
    } else if (toast.kind === "error") {
      icon.innerHTML = ICONS.error;
    } else {
      icon.innerHTML = ICONS.info;
    }
    row.appendChild(icon);

    const title = document.createElement("div");
    title.className = "toast-title";
    title.textContent = toast.title;
    row.appendChild(title);

    if (toast.retry) {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "toast-retry";
      retryBtn.textContent = toast.actionLabel || this.msg("retry");
      retryBtn.addEventListener("click", () => {
        this.dismissToast(toast.id);
        toast.retry?.();
      });
      row.appendChild(retryBtn);
    }

    el.appendChild(row);
  }

  private renderModalContent(): void {
    if (!this.modalBackdrop) return;
    const s = this.callbacks.getSettings();
    const stats = this.callbacks.getHistoryStats();
    const diag = this.callbacks.getDiagnostics();

    const tabs = [
      { id: "general", label: this.msg("tabGeneral") },
      { id: "download", label: this.msg("tabDownload") },
      { id: "filename", label: this.msg("tabFilename") },
      { id: "history", label: this.msg("tabHistory") },
    ];

    this.modalBackdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="${this.escapeAttr(this.msg("settingsTitle"))}">
        <div class="modal-header">
          <div class="header-title-row">
            <h2 class="modal-title">${this.escapeHtml(this.msg("settingsTitle"))}</h2>
            <span class="modal-product">${this.escapeHtml(this.msg("appName"))}</span>
          </div>
          <button type="button" class="icon-btn" data-action="close" aria-label="${this.escapeAttr(this.msg("close"))}">
            ${ICONS.close}
          </button>
        </div>

        <div class="tabs" role="tablist">
          ${tabs
            .map(
              (tab) => `
            <button
              type="button"
              class="tab"
              role="tab"
              id="xms-tab-${tab.id}"
              data-tab="${tab.id}"
              aria-controls="xms-panel-${tab.id}"
              aria-selected="${tab.id === this.activeTab ? "true" : "false"}"
            >${this.escapeHtml(tab.label)}</button>`
            )
            .join("")}
        </div>

        <div class="modal-body">
          ${this.renderAppearancePanel(s)}
          ${this.renderSavePanel(s)}
          ${this.renderFilenamePanel(s)}
          ${this.renderHistoryPanel(s, stats, diag)}
        </div>

        <div class="modal-footer">
          <button type="button" class="btn" data-action="reset">${this.escapeHtml(this.msg("resetDefaults"))}</button>
          <span class="footer-hint">${this.escapeHtml(this.msg("settingsSubtitle"))} · Alt+S</span>
        </div>
      </div>
    `;

    this.bindModalEvents();
  }

  private renderAppearancePanel(s: UserSettings): string {
    const fabHiddenCallout = s.showFloatingTrigger
      ? ""
      : `
        <div class="callout">
          <span>${this.escapeHtml(this.msg("shortcutFabHidden"))}</span>
          <button type="button" class="btn btn-primary" data-action="show-fab">${this.escapeHtml(this.msg("showFabAgain"))}</button>
        </div>`;

    return `
      <div class="tab-panel ${this.activeTab === "general" ? "active" : ""}" id="xms-panel-general" role="tabpanel" aria-labelledby="xms-tab-general" data-panel="general">
        ${fabHiddenCallout}
        <label class="field">
          <span class="field-label">${this.escapeHtml(this.msg("language"))}</span>
          <select data-setting="locale">
            <option value="auto" ${s.locale === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("langAuto"))}</option>
            <option value="en" ${s.locale === "en" ? "selected" : ""}>English</option>
            <option value="zh-CN" ${s.locale === "zh-CN" ? "selected" : ""}>简体中文</option>
            <option value="zh-TW" ${s.locale === "zh-TW" ? "selected" : ""}>繁體中文</option>
            <option value="ja" ${s.locale === "ja" ? "selected" : ""}>日本語</option>
            <option value="ko" ${s.locale === "ko" ? "selected" : ""}>한국어</option>
          </select>
        </label>

        <div class="field">
          <span class="field-label">${this.escapeHtml(this.msg("buttonCorner"))}</span>
          <span class="field-hint">${this.escapeHtml(this.msg("buttonCornerHint"))}</span>
          <div class="position-row">
            ${this.renderPositionPreview(s)}
            <div class="offset-sliders">
              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("buttonOffsetX"))}</span>
                <div class="range-row">
                  <input type="range" min="${BUTTON_OFFSET_MIN}" max="${BUTTON_OFFSET_MAX}" step="1" data-setting="buttonOffsetX" style="--range-pct:${this.rangeFill(s.buttonOffsetX, BUTTON_OFFSET_MIN, BUTTON_OFFSET_MAX)}" value="${s.buttonOffsetX}" />
                  <span class="range-val" data-role="offset-x-val">${s.buttonOffsetX}</span>
                </div>
              </label>
              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("buttonOffsetY"))}</span>
                <div class="range-row">
                  <input type="range" min="${BUTTON_OFFSET_MIN}" max="${BUTTON_OFFSET_MAX}" step="1" data-setting="buttonOffsetY" style="--range-pct:${this.rangeFill(s.buttonOffsetY, BUTTON_OFFSET_MIN, BUTTON_OFFSET_MAX)}" value="${s.buttonOffsetY}" />
                  <span class="range-val" data-role="offset-y-val">${s.buttonOffsetY}</span>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div class="field">
          <span class="field-label">${this.escapeHtml(this.msg("mediaTypesHeading"))}</span>
          <span class="field-hint">${this.escapeHtml(this.msg("mediaTypesHint"))}</span>
          <div class="toggle-list">
            ${this.renderToggle("enablePhotos", this.msg("enablePhotos"), s.enablePhotos)}
            ${this.renderToggle("enableVideos", this.msg("enableVideos"), s.enableVideos)}
            ${this.renderToggle("enableGifs", this.msg("enableGifs"), s.enableGifs)}
            ${this.renderToggle("showSaveAllBar", this.msg("showSaveAllBar"), s.showSaveAllBar)}
          </div>
        </div>

        <details class="fold">
          <summary>${this.escapeHtml(this.msg("appearanceMore"))}</summary>
          <div class="fold-body">
            <div class="field-grid">
              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("theme"))}</span>
                <select data-setting="theme">
                  <option value="auto" ${s.theme === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("themeAuto"))}</option>
                  <option value="light" ${s.theme === "light" ? "selected" : ""}>${this.escapeHtml(this.msg("themeLight"))}</option>
                  <option value="dim" ${s.theme === "dim" ? "selected" : ""}>${this.escapeHtml(this.msg("themeDim"))}</option>
                  <option value="dark" ${s.theme === "dark" ? "selected" : ""}>${this.escapeHtml(this.msg("themeDark"))}</option>
                </select>
              </label>
              <label class="field">
                <span class="field-label">${this.escapeHtml(this.msg("buttonSize"))}</span>
                <select data-setting="buttonSize">
                  <option value="standard" ${s.buttonSize === "standard" ? "selected" : ""}>${this.escapeHtml(this.msg("sizeStandard"))}</option>
                  <option value="compact" ${s.buttonSize === "compact" ? "selected" : ""}>${this.escapeHtml(this.msg("sizeCompact"))}</option>
                </select>
              </label>
            </div>
            <label class="field">
              <span class="field-label">${this.escapeHtml(this.msg("buttonVisibility"))}</span>
              <select data-setting="buttonVisibility">
                <option value="always" ${s.buttonVisibility === "always" ? "selected" : ""}>${this.escapeHtml(this.msg("visAlways"))}</option>
                <option value="auto" ${s.buttonVisibility === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("visAuto"))}</option>
                <option value="hover" ${s.buttonVisibility === "hover" ? "selected" : ""}>${this.escapeHtml(this.msg("visHover"))}</option>
              </select>
            </label>
            <div class="toggle-list">
              ${this.renderToggle("showMediaTypeBadge", this.msg("showMediaTypeBadge"), s.showMediaTypeBadge)}
              ${this.renderToggle("showFloatingTrigger", this.msg("showFloatingTrigger"), s.showFloatingTrigger)}
            </div>
          </div>
        </details>
      </div>
    `;
  }

  private renderSavePanel(s: UserSettings): string {
    return `
      <div class="tab-panel ${this.activeTab === "download" ? "active" : ""}" id="xms-panel-download" role="tabpanel" aria-labelledby="xms-tab-download" data-panel="download">
        <div class="field-grid">
          <label class="field">
            <span class="field-label">${this.escapeHtml(this.msg("imageFormat"))}</span>
            <select data-setting="imageFormat">
              <option value="original" ${s.imageFormat === "original" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtOriginal"))}</option>
              <option value="jpg" ${s.imageFormat === "jpg" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtJpg"))}</option>
              <option value="webp" ${s.imageFormat === "webp" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtWebp"))}</option>
            </select>
            <span class="field-hint">${this.escapeHtml(this.msg("imageFormatHint"))}</span>
          </label>
          <label class="field">
            <span class="field-label">${this.escapeHtml(this.msg("videoQuality"))}</span>
            <select data-setting="videoQuality">
              <option value="highest" ${s.videoQuality === "highest" ? "selected" : ""}>${this.escapeHtml(this.msg("vidHighest"))}</option>
              <option value="balanced" ${s.videoQuality === "balanced" ? "selected" : ""}>${this.escapeHtml(this.msg("vidBalanced"))}</option>
            </select>
          </label>
        </div>

        <label class="field">
          <span class="field-label">${this.escapeHtml(this.msg("maxConcurrency"))}</span>
          <div class="range-row">
            <input type="range" min="1" max="6" step="1" data-setting="maxConcurrency" style="--range-pct:${this.rangeFill(s.maxConcurrency, 1, 6)}" value="${s.maxConcurrency}" />
            <span class="range-val" data-role="concurrency-val">${s.maxConcurrency}</span>
          </div>
        </label>

        <div class="field">
          <span class="field-label">${this.escapeHtml(this.msg("shortcutsHeading"))}</span>
          ${this.renderShortcutList()}
          <div class="toggle-list">
            ${this.renderToggle("shiftClickCopiesUrl", this.msg("shiftClickCopiesUrl"), s.shiftClickCopiesUrl)}
            ${this.renderToggle("rightClickCopiesUrl", this.msg("rightClickCopiesUrl"), s.rightClickCopiesUrl)}
          </div>
        </div>

        <details class="fold">
          <summary>${this.escapeHtml(this.msg("advancedHeading"))}</summary>
          <div class="fold-body">
            <label class="field">
              <span class="field-label">${this.escapeHtml(this.msg("downloadEngine"))}</span>
              <select data-setting="downloadEngine">
                <option value="auto" ${s.downloadEngine === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("engineAuto"))}</option>
                <option value="gm_xhr" ${s.downloadEngine === "gm_xhr" ? "selected" : ""}>${this.escapeHtml(this.msg("engineGmXhr"))}</option>
                <option value="fetch" ${s.downloadEngine === "fetch" ? "selected" : ""}>${this.escapeHtml(this.msg("engineFetch"))}</option>
                <option value="gm_download" ${s.downloadEngine === "gm_download" ? "selected" : ""}>${this.escapeHtml(this.msg("engineGmDownload"))}</option>
              </select>
            </label>
            <div class="toggle-list" data-role="gm-save-as" ${s.downloadEngine !== "gm_download" ? "hidden" : ""}>
              ${this.renderToggle("gmDownloadSaveAs", this.msg("gmDownloadSaveAs"), s.gmDownloadSaveAs)}
            </div>
            <div class="toggle-list">
              ${this.renderToggle("enableSyndicationFallback", this.msg("enableSyndicationFallback"), s.enableSyndicationFallback)}
            </div>
            <div class="section-heading">${this.escapeHtml(this.msg("enhancementsHeading"))}</div>
            <span class="field-hint">${this.escapeHtml(this.msg("enhancementsHint"))}</span>
            <div class="toggle-list">
              ${this.renderToggle("directLinks", this.msg("directLinks"), s.directLinks)}
              ${this.renderToggle("expandCarouselGrid", this.msg("expandCarouselGrid"), s.expandCarouselGrid)}
              ${this.renderToggle("highlightVisitedLinks", this.msg("highlightVisitedLinks"), s.highlightVisitedLinks)}
              ${this.renderToggle("cleanPageTitle", this.msg("cleanPageTitle"), s.cleanPageTitle)}
            </div>
          </div>
        </details>
      </div>
    `;
  }

  private renderFilenamePanel(s: UserSettings): string {
    const previewName = this.computePreviewFilename(s);
    const presetButtons = FILENAME_PRESETS.map((p) => {
      const active = s.filenameTemplate === p.template;
      return `<button type="button" class="chip${active ? " active" : ""}" aria-pressed="${active ? "true" : "false"}" data-preset="${this.escapeAttr(p.template)}">${this.escapeHtml(
        this.msg(p.labelKey as MessageKey)
      )}</button>`;
    }).join("");

    const tokenButtons = TEMPLATE_TOKEN_DEFS.map(
      (def) =>
        `<button type="button" class="chip token-chip" data-token="${def.token}" title="${this.escapeAttr(def.token)}"><span class="token-label">${this.escapeHtml(
          this.msg(def.labelKey)
        )}</span><span class="token-code">${def.token}</span></button>`
    ).join("");

    return `
      <div class="tab-panel ${this.activeTab === "filename" ? "active" : ""}" id="xms-panel-filename" role="tabpanel" aria-labelledby="xms-tab-filename" data-panel="filename">
        <div class="field">
          <span class="field-label">${this.escapeHtml(this.msg("presets"))}</span>
          <div class="chip-row">${presetButtons}</div>
        </div>

        <label class="field">
          <span class="field-label">${this.escapeHtml(this.msg("templateLabel"))}</span>
          <input type="text" data-setting="filenameTemplate" value="${this.escapeAttr(s.filenameTemplate)}" />
          <span class="field-hint">${this.escapeHtml(this.msg("templateHint"))}</span>
        </label>

        <div class="chip-row">${tokenButtons}</div>

        <div class="field">
          <span class="field-label">${this.escapeHtml(this.msg("previewLabel"))}</span>
          <div class="preview-box" data-role="filename-preview">${this.escapeHtml(previewName)}</div>
        </div>

        <label class="field">
          <span class="field-label">${this.escapeHtml(this.msg("dateTimezone"))}</span>
          <select data-setting="dateTimezone">
            <option value="utc" ${s.dateTimezone === "utc" ? "selected" : ""}>${this.escapeHtml(this.msg("tzUtc"))}</option>
            <option value="local" ${s.dateTimezone === "local" ? "selected" : ""}>${this.escapeHtml(this.msg("tzLocal"))}</option>
          </select>
        </label>
      </div>
    `;
  }

  private renderHistoryPanel(s: UserSettings, stats: HistoryStats, diag: RuntimeDiagnostics): string {
    const capabilities: string[] = [];
    if (diag.hasGmXhr) capabilities.push("GM_xhr");
    if (diag.hasGmDownload) capabilities.push("GM_download");
    if (diag.hasClipboard) capabilities.push("GM_clipboard");
    if (capabilities.length === 0) capabilities.push("Web APIs");
    const queryIds =
      diag.capturedQueryIds.length > 0
        ? diag.capturedQueryIds.slice(0, 4).join(", ")
        : this.msg("diagFallbackReady");

    return `
      <div class="tab-panel ${this.activeTab === "history" ? "active" : ""}" id="xms-panel-history" role="tabpanel" aria-labelledby="xms-tab-history" data-panel="history">
        <div class="stats-grid">
          <div class="stat-card" data-kind="images">
            <span class="stat-icon" aria-hidden="true">${ICONS.image}</span>
            <span class="stat-copy">
              <span class="stat-label">${this.escapeHtml(this.msg("statImages"))}</span>
              <span class="stat-value" data-stat="images">${stats.images}</span>
            </span>
          </div>
          <div class="stat-card" data-kind="videos">
            <span class="stat-icon" aria-hidden="true">${ICONS.video}</span>
            <span class="stat-copy">
              <span class="stat-label">${this.escapeHtml(this.msg("statVideos"))}</span>
              <span class="stat-value" data-stat="videos">${stats.videos}</span>
            </span>
          </div>
        </div>

        <label class="field">
          <span class="field-label">${this.escapeHtml(this.msg("historyMode"))}</span>
          <select data-setting="historyMode">
            <option value="media" ${s.historyMode === "media" ? "selected" : ""}>${this.escapeHtml(this.msg("histByMedia"))}</option>
            <option value="tweet" ${s.historyMode === "tweet" ? "selected" : ""}>${this.escapeHtml(this.msg("histByTweet"))}</option>
          </select>
        </label>

        <div class="field">
          <span class="field-label">${this.escapeHtml(this.msg("historyActions"))}</span>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" data-action="export">${this.escapeHtml(this.msg("exportHistory"))}</button>
            <button type="button" class="btn" data-action="import">${this.escapeHtml(this.msg("importHistory"))}</button>
            <button type="button" class="btn" data-action="merge">${this.escapeHtml(this.msg("mergeHistory"))}</button>
            <button type="button" class="btn btn-danger" data-action="clear">${this.escapeHtml(this.msg("clearHistory"))}</button>
          </div>
          <span class="field-hint">${this.escapeHtml(this.msg("historyCompatibleHint"))}</span>
        </div>

        <details class="fold">
          <summary>${this.escapeHtml(this.msg("diagnosticsHeading"))}</summary>
          <div class="fold-body">
            <div class="diag-table">
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagVersion"))}</span>
                <span class="diag-val">v${this.escapeHtml(APP_VERSION)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagManager"))}</span>
                <span class="diag-val">${this.escapeHtml(diag.manager)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("statCachedTweets"))}</span>
                <span class="diag-val">${diag.cachedTweets}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("statStorage"))}</span>
                <span class="diag-val">${this.escapeHtml(diag.storageBackend.toUpperCase())}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagInterceptor"))}</span>
                <span class="diag-val ${diag.interceptorActive ? "diag-ok" : ""}">
                  ${this.escapeHtml(diag.interceptorActive ? this.msg("diagActive") : this.msg("diagInactive"))} (${diag.interceptedResponses})
                </span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagQueryIds"))}</span>
                <span class="diag-val">${this.escapeHtml(queryIds)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key">${this.escapeHtml(this.msg("diagCapabilities"))}</span>
                <span class="diag-val">${this.escapeHtml(capabilities.join(" · "))}</span>
              </div>
            </div>
          </div>
        </details>
      </div>
    `;
  }

  private renderPositionPreview(s: UserSettings): string {
    return `
      <div
        class="pos-preview"
        data-role="pos-preview"
        data-preview-corner="${s.buttonCorner}"
        style="--preview-ox:${s.buttonOffsetX};--preview-oy:${s.buttonOffsetY}"
      >
        <div class="pos-preview-stage" aria-hidden="true">
          <span class="pos-preview-btn">${ICONS.download}</span>
        </div>
        <div class="corner-picker" role="group" aria-label="${this.escapeAttr(this.msg("buttonCorner"))}">
          ${this.renderCornerCell("top-left", s.buttonCorner, this.msg("cornerTopLeft"))}
          ${this.renderCornerCell("top-right", s.buttonCorner, this.msg("cornerTopRight"))}
          ${this.renderCornerCell("bottom-left", s.buttonCorner, this.msg("cornerBottomLeft"))}
          ${this.renderCornerCell("bottom-right", s.buttonCorner, this.msg("cornerBottomRight"))}
        </div>
      </div>
    `;
  }

  private renderShortcutList(): string {
    return `
      <div class="shortcut-list">
        <div class="shortcut-row">
          <span class="shortcut-keys"><kbd>Alt</kbd><kbd>S</kbd></span>
          <span>${this.escapeHtml(this.msg("shortcutSettings"))}</span>
        </div>
        <div class="shortcut-row">
          <span class="shortcut-keys"><kbd>S</kbd></span>
          <span>${this.escapeHtml(this.msg("shortcutLightbox"))}</span>
        </div>
        <div class="shortcut-row">
          <span class="shortcut-keys"><kbd>Shift</kbd><kbd>${this.escapeHtml(this.msg("shortcutClick"))}</kbd></span>
          <span>${this.escapeHtml(this.msg("shortcutShiftClick"))}</span>
        </div>
      </div>
    `;
  }

  private renderToggle(key: keyof UserSettings, label: string, checked: boolean): string {
    return `
      <label class="toggle-row">
        <span class="toggle-text">${this.escapeHtml(label)}</span>
        <span class="switch">
          <input type="checkbox" data-setting="${key}" ${checked ? "checked" : ""} />
          <span class="switch-track"></span>
        </span>
      </label>
    `;
  }

  private renderCornerCell(corner: ButtonCorner, current: ButtonCorner, label: string): string {
    const pressed = corner === current;
    return `<button type="button" class="corner-cell" data-corner="${corner}" aria-pressed="${pressed ? "true" : "false"}" aria-label="${this.escapeAttr(label)}"></button>`;
  }

  private bindModalEvents(): void {
    if (!this.modalBackdrop) return;

    const tabs = Array.from(this.modalBackdrop.querySelectorAll<HTMLButtonElement>(".tab"));
    const activateTab = (tabBtn: HTMLButtonElement) => {
      this.activeTab = tabBtn.dataset.tab || "general";
      this.confirmClearPending = false;
      this.confirmResetPending = false;
      this.confirmReplacePending = false;
      const tabId = this.activeTab;
      this.renderModalContent();
      this.modalBackdrop?.querySelector<HTMLButtonElement>(`.tab[data-tab="${tabId}"]`)?.focus();
    };
    tabs.forEach((tabBtn, index) => {
      tabBtn.tabIndex = tabBtn.getAttribute("aria-selected") === "true" ? 0 : -1;
      tabBtn.addEventListener("click", () => activateTab(tabBtn));
      tabBtn.addEventListener("keydown", (event) => {
        let nextIndex: number | null = null;
        if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = tabs.length - 1;
        if (nextIndex === null) return;
        event.preventDefault();
        activateTab(tabs[nextIndex]);
      });
    });

    this.modalBackdrop.querySelectorAll<HTMLElement>('[data-action="close"]').forEach((el) => {
      el.addEventListener("click", () => this.closeModal());
    });

    this.modalBackdrop.querySelector('[data-action="show-fab"]')?.addEventListener("click", () => {
      this.callbacks.updateSettings({ showFloatingTrigger: true });
      this.syncFabVisibility();
      this.renderModalContent();
    });

    this.modalBackdrop.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
      const resetBtn = this.modalBackdrop?.querySelector<HTMLButtonElement>('[data-action="reset"]');
      if (!this.confirmResetPending) {
        this.confirmResetPending = true;
        if (resetBtn) {
          resetBtn.textContent = this.msg("resetConfirm");
          resetBtn.classList.add("btn-danger");
        }
        return;
      }
      this.confirmResetPending = false;
      const previous = { ...this.callbacks.getSettings() };
      this.callbacks.resetSettings();
      this.renderModalContent();
      this.showToast({
        id: "xms-reset",
        kind: "info",
        title: this.msg("resetDone"),
        actionLabel: this.msg("undo"),
        retry: () => {
          this.callbacks.updateSettings(previous);
          this.renderModalContent();
        },
        durationMs: 8000,
      });
    });

    this.modalBackdrop.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-setting]").forEach((input) => {
      const key = input.dataset.setting as keyof UserSettings;
      const evName = input.type === "text" || input.type === "range" ? "input" : "change";
      input.addEventListener(evName, () => {
        let value: unknown;
        if (input instanceof HTMLInputElement && input.type === "checkbox") {
          value = input.checked;
        } else if (input instanceof HTMLInputElement && input.type === "range") {
          value = Number(input.value);
          input.style.setProperty(
            "--range-pct",
            this.rangeFill(Number(input.value), Number(input.min || 0), Number(input.max || 100))
          );
          const badge = input.parentElement?.querySelector(".range-val");
          if (badge) badge.textContent = String(value);
        } else {
          value = input.value;
        }

        this.callbacks.updateSettings({ [key]: value } as Partial<UserSettings>);

        if (key === "locale") {
          this.refreshLocale();
        } else if (key === "filenameTemplate" || key === "dateTimezone" || key === "imageFormat") {
          this.updateFilenamePreview();
        } else if (key === "showFloatingTrigger") {
          this.syncFabVisibility();
          this.renderModalContent();
        } else if (key === "buttonOffsetX" || key === "buttonOffsetY") {
          this.syncPositionPreview();
        } else if (key === "downloadEngine") {
          const extra = this.modalBackdrop?.querySelector<HTMLElement>('[data-role="gm-save-as"]');
          extra?.toggleAttribute("hidden", value !== "gm_download");
        }
      });
    });

    this.modalBackdrop.querySelectorAll<HTMLButtonElement>("[data-corner]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const corner = btn.dataset.corner as ButtonCorner;
        this.callbacks.updateSettings({ buttonCorner: corner });
        this.modalBackdrop?.querySelectorAll("[data-corner]").forEach((el) => {
          el.setAttribute("aria-pressed", el === btn ? "true" : "false");
        });
        const preview = this.modalBackdrop?.querySelector<HTMLElement>("[data-role='pos-preview']");
        if (preview) preview.dataset.previewCorner = corner;
      });
    });

    this.modalBackdrop.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tmpl = btn.dataset.preset || DEFAULT_SETTINGS.filenameTemplate;
        this.callbacks.updateSettings({ filenameTemplate: tmpl });
        this.renderModalContent();
      });
    });

    this.modalBackdrop.querySelectorAll<HTMLButtonElement>("[data-token]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tok = btn.dataset.token || "";
        const input = this.modalBackdrop?.querySelector<HTMLInputElement>(
          'input[data-setting="filenameTemplate"]'
        );
        if (!input) return;
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? input.value.length;
        const next = input.value.slice(0, start) + tok + input.value.slice(end);
        input.value = next;
        input.focus();
        input.setSelectionRange(start + tok.length, start + tok.length);
        this.callbacks.updateSettings({ filenameTemplate: next });
        this.updateFilenamePreview();
      });
    });

    this.modalBackdrop.querySelector('[data-action="export"]')?.addEventListener("click", () => {
      this.callbacks.onExportHistory();
    });

    this.modalBackdrop.querySelector('[data-action="import"]')?.addEventListener("click", () => {
      const importBtn = this.modalBackdrop?.querySelector<HTMLButtonElement>('[data-action="import"]');
      if (!this.confirmReplacePending) {
        this.confirmReplacePending = true;
        if (importBtn) importBtn.textContent = this.msg("importReplaceConfirm");
        return;
      }
      this.confirmReplacePending = false;
      this.pickJsonFile("replace");
    });

    this.modalBackdrop.querySelector('[data-action="merge"]')?.addEventListener("click", () => {
      this.pickJsonFile("merge");
    });

    const clearBtn = this.modalBackdrop.querySelector<HTMLButtonElement>('[data-action="clear"]');
    clearBtn?.addEventListener("click", async () => {
      if (!this.confirmClearPending) {
        this.confirmClearPending = true;
        clearBtn.textContent = this.msg("clearHistoryConfirm");
        return;
      }
      this.confirmClearPending = false;
      await this.callbacks.onClearHistory();
      this.renderModalContent();
    });
  }

  private syncPositionPreview(): void {
    const preview = this.modalBackdrop?.querySelector<HTMLElement>("[data-role='pos-preview']");
    if (!preview) return;
    const s = this.callbacks.getSettings();
    preview.style.setProperty("--preview-ox", String(s.buttonOffsetX));
    preview.style.setProperty("--preview-oy", String(s.buttonOffsetY));
  }

  private rangeFill(value: number, min: number, max: number): string {
    const ratio = max === min ? 0 : (value - min) / (max - min);
    return `${Math.min(100, Math.max(0, Math.round(ratio * 100)))}%`;
  }

  private pickJsonFile(mode: "replace" | "merge"): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.style.display = "none";
    document.body.appendChild(input);
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return;
      await this.callbacks.onImportHistory(file, mode);
      if (this.isOpen) this.renderModalContent();
    });
    input.click();
  }

  private updateFilenamePreview(): void {
    const s = this.callbacks.getSettings();
    const previewEl = this.modalBackdrop?.querySelector('[data-role="filename-preview"]');
    if (previewEl) {
      previewEl.textContent = this.computePreviewFilename(s);
    }
    this.modalBackdrop?.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
      const active = btn.dataset.preset === s.filenameTemplate;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  private computePreviewFilename(s: UserSettings): string {
    return renderFilename(s.filenameTemplate || DEFAULT_SETTINGS.filenameTemplate, {
      site: "x",
      author: "SpaceX",
      authorName: "SpaceX Official",
      authorId: "2126661000000000001",
      tweetId: "2126661268379426976",
      mediaId: "2126661200000000001",
      mediaName: "HYNrHZ_XUAAtPhd",
      index: 1,
      type: "photo",
      date: "2026-11-28T15:55:00Z",
      timezone: s.dateTimezone,
      ext: s.imageFormat === "webp" ? "webp" : "jpg",
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  private escapeAttr(str: string): string {
    return this.escapeHtml(str).replace(/'/g, "&#39;");
  }
}

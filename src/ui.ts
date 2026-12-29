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
  LightboxShortcut,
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

interface ToastEntry {
  el: HTMLElement;
  toast: ToastMessage;
  timer: ReturnType<typeof setTimeout> | null;
  remainingMs: number | null;
  startedAt: number | null;
  hovered: boolean;
  focused: boolean;
  inModal: boolean;
}

interface InertSnapshot {
  el: HTMLElement;
  hadAttr: boolean;
  prop: boolean;
}

const SKIP_INERT_TAGS = new Set(["HEAD", "SCRIPT", "STYLE", "LINK", "META", "TITLE", "BASE", "NOSCRIPT"]);

export class UiController {
  private readonly callbacks: UiCallbacks;
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private rootEl: HTMLElement | null = null;
  private modalBackdrop: HTMLElement | null = null;
  private modalToastRegion: HTMLElement | null = null;
  private fabBtn: HTMLButtonElement | null = null;
  private fabBadge: HTMLElement | null = null;
  private toastStack: HTMLElement | null = null;
  private modalMounted = false;
  private activeTab = "general";
  private isOpen = false;
  private confirmClearPending = false;
  private confirmResetPending = false;
  private confirmReplacePending = false;
  private theme: ResolvedTheme = "dark";
  private locale: ResolvedLocale = "zh-CN";
  private queueCount = 0;
  private previousActiveElement: HTMLElement | null = null;
  private inertSnapshots: InertSnapshot[] = [];
  private toasts = new Map<string, ToastEntry>();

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
    root.appendChild(backdrop);

    document.documentElement.appendChild(host);

    this.host = host;
    this.shadow = shadow;
    this.rootEl = root;
    this.modalBackdrop = backdrop;
    this.fabBtn = fab;
    this.fabBadge = fab.querySelector(".fab-badge");
    this.toastStack = toastStack;

    this.updateFabAriaLabel();
    this.syncFabVisibility();

    // Document-level Tab focus trap while modal is open
    document.addEventListener(
      "keydown",
      (e) => {
        if (!this.isOpen || e.key !== "Tab") return;
        const focusables = this.getModalFocusables();
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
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
      },
      true
    );

    // Fallback focusin guard for browsers or scripts that move focus outside the modal while open
    document.addEventListener("focusin", (e) => {
      if (!this.isOpen || !this.modalBackdrop) return;
      const path = typeof e.composedPath === "function" ? e.composedPath() : [e.target];
      if (path.includes(this.modalBackdrop)) return;
      const focusables = this.getModalFocusables();
      focusables[0]?.focus();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.isOpen) {
        e.preventDefault();
        this.closeModal();
      } else if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        this.toggleModal();
      }
    });
  }

  private msg(key: MessageKey): string {
    return t(this.locale, key);
  }

  private getModalFocusables(): HTMLElement[] {
    if (!this.modalBackdrop) return [];
    const selector =
      'a[href], button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), summary, [tabindex]:not([tabindex="-1"])';
    return Array.from(this.modalBackdrop.querySelectorAll<HTMLElement>(selector)).filter((el) => {
      if (el.tabIndex < 0 || el.getAttribute("tabindex") === "-1") return false;
      if (el.closest("[hidden], [inert]")) return false;
      const closedDetails = el.closest("details:not([open])");
      if (closedDetails) {
        const directSummary = closedDetails.querySelector(":scope > summary");
        if (!directSummary || !directSummary.contains(el)) return false;
      }
      return el.getClientRects().length > 0;
    });
  }

  private captureActiveElement(): HTMLElement | null {
    const active = document.activeElement as HTMLElement | null;
    if (!active) return null;
    if (active === this.host && this.shadow?.activeElement instanceof HTMLElement) {
      return this.shadow.activeElement;
    }
    return active;
  }

  private applyBackgroundInert(): void {
    this.restoreBackgroundInert();
    const targets: HTMLElement[] = [];

    const hostParent = this.host?.parentElement;
    if (hostParent) {
      for (const child of Array.from(hostParent.children)) {
        if (child === this.host) continue;
        if (!(child instanceof HTMLElement)) continue;
        if (SKIP_INERT_TAGS.has(child.tagName.toUpperCase())) continue;
        targets.push(child);
      }
    }

    if (this.fabBtn) targets.push(this.fabBtn);
    if (this.toastStack) targets.push(this.toastStack);

    for (const el of targets) {
      const inertEl = el as HTMLElement & { inert?: boolean };
      this.inertSnapshots.push({
        el,
        hadAttr: el.hasAttribute("inert"),
        prop: Boolean(inertEl.inert),
      });
      inertEl.inert = true;
      el.setAttribute("inert", "");
    }
  }

  private restoreBackgroundInert(): void {
    for (let i = this.inertSnapshots.length - 1; i >= 0; i--) {
      const snap = this.inertSnapshots[i];
      const inertEl = snap.el as HTMLElement & { inert?: boolean };
      if (!snap.hadAttr) {
        snap.el.removeAttribute("inert");
      } else {
        snap.el.setAttribute("inert", "");
      }
      inertEl.inert = snap.prop;
    }
    this.inertSnapshots = [];
  }

  private updateFabAriaLabel(): void {
    if (!this.fabBtn) return;
    const label =
      this.queueCount > 0
        ? this.msg("fabActiveDownloads").replace("{count}", String(this.queueCount))
        : this.msg("menuOpenSettings");
    this.fabBtn.setAttribute("aria-label", label);
  }

  setTheme(theme: ResolvedTheme): void {
    this.theme = theme;
    if (this.rootEl) {
      this.rootEl.dataset.theme = theme;
    }
  }

  refreshLocale(): void {
    this.locale = resolveLocale(this.callbacks.getSettings().locale);
    this.updateFabAriaLabel();
    if (this.modalMounted) {
      this.syncModalLocale();
      this.syncModalStatsAndDiagnostics();
      this.syncLightboxShortcutDisplay(this.callbacks.getSettings().lightboxShortcut);
      this.syncConfirmButtons();
    }
  }

  syncFabVisibility(): void {
    if (!this.fabBtn) return;
    const show = this.callbacks.getSettings().showFloatingTrigger;
    this.fabBtn.classList.toggle("hidden", !show);
  }

  setQueueCount(totalBusy: number): void {
    this.queueCount = Math.max(0, Math.round(totalBusy));
    if (this.fabBadge) {
      this.fabBadge.textContent = String(this.queueCount);
      this.fabBadge.classList.toggle("active", this.queueCount > 0);
    }
    this.updateFabAriaLabel();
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
    if (!this.isOpen) {
      this.previousActiveElement = this.captureActiveElement();
    }
    this.isOpen = true;
    this.confirmClearPending = false;
    this.confirmResetPending = false;
    this.confirmReplacePending = false;
    this.locale = resolveLocale(this.callbacks.getSettings().locale);
    this.syncModal();
    this.modalBackdrop.classList.add("open");
    this.applyBackgroundInert();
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
    for (const [id, entry] of [...this.toasts.entries()]) {
      if (entry.inModal) this.dismissToast(id);
    }
    this.modalBackdrop.classList.remove("open");
    this.restoreBackgroundInert();

    const opener = this.previousActiveElement;
    this.previousActiveElement = null;
    if (!wasOpen) return;

    const canFocusOpener =
      opener &&
      opener.isConnected &&
      opener !== document.body &&
      opener !== document.documentElement &&
      !(opener === this.fabBtn && this.fabBtn?.classList.contains("hidden"));

    if (canFocusOpener) {
      opener.focus();
    } else if (this.fabBtn && !this.fabBtn.classList.contains("hidden")) {
      this.fabBtn.focus();
    }
  }

  showToast(toast: ToastMessage): void {
    const useModalRegion = Boolean(toast.inModal && this.isOpen && this.modalToastRegion);
    const container = useModalRegion ? this.modalToastRegion : this.toastStack;
    if (!container) return;

    for (const [id, entry] of [...this.toasts.entries()]) {
      if (id !== toast.id && entry.inModal === useModalRegion) {
        this.dismissToast(id);
      }
    }

    const existing = this.toasts.get(toast.id);
    if (existing) {
      if (existing.timer) clearTimeout(existing.timer);
      existing.toast = toast;
      existing.inModal = useModalRegion;
      if (existing.el.parentElement !== container) {
        container.appendChild(existing.el);
      }
      this.updateToastEl(existing.el, toast, useModalRegion);
      this.startToastTimer(existing);
      return;
    }

    const el = document.createElement("div");
    el.className = "toast";
    const entry: ToastEntry = {
      el,
      toast,
      timer: null,
      remainingMs: null,
      startedAt: null,
      hovered: false,
      focused: false,
      inModal: useModalRegion,
    };

    el.addEventListener("mouseenter", () => {
      entry.hovered = true;
      this.pauseToastTimer(entry);
    });
    el.addEventListener("mouseleave", () => {
      entry.hovered = false;
      this.resumeToastTimer(entry);
    });
    el.addEventListener("focusin", () => {
      entry.focused = true;
      this.pauseToastTimer(entry);
    });
    el.addEventListener("focusout", (e) => {
      const next = e.relatedTarget as Node | null;
      if (next && el.contains(next)) return;
      entry.focused = false;
      this.resumeToastTimer(entry);
    });
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      const wasInModal = entry.inModal;
      this.dismissToast(toast.id);
      if (wasInModal && this.isOpen) {
        this.modalBackdrop?.querySelector<HTMLButtonElement>('[data-action="reset"]')?.focus();
      }
    });

    this.updateToastEl(el, toast, useModalRegion);
    container.appendChild(el);
    this.toasts.set(toast.id, entry);
    this.startToastTimer(entry);
  }

  dismissToast(id: string): void {
    const entry = this.toasts.get(id);
    if (!entry) return;
    if (entry.timer) clearTimeout(entry.timer);
    entry.el.remove();
    this.toasts.delete(id);
  }

  private getToastDurationMs(toast: ToastMessage): number | null {
    // Progress toasts and interactive Retry / Undo toasts never auto-dismiss (WCAG 2.2 SC 2.2.1)
    if (toast.kind === "progress" || toast.retry) return null;
    return toast.durationMs ?? (toast.kind === "error" ? 5500 : 2800);
  }

  private scheduleToastDismiss(toast: ToastMessage, delayMs?: number): ReturnType<typeof setTimeout> | null {
    const ms = delayMs ?? this.getToastDurationMs(toast);
    if (ms === null) return null;
    return setTimeout(() => this.dismissToast(toast.id), Math.max(0, ms));
  }

  private startToastTimer(entry: ToastEntry): void {
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = null;
    const ms = this.getToastDurationMs(entry.toast);
    entry.remainingMs = ms;
    entry.startedAt = null;
    if (ms === null || entry.hovered || entry.focused) return;
    entry.startedAt = Date.now();
    entry.timer = this.scheduleToastDismiss(entry.toast, ms);
  }

  private pauseToastTimer(entry: ToastEntry): void {
    if (!entry.timer || entry.remainingMs === null || entry.startedAt === null) return;
    clearTimeout(entry.timer);
    entry.timer = null;
    const elapsed = Date.now() - entry.startedAt;
    entry.remainingMs = Math.max(0, entry.remainingMs - elapsed);
    entry.startedAt = null;
  }

  private resumeToastTimer(entry: ToastEntry): void {
    if (entry.hovered || entry.focused || entry.timer || entry.remainingMs === null) return;
    entry.startedAt = Date.now();
    entry.timer = this.scheduleToastDismiss(entry.toast, entry.remainingMs);
  }

  private updateToastEl(el: HTMLElement, toast: ToastMessage, inModal: boolean): void {
    el.dataset.kind = toast.kind;
    el.dataset.interactive = toast.retry ? "true" : "false";
    if (toast.kind === "error") {
      el.setAttribute("role", "alert");
    } else {
      el.removeAttribute("role");
    }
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

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "toast-close";
      closeBtn.setAttribute("aria-label", this.msg("dismissNotification"));
      closeBtn.innerHTML = ICONS.close;
      closeBtn.addEventListener("click", () => {
        this.dismissToast(toast.id);
        if (inModal && this.isOpen) {
          this.modalBackdrop?.querySelector<HTMLButtonElement>('[data-action="reset"]')?.focus();
        }
      });
      row.appendChild(closeBtn);
    }

    el.appendChild(row);
  }

  private ensureModalMounted(): void {
    if (this.modalMounted || !this.modalBackdrop) return;
    const s = this.callbacks.getSettings();
    const stats = this.callbacks.getHistoryStats();
    const diag = this.callbacks.getDiagnostics();

    const tabs: Array<{ id: string; labelKey: MessageKey }> = [
      { id: "general", labelKey: "tabGeneral" },
      { id: "download", labelKey: "tabDownload" },
      { id: "filename", labelKey: "tabFilename" },
      { id: "history", labelKey: "tabHistory" },
    ];

    this.modalBackdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" data-i18n-aria="settingsTitle" aria-label="${this.escapeAttr(this.msg("settingsTitle"))}">
        <div class="modal-header">
          <div class="header-title-row">
            <h2 class="modal-title" data-i18n="settingsTitle">${this.escapeHtml(this.msg("settingsTitle"))}</h2>
            <span class="modal-product" data-i18n="appName">${this.escapeHtml(this.msg("appName"))}</span>
          </div>
          <button type="button" class="icon-btn" data-action="close" data-i18n-aria="close" aria-label="${this.escapeAttr(this.msg("close"))}">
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
              data-i18n="${tab.labelKey}"
              aria-controls="xms-panel-${tab.id}"
              aria-selected="${tab.id === this.activeTab ? "true" : "false"}"
              tabindex="${tab.id === this.activeTab ? "0" : "-1"}"
            >${this.escapeHtml(this.msg(tab.labelKey))}</button>`
            )
            .join("")}
        </div>

        <div class="modal-body">
          ${this.renderAppearancePanel(s)}
          ${this.renderSavePanel(s)}
          ${this.renderFilenamePanel(s)}
          ${this.renderHistoryPanel(s, stats, diag)}
        </div>

        <div class="modal-toast-region" data-role="modal-toast-region" role="status" aria-live="polite"></div>

        <div class="modal-footer">
          <button type="button" class="btn" data-action="reset">${this.escapeHtml(this.msg("resetDefaults"))}</button>
          <span class="footer-hint" data-role="footer-hint">${this.escapeHtml(this.msg("settingsSubtitle"))} · Alt+S</span>
        </div>
      </div>
    `;

    this.modalToastRegion = this.modalBackdrop.querySelector<HTMLElement>('[data-role="modal-toast-region"]');
    this.modalMounted = true;
    this.bindModalEvents();
  }

  private syncModal(): void {
    this.ensureModalMounted();
    this.syncModalTab();
    this.syncModalLocale();
    this.syncModalSettings();
    this.syncModalStatsAndDiagnostics();
    this.syncConfirmButtons();
  }

  private syncModalTab(): void {
    if (!this.modalBackdrop) return;
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>(".tab").forEach((tabBtn) => {
      const selected = tabBtn.dataset.tab === this.activeTab;
      tabBtn.setAttribute("aria-selected", selected ? "true" : "false");
      tabBtn.tabIndex = selected ? 0 : -1;
    });
    this.modalBackdrop.querySelectorAll<HTMLElement>(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.dataset.panel === this.activeTab);
    });
  }

  private syncModalLocale(): void {
    if (!this.modalBackdrop) return;
    this.modalBackdrop.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n as MessageKey | undefined;
      if (key) el.textContent = this.msg(key);
    });
    this.modalBackdrop.querySelectorAll<HTMLElement>("[data-i18n-aria]").forEach((el) => {
      const key = el.dataset.i18nAria as MessageKey | undefined;
      if (key) el.setAttribute("aria-label", this.msg(key));
    });
    const footerHint = this.modalBackdrop.querySelector<HTMLElement>('[data-role="footer-hint"]');
    if (footerHint) {
      footerHint.textContent = `${this.msg("settingsSubtitle")} · Alt+S`;
    }
  }

  private syncModalSettings(): void {
    if (!this.modalBackdrop) return;
    const s = this.callbacks.getSettings();

    const callout = this.modalBackdrop.querySelector<HTMLElement>('[data-role="fab-hidden-callout"]');
    if (callout) {
      callout.hidden = s.showFloatingTrigger;
    }

    this.modalBackdrop
      .querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-setting]")
      .forEach((input) => {
        const key = input.dataset.setting as keyof UserSettings | undefined;
        if (!key) return;
        const val = s[key];
        if (input instanceof HTMLInputElement && input.type === "checkbox") {
          input.checked = Boolean(val);
        } else if (input instanceof HTMLInputElement && input.type === "range") {
          const num = Number(val);
          input.value = String(num);
          input.style.setProperty(
            "--range-pct",
            this.rangeFill(num, Number(input.min || 0), Number(input.max || 100))
          );
          const badge = input.parentElement?.querySelector(".range-val");
          if (badge) badge.textContent = String(num);
        } else {
          const strVal = String(val);
          if (input.value !== strVal) {
            input.value = strVal;
          }
        }
      });

    this.modalBackdrop.querySelectorAll<HTMLButtonElement>("[data-corner]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.corner === s.buttonCorner ? "true" : "false");
    });

    const preview = this.modalBackdrop.querySelector<HTMLElement>('[data-role="pos-preview"]');
    if (preview) {
      preview.dataset.previewCorner = s.buttonCorner;
      preview.style.setProperty("--preview-ox", String(s.buttonOffsetX));
      preview.style.setProperty("--preview-oy", String(s.buttonOffsetY));
    }

    const gmSaveAs = this.modalBackdrop.querySelector<HTMLElement>('[data-role="gm-save-as"]');
    gmSaveAs?.toggleAttribute("hidden", s.downloadEngine !== "gm_download");

    this.updateFilenamePreview();
    this.syncLightboxShortcutDisplay(s.lightboxShortcut);
  }

  private syncModalStatsAndDiagnostics(): void {
    if (!this.modalBackdrop) return;
    const stats = this.callbacks.getHistoryStats();
    const diag = this.callbacks.getDiagnostics();

    const imgStat = this.modalBackdrop.querySelector<HTMLElement>('[data-stat="images"]');
    if (imgStat) imgStat.textContent = String(stats.images);
    const vidStat = this.modalBackdrop.querySelector<HTMLElement>('[data-stat="videos"]');
    if (vidStat) vidStat.textContent = String(stats.videos);

    const capabilities: string[] = [];
    if (diag.hasGmXhr) capabilities.push("GM_xhr");
    if (diag.hasGmDownload) capabilities.push("GM_download");
    if (diag.hasClipboard) capabilities.push("GM_clipboard");
    if (capabilities.length === 0) capabilities.push("Web APIs");
    const queryIds =
      diag.capturedQueryIds.length > 0
        ? diag.capturedQueryIds.slice(0, 4).join(", ")
        : this.msg("diagFallbackReady");

    const setDiag = (name: string, text: string) => {
      const el = this.modalBackdrop?.querySelector<HTMLElement>(`[data-diag="${name}"]`);
      if (el) el.textContent = text;
    };
    setDiag("version", `v${APP_VERSION}`);
    setDiag("manager", diag.manager);
    setDiag("cachedTweets", String(diag.cachedTweets));
    setDiag("storage", diag.storageBackend.toUpperCase());
    setDiag("queryIds", queryIds);
    setDiag("capabilities", capabilities.join(" · "));

    const interceptorEl = this.modalBackdrop.querySelector<HTMLElement>('[data-diag="interceptor"]');
    if (interceptorEl) {
      interceptorEl.textContent = `${
        diag.interceptorActive ? this.msg("diagActive") : this.msg("diagInactive")
      } (${diag.interceptedResponses})`;
      interceptorEl.classList.toggle("diag-ok", diag.interceptorActive);
    }
  }

  private syncConfirmButtons(): void {
    if (!this.modalBackdrop) return;
    const resetBtn = this.modalBackdrop.querySelector<HTMLButtonElement>('[data-action="reset"]');
    if (resetBtn) {
      resetBtn.textContent = this.confirmResetPending ? this.msg("resetConfirm") : this.msg("resetDefaults");
      resetBtn.classList.toggle("btn-danger", this.confirmResetPending);
    }
    const importBtn = this.modalBackdrop.querySelector<HTMLButtonElement>('[data-action="import"]');
    if (importBtn) {
      importBtn.textContent = this.confirmReplacePending
        ? this.msg("importReplaceConfirm")
        : this.msg("importHistory");
    }
    const clearBtn = this.modalBackdrop.querySelector<HTMLButtonElement>('[data-action="clear"]');
    if (clearBtn) {
      clearBtn.textContent = this.confirmClearPending
        ? this.msg("clearHistoryConfirm")
        : this.msg("clearHistory");
    }
  }

  private syncLightboxShortcutDisplay(shortcut: LightboxShortcut): void {
    const keysEl = this.modalBackdrop?.querySelector<HTMLElement>('[data-role="lightbox-shortcut-keys"]');
    if (!keysEl) return;
    keysEl.innerHTML = this.renderLightboxShortcutKeysHtml(shortcut);
  }

  private renderLightboxShortcutKeysHtml(shortcut: LightboxShortcut): string {
    if (shortcut === "off") {
      return `<kbd>${this.escapeHtml(this.msg("shortcutOffBadge"))}</kbd>`;
    }
    if (shortcut === "alt+shift+s") {
      return "<kbd>Alt</kbd><kbd>Shift</kbd><kbd>S</kbd>";
    }
    if (shortcut === "ctrl+shift+s") {
      return "<kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>S</kbd>";
    }
    return "<kbd>S</kbd>";
  }

  private renderAppearancePanel(s: UserSettings): string {
    return `
      <div class="tab-panel ${this.activeTab === "general" ? "active" : ""}" id="xms-panel-general" role="tabpanel" aria-labelledby="xms-tab-general" data-panel="general">
        <div class="callout" data-role="fab-hidden-callout" ${s.showFloatingTrigger ? "hidden" : ""}>
          <span data-i18n="shortcutFabHidden">${this.escapeHtml(this.msg("shortcutFabHidden"))}</span>
          <button type="button" class="btn btn-primary" data-action="show-fab" data-i18n="showFabAgain">${this.escapeHtml(this.msg("showFabAgain"))}</button>
        </div>
        <label class="field">
          <span class="field-label" data-i18n="language">${this.escapeHtml(this.msg("language"))}</span>
          <select data-setting="locale">
            <option value="auto" data-i18n="langAuto" ${s.locale === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("langAuto"))}</option>
            <option value="en" ${s.locale === "en" ? "selected" : ""}>English</option>
            <option value="zh-CN" ${s.locale === "zh-CN" ? "selected" : ""}>简体中文</option>
            <option value="zh-TW" ${s.locale === "zh-TW" ? "selected" : ""}>繁體中文</option>
            <option value="ja" ${s.locale === "ja" ? "selected" : ""}>日本語</option>
            <option value="ko" ${s.locale === "ko" ? "selected" : ""}>한국어</option>
          </select>
        </label>

        <div class="field">
          <span class="field-label" data-i18n="buttonCorner">${this.escapeHtml(this.msg("buttonCorner"))}</span>
          <span class="field-hint" data-i18n="buttonCornerHint">${this.escapeHtml(this.msg("buttonCornerHint"))}</span>
          <div class="position-row">
            ${this.renderPositionPreview(s)}
            <div class="offset-sliders">
              <label class="field">
                <span class="field-label" data-i18n="buttonOffsetX">${this.escapeHtml(this.msg("buttonOffsetX"))}</span>
                <div class="range-row">
                  <input type="range" min="${BUTTON_OFFSET_MIN}" max="${BUTTON_OFFSET_MAX}" step="1" data-setting="buttonOffsetX" style="--range-pct:${this.rangeFill(s.buttonOffsetX, BUTTON_OFFSET_MIN, BUTTON_OFFSET_MAX)}" value="${s.buttonOffsetX}" />
                  <span class="range-val" data-role="offset-x-val">${s.buttonOffsetX}</span>
                </div>
              </label>
              <label class="field">
                <span class="field-label" data-i18n="buttonOffsetY">${this.escapeHtml(this.msg("buttonOffsetY"))}</span>
                <div class="range-row">
                  <input type="range" min="${BUTTON_OFFSET_MIN}" max="${BUTTON_OFFSET_MAX}" step="1" data-setting="buttonOffsetY" style="--range-pct:${this.rangeFill(s.buttonOffsetY, BUTTON_OFFSET_MIN, BUTTON_OFFSET_MAX)}" value="${s.buttonOffsetY}" />
                  <span class="range-val" data-role="offset-y-val">${s.buttonOffsetY}</span>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div class="field">
          <span class="field-label" data-i18n="mediaTypesHeading">${this.escapeHtml(this.msg("mediaTypesHeading"))}</span>
          <span class="field-hint" data-i18n="mediaTypesHint">${this.escapeHtml(this.msg("mediaTypesHint"))}</span>
          <div class="toggle-list">
            ${this.renderToggle("enablePhotos", "enablePhotos", s.enablePhotos)}
            ${this.renderToggle("enableVideos", "enableVideos", s.enableVideos)}
            ${this.renderToggle("enableGifs", "enableGifs", s.enableGifs)}
            ${this.renderToggle("showSaveAllBar", "showSaveAllBar", s.showSaveAllBar)}
          </div>
        </div>

        <details class="fold">
          <summary data-i18n="appearanceMore">${this.escapeHtml(this.msg("appearanceMore"))}</summary>
          <div class="fold-body">
            <div class="field-grid">
              <label class="field">
                <span class="field-label" data-i18n="theme">${this.escapeHtml(this.msg("theme"))}</span>
                <select data-setting="theme">
                  <option value="auto" data-i18n="themeAuto" ${s.theme === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("themeAuto"))}</option>
                  <option value="light" data-i18n="themeLight" ${s.theme === "light" ? "selected" : ""}>${this.escapeHtml(this.msg("themeLight"))}</option>
                  <option value="dim" data-i18n="themeDim" ${s.theme === "dim" ? "selected" : ""}>${this.escapeHtml(this.msg("themeDim"))}</option>
                  <option value="dark" data-i18n="themeDark" ${s.theme === "dark" ? "selected" : ""}>${this.escapeHtml(this.msg("themeDark"))}</option>
                </select>
              </label>
              <label class="field">
                <span class="field-label" data-i18n="buttonSize">${this.escapeHtml(this.msg("buttonSize"))}</span>
                <select data-setting="buttonSize">
                  <option value="standard" data-i18n="sizeStandard" ${s.buttonSize === "standard" ? "selected" : ""}>${this.escapeHtml(this.msg("sizeStandard"))}</option>
                  <option value="compact" data-i18n="sizeCompact" ${s.buttonSize === "compact" ? "selected" : ""}>${this.escapeHtml(this.msg("sizeCompact"))}</option>
                </select>
              </label>
            </div>
            <label class="field">
              <span class="field-label" data-i18n="buttonVisibility">${this.escapeHtml(this.msg("buttonVisibility"))}</span>
              <select data-setting="buttonVisibility">
                <option value="always" data-i18n="visAlways" ${s.buttonVisibility === "always" ? "selected" : ""}>${this.escapeHtml(this.msg("visAlways"))}</option>
                <option value="auto" data-i18n="visAuto" ${s.buttonVisibility === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("visAuto"))}</option>
                <option value="hover" data-i18n="visHover" ${s.buttonVisibility === "hover" ? "selected" : ""}>${this.escapeHtml(this.msg("visHover"))}</option>
              </select>
            </label>
            <div class="toggle-list">
              ${this.renderToggle("showMediaTypeBadge", "showMediaTypeBadge", s.showMediaTypeBadge)}
              ${this.renderToggle("showFloatingTrigger", "showFloatingTrigger", s.showFloatingTrigger)}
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
            <span class="field-label" data-i18n="imageFormat">${this.escapeHtml(this.msg("imageFormat"))}</span>
            <select data-setting="imageFormat">
              <option value="original" data-i18n="fmtOriginal" ${s.imageFormat === "original" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtOriginal"))}</option>
              <option value="jpg" data-i18n="fmtJpg" ${s.imageFormat === "jpg" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtJpg"))}</option>
              <option value="webp" data-i18n="fmtWebp" ${s.imageFormat === "webp" ? "selected" : ""}>${this.escapeHtml(this.msg("fmtWebp"))}</option>
            </select>
            <span class="field-hint" data-i18n="imageFormatHint">${this.escapeHtml(this.msg("imageFormatHint"))}</span>
          </label>
          <label class="field">
            <span class="field-label" data-i18n="videoQuality">${this.escapeHtml(this.msg("videoQuality"))}</span>
            <select data-setting="videoQuality">
              <option value="highest" data-i18n="vidHighest" ${s.videoQuality === "highest" ? "selected" : ""}>${this.escapeHtml(this.msg("vidHighest"))}</option>
              <option value="balanced" data-i18n="vidBalanced" ${s.videoQuality === "balanced" ? "selected" : ""}>${this.escapeHtml(this.msg("vidBalanced"))}</option>
            </select>
          </label>
        </div>

        <label class="field">
          <span class="field-label" data-i18n="maxConcurrency">${this.escapeHtml(this.msg("maxConcurrency"))}</span>
          <div class="range-row">
            <input type="range" min="1" max="6" step="1" data-setting="maxConcurrency" style="--range-pct:${this.rangeFill(s.maxConcurrency, 1, 6)}" value="${s.maxConcurrency}" />
            <span class="range-val" data-role="concurrency-val">${s.maxConcurrency}</span>
          </div>
        </label>

        <div class="field">
          <span class="field-label" data-i18n="shortcutsHeading">${this.escapeHtml(this.msg("shortcutsHeading"))}</span>
          ${this.renderShortcutList(s)}
          <label class="field">
            <span class="field-label" data-i18n="lightboxShortcut">${this.escapeHtml(this.msg("lightboxShortcut"))}</span>
            <select data-setting="lightboxShortcut">
              <option value="s" data-i18n="shortcutOptionS" ${s.lightboxShortcut === "s" ? "selected" : ""}>${this.escapeHtml(this.msg("shortcutOptionS"))}</option>
              <option value="alt+shift+s" data-i18n="shortcutOptionAltShiftS" ${s.lightboxShortcut === "alt+shift+s" ? "selected" : ""}>${this.escapeHtml(this.msg("shortcutOptionAltShiftS"))}</option>
              <option value="ctrl+shift+s" data-i18n="shortcutOptionCtrlShiftS" ${s.lightboxShortcut === "ctrl+shift+s" ? "selected" : ""}>${this.escapeHtml(this.msg("shortcutOptionCtrlShiftS"))}</option>
              <option value="off" data-i18n="shortcutOptionOff" ${s.lightboxShortcut === "off" ? "selected" : ""}>${this.escapeHtml(this.msg("shortcutOptionOff"))}</option>
            </select>
          </label>
          <div class="toggle-list">
            ${this.renderToggle("shiftClickCopiesUrl", "shiftClickCopiesUrl", s.shiftClickCopiesUrl)}
            ${this.renderToggle("rightClickCopiesUrl", "rightClickCopiesUrl", s.rightClickCopiesUrl)}
          </div>
        </div>

        <details class="fold">
          <summary data-i18n="advancedHeading">${this.escapeHtml(this.msg("advancedHeading"))}</summary>
          <div class="fold-body">
            <label class="field">
              <span class="field-label" data-i18n="downloadEngine">${this.escapeHtml(this.msg("downloadEngine"))}</span>
              <select data-setting="downloadEngine">
                <option value="auto" data-i18n="engineAuto" ${s.downloadEngine === "auto" ? "selected" : ""}>${this.escapeHtml(this.msg("engineAuto"))}</option>
                <option value="gm_xhr" data-i18n="engineGmXhr" ${s.downloadEngine === "gm_xhr" ? "selected" : ""}>${this.escapeHtml(this.msg("engineGmXhr"))}</option>
                <option value="fetch" data-i18n="engineFetch" ${s.downloadEngine === "fetch" ? "selected" : ""}>${this.escapeHtml(this.msg("engineFetch"))}</option>
                <option value="gm_download" data-i18n="engineGmDownload" ${s.downloadEngine === "gm_download" ? "selected" : ""}>${this.escapeHtml(this.msg("engineGmDownload"))}</option>
              </select>
            </label>
            <div class="toggle-list" data-role="gm-save-as" ${s.downloadEngine !== "gm_download" ? "hidden" : ""}>
              ${this.renderToggle("gmDownloadSaveAs", "gmDownloadSaveAs", s.gmDownloadSaveAs)}
            </div>
            <div class="toggle-list">
              ${this.renderToggle("enableSyndicationFallback", "enableSyndicationFallback", s.enableSyndicationFallback)}
            </div>
            <div class="section-heading" data-i18n="enhancementsHeading">${this.escapeHtml(this.msg("enhancementsHeading"))}</div>
            <span class="field-hint" data-i18n="enhancementsHint">${this.escapeHtml(this.msg("enhancementsHint"))}</span>
            <div class="toggle-list">
              ${this.renderToggle("directLinks", "directLinks", s.directLinks)}
              ${this.renderToggle("expandCarouselGrid", "expandCarouselGrid", s.expandCarouselGrid)}
              ${this.renderToggle("highlightVisitedLinks", "highlightVisitedLinks", s.highlightVisitedLinks)}
              ${this.renderToggle("cleanPageTitle", "cleanPageTitle", s.cleanPageTitle)}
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
      return `<button type="button" class="chip${active ? " active" : ""}" aria-pressed="${active ? "true" : "false"}" data-preset="${this.escapeAttr(p.template)}" data-i18n="${p.labelKey}">${this.escapeHtml(
        this.msg(p.labelKey as MessageKey)
      )}</button>`;
    }).join("");

    const tokenButtons = TEMPLATE_TOKEN_DEFS.map(
      (def) =>
        `<button type="button" class="chip token-chip" data-token="${def.token}" title="${this.escapeAttr(def.token)}"><span class="token-label" data-i18n="${def.labelKey}">${this.escapeHtml(
          this.msg(def.labelKey)
        )}</span><span class="token-code">${def.token}</span></button>`
    ).join("");

    return `
      <div class="tab-panel ${this.activeTab === "filename" ? "active" : ""}" id="xms-panel-filename" role="tabpanel" aria-labelledby="xms-tab-filename" data-panel="filename">
        <div class="field">
          <span class="field-label" data-i18n="presets">${this.escapeHtml(this.msg("presets"))}</span>
          <div class="chip-row">${presetButtons}</div>
        </div>

        <label class="field">
          <span class="field-label" data-i18n="templateLabel">${this.escapeHtml(this.msg("templateLabel"))}</span>
          <input type="text" data-setting="filenameTemplate" value="${this.escapeAttr(s.filenameTemplate)}" />
          <span class="field-hint" data-i18n="templateHint">${this.escapeHtml(this.msg("templateHint"))}</span>
        </label>

        <div class="chip-row">${tokenButtons}</div>

        <div class="field">
          <span class="field-label" data-i18n="previewLabel">${this.escapeHtml(this.msg("previewLabel"))}</span>
          <div class="preview-box" data-role="filename-preview">${this.escapeHtml(previewName)}</div>
        </div>

        <label class="field">
          <span class="field-label" data-i18n="dateTimezone">${this.escapeHtml(this.msg("dateTimezone"))}</span>
          <select data-setting="dateTimezone">
            <option value="utc" data-i18n="tzUtc" ${s.dateTimezone === "utc" ? "selected" : ""}>${this.escapeHtml(this.msg("tzUtc"))}</option>
            <option value="local" data-i18n="tzLocal" ${s.dateTimezone === "local" ? "selected" : ""}>${this.escapeHtml(this.msg("tzLocal"))}</option>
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
              <span class="stat-label" data-i18n="statImages">${this.escapeHtml(this.msg("statImages"))}</span>
              <span class="stat-value" data-stat="images">${stats.images}</span>
            </span>
          </div>
          <div class="stat-card" data-kind="videos">
            <span class="stat-icon" aria-hidden="true">${ICONS.video}</span>
            <span class="stat-copy">
              <span class="stat-label" data-i18n="statVideos">${this.escapeHtml(this.msg("statVideos"))}</span>
              <span class="stat-value" data-stat="videos">${stats.videos}</span>
            </span>
          </div>
        </div>

        <label class="field">
          <span class="field-label" data-i18n="historyMode">${this.escapeHtml(this.msg("historyMode"))}</span>
          <select data-setting="historyMode">
            <option value="media" data-i18n="histByMedia" ${s.historyMode === "media" ? "selected" : ""}>${this.escapeHtml(this.msg("histByMedia"))}</option>
            <option value="tweet" data-i18n="histByTweet" ${s.historyMode === "tweet" ? "selected" : ""}>${this.escapeHtml(this.msg("histByTweet"))}</option>
          </select>
        </label>

        <div class="field">
          <span class="field-label" data-i18n="historyActions">${this.escapeHtml(this.msg("historyActions"))}</span>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" data-action="export" data-i18n="exportHistory">${this.escapeHtml(this.msg("exportHistory"))}</button>
            <button type="button" class="btn" data-action="import">${this.escapeHtml(this.msg("importHistory"))}</button>
            <button type="button" class="btn" data-action="merge" data-i18n="mergeHistory">${this.escapeHtml(this.msg("mergeHistory"))}</button>
            <button type="button" class="btn btn-danger" data-action="clear">${this.escapeHtml(this.msg("clearHistory"))}</button>
          </div>
          <span class="field-hint" data-i18n="historyCompatibleHint">${this.escapeHtml(this.msg("historyCompatibleHint"))}</span>
        </div>

        <details class="fold">
          <summary data-i18n="diagnosticsHeading">${this.escapeHtml(this.msg("diagnosticsHeading"))}</summary>
          <div class="fold-body">
            <div class="diag-table">
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagVersion">${this.escapeHtml(this.msg("diagVersion"))}</span>
                <span class="diag-val" data-diag="version">v${this.escapeHtml(APP_VERSION)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagManager">${this.escapeHtml(this.msg("diagManager"))}</span>
                <span class="diag-val" data-diag="manager">${this.escapeHtml(diag.manager)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="statCachedTweets">${this.escapeHtml(this.msg("statCachedTweets"))}</span>
                <span class="diag-val" data-diag="cachedTweets">${diag.cachedTweets}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="statStorage">${this.escapeHtml(this.msg("statStorage"))}</span>
                <span class="diag-val" data-diag="storage">${this.escapeHtml(diag.storageBackend.toUpperCase())}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagInterceptor">${this.escapeHtml(this.msg("diagInterceptor"))}</span>
                <span class="diag-val ${diag.interceptorActive ? "diag-ok" : ""}" data-diag="interceptor">
                  ${this.escapeHtml(diag.interceptorActive ? this.msg("diagActive") : this.msg("diagInactive"))} (${diag.interceptedResponses})
                </span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagQueryIds">${this.escapeHtml(this.msg("diagQueryIds"))}</span>
                <span class="diag-val" data-diag="queryIds">${this.escapeHtml(queryIds)}</span>
              </div>
              <div class="diag-row">
                <span class="diag-key" data-i18n="diagCapabilities">${this.escapeHtml(this.msg("diagCapabilities"))}</span>
                <span class="diag-val" data-diag="capabilities">${this.escapeHtml(capabilities.join(" · "))}</span>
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
        <div class="corner-picker" role="group" data-i18n-aria="buttonCorner" aria-label="${this.escapeAttr(this.msg("buttonCorner"))}">
          ${this.renderCornerCell("top-left", s.buttonCorner, "cornerTopLeft")}
          ${this.renderCornerCell("top-right", s.buttonCorner, "cornerTopRight")}
          ${this.renderCornerCell("bottom-left", s.buttonCorner, "cornerBottomLeft")}
          ${this.renderCornerCell("bottom-right", s.buttonCorner, "cornerBottomRight")}
        </div>
      </div>
    `;
  }

  private renderShortcutList(s: UserSettings): string {
    return `
      <div class="shortcut-list">
        <div class="shortcut-row">
          <span class="shortcut-keys"><kbd>Alt</kbd><kbd>S</kbd></span>
          <span data-i18n="shortcutSettings">${this.escapeHtml(this.msg("shortcutSettings"))}</span>
        </div>
        <div class="shortcut-row">
          <span class="shortcut-keys" data-role="lightbox-shortcut-keys">${this.renderLightboxShortcutKeysHtml(s.lightboxShortcut)}</span>
          <span data-i18n="shortcutLightbox">${this.escapeHtml(this.msg("shortcutLightbox"))}</span>
        </div>
        <div class="shortcut-row">
          <span class="shortcut-keys"><kbd>Shift</kbd><kbd data-i18n="shortcutShiftKeyOrClick">${this.escapeHtml(this.msg("shortcutShiftKeyOrClick"))}</kbd></span>
          <span data-i18n="shortcutShiftClick">${this.escapeHtml(this.msg("shortcutShiftClick"))}</span>
        </div>
      </div>
    `;
  }

  private renderToggle(key: keyof UserSettings, labelKey: MessageKey, checked: boolean): string {
    return `
      <label class="toggle-row">
        <span class="toggle-text" data-i18n="${labelKey}">${this.escapeHtml(this.msg(labelKey))}</span>
        <span class="switch">
          <input type="checkbox" data-setting="${key}" ${checked ? "checked" : ""} />
          <span class="switch-track"></span>
        </span>
      </label>
    `;
  }

  private renderCornerCell(corner: ButtonCorner, current: ButtonCorner, labelKey: MessageKey): string {
    const pressed = corner === current;
    return `<button type="button" class="corner-cell" data-corner="${corner}" data-i18n-aria="${labelKey}" aria-pressed="${pressed ? "true" : "false"}" aria-label="${this.escapeAttr(this.msg(labelKey))}"></button>`;
  }

  private bindModalEvents(): void {
    if (!this.modalBackdrop) return;

    const tabs = Array.from(this.modalBackdrop.querySelectorAll<HTMLButtonElement>(".tab"));
    const activateTab = (tabBtn: HTMLButtonElement) => {
      this.activeTab = tabBtn.dataset.tab || "general";
      this.confirmClearPending = false;
      this.confirmResetPending = false;
      this.confirmReplacePending = false;
      this.syncModalTab();
      this.syncConfirmButtons();
      if (this.activeTab === "history") {
        this.syncModalStatsAndDiagnostics();
      }
      tabBtn.focus();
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
      this.syncModalSettings();
      this.modalBackdrop?.querySelector<HTMLElement>('select[data-setting="locale"]')?.focus();
    });

    this.modalBackdrop.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
      if (!this.confirmResetPending) {
        this.confirmResetPending = true;
        this.syncConfirmButtons();
        return;
      }
      this.confirmResetPending = false;
      const previous = { ...this.callbacks.getSettings() };
      this.callbacks.resetSettings();
      this.syncModal();
      this.showToast({
        id: "xms-reset",
        kind: "info",
        title: this.msg("resetDone"),
        actionLabel: this.msg("undo"),
        inModal: true,
        retry: () => {
          this.callbacks.updateSettings(previous);
          this.refreshLocale();
          this.syncFabVisibility();
          this.syncModal();
          this.modalBackdrop?.querySelector<HTMLButtonElement>('[data-action="reset"]')?.focus();
        },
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
          const callout = this.modalBackdrop?.querySelector<HTMLElement>('[data-role="fab-hidden-callout"]');
          if (callout) callout.hidden = Boolean(value);
        } else if (key === "buttonOffsetX" || key === "buttonOffsetY") {
          this.syncPositionPreview();
        } else if (key === "downloadEngine") {
          const extra = this.modalBackdrop?.querySelector<HTMLElement>('[data-role="gm-save-as"]');
          extra?.toggleAttribute("hidden", value !== "gm_download");
        } else if (key === "lightboxShortcut") {
          this.syncLightboxShortcutDisplay(this.callbacks.getSettings().lightboxShortcut);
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
        const input = this.modalBackdrop?.querySelector<HTMLInputElement>(
          'input[data-setting="filenameTemplate"]'
        );
        if (input) input.value = tmpl;
        this.updateFilenamePreview();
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
      if (!this.confirmReplacePending) {
        this.confirmReplacePending = true;
        this.syncConfirmButtons();
        return;
      }
      this.confirmReplacePending = false;
      this.syncConfirmButtons();
      this.pickJsonFile("replace");
    });

    this.modalBackdrop.querySelector('[data-action="merge"]')?.addEventListener("click", () => {
      this.pickJsonFile("merge");
    });

    const clearBtn = this.modalBackdrop.querySelector<HTMLButtonElement>('[data-action="clear"]');
    clearBtn?.addEventListener("click", async () => {
      if (!this.confirmClearPending) {
        this.confirmClearPending = true;
        this.syncConfirmButtons();
        return;
      }
      this.confirmClearPending = false;
      await this.callbacks.onClearHistory();
      this.syncModalStatsAndDiagnostics();
      this.syncConfirmButtons();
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
      if (this.isOpen) {
        this.syncModalStatsAndDiagnostics();
        this.syncConfirmButtons();
      }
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

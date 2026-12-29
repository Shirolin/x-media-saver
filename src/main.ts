import { CompatLayer } from "./compat.ts";
import {
  APP_VERSION,
  clampButtonOffset,
  DEFAULT_SETTINGS,
  normalizeLightboxShortcut,
  STORAGE_KEYS,
} from "./constants.ts";
import { DomEngine } from "./dom-engine.ts";
import { DownloadService } from "./downloader.ts";
import { formatDateParts } from "./filename.ts";
import { HistoryManager } from "./history.ts";
import { resolveLocale, t } from "./i18n.ts";
import { NetworkInterceptor } from "./interceptor.ts";
import { MediaResolver } from "./media-resolver.ts";
import { TweetCache } from "./parser.ts";
import { ThemeObserver } from "./theme.ts";
import type { RuntimeDiagnostics, UserSettings } from "./types.ts";
import { UiController } from "./ui.ts";

class XMediaSaverApp {
  private readonly compat = new CompatLayer();
  private readonly cache = new TweetCache(2000);
  private readonly interceptor = new NetworkInterceptor(this.compat, this.cache);
  private readonly history = new HistoryManager(this.compat);
  private readonly resolver = new MediaResolver(this.compat, this.cache, this.interceptor);
  private settings: UserSettings = { ...DEFAULT_SETTINGS };
  private themeObserver!: ThemeObserver;
  private downloader!: DownloadService;
  private ui!: UiController;
  private domEngine!: DomEngine;

  boot(): void {
    // Phase 1: Immediately start passive network capture at document-start BEFORE X fetches timelines
    this.interceptor.start();

    // Phase 2: Load settings & history in parallel with DOM readiness
    const initDataPromise = this.loadState();

    const mountWhenReady = () => {
      void initDataPromise.then(() => this.mountApp());
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", mountWhenReady, { once: true });
    } else {
      mountWhenReady();
    }
  }

  private async loadState(): Promise<void> {
    const saved = await this.compat.getValue<Partial<UserSettings>>(STORAGE_KEYS.settings, {});
    this.settings = { ...DEFAULT_SETTINGS, ...saved };
    this.settings.buttonOffsetX = clampButtonOffset(
      this.settings.buttonOffsetX,
      DEFAULT_SETTINGS.buttonOffsetX
    );
    this.settings.buttonOffsetY = clampButtonOffset(
      this.settings.buttonOffsetY,
      DEFAULT_SETTINGS.buttonOffsetY
    );
    this.settings.lightboxShortcut = normalizeLightboxShortcut(
      this.settings.lightboxShortcut,
      DEFAULT_SETTINGS.lightboxShortcut
    );
    await this.history.init();
  }

  private mountApp(): void {
    this.themeObserver = new ThemeObserver(this.settings.theme);
    this.themeObserver.start();

    this.downloader = new DownloadService(
      this.compat,
      this.history,
      this.resolver,
      () => this.settings
    );

    this.ui = new UiController({
      getSettings: () => this.settings,
      updateSettings: (patch) => this.updateSettings(patch),
      resetSettings: () => this.resetSettings(),
      getHistoryStats: () => this.history.getStats(),
      getDiagnostics: () => this.getDiagnostics(),
      onExportHistory: () => this.exportHistory(),
      onImportHistory: (file, mode) => this.importHistory(file, mode),
      onClearHistory: () => this.clearHistory(),
    });

    const initialTheme = this.themeObserver.getTheme();
    document.documentElement.dataset.xmsTheme = initialTheme;
    this.ui.mount(initialTheme);

    this.themeObserver.onChange((nextTheme) => {
      document.documentElement.dataset.xmsTheme = nextTheme;
      this.ui.setTheme(nextTheme);
    });

    this.downloader.queue.onChange((active, queued) => {
      this.ui.setQueueCount(active + queued);
    });

    this.domEngine = new DomEngine({
      compat: this.compat,
      history: this.history,
      cache: this.cache,
      downloader: this.downloader,
      ui: this.ui,
      getSettings: () => this.settings,
    });
    this.interceptor.setOnTweetsCaptured((tweets) => this.domEngine?.refreshButtonsFromCache(tweets));
    this.domEngine.start();

    const locale = resolveLocale(this.settings.locale);
    this.compat.registerMenuCommand(t(locale, "menuOpenSettings"), () => {
      this.ui.openModal();
    });

    // Expose lightweight handle for diagnostics / automated E2E verification
    (window as unknown as Record<string, unknown>).__XMS__ = {
      version: APP_VERSION,
      openSettings: () => this.ui.openModal(),
      closeSettings: () => this.ui.closeModal(),
      getDiagnostics: () => this.getDiagnostics(),
      getHistoryStats: () => this.history.getStats(),
      getSettings: () => ({ ...this.settings }),
      updateSettings: (patch: Partial<UserSettings>) => this.updateSettings(patch),
      ingestGraphQL: (url: string, json: unknown) => this.interceptor.handleCapturedPayload(url, json),
      recomputeTheme: () => this.themeObserver.recompute(),
    };
  }

  private updateSettings(patch: Partial<UserSettings>): void {
    this.settings = { ...this.settings, ...patch };
    if (patch.buttonOffsetX !== undefined) {
      this.settings.buttonOffsetX = clampButtonOffset(
        patch.buttonOffsetX,
        DEFAULT_SETTINGS.buttonOffsetX
      );
    }
    if (patch.buttonOffsetY !== undefined) {
      this.settings.buttonOffsetY = clampButtonOffset(
        patch.buttonOffsetY,
        DEFAULT_SETTINGS.buttonOffsetY
      );
    }
    if (patch.lightboxShortcut !== undefined) {
      this.settings.lightboxShortcut = normalizeLightboxShortcut(
        patch.lightboxShortcut,
        DEFAULT_SETTINGS.lightboxShortcut
      );
    }
    void this.compat.setValue(STORAGE_KEYS.settings, this.settings);

    if (patch.theme !== undefined) {
      this.themeObserver.setPreference(this.settings.theme);
      const resolvedTheme = this.themeObserver.getTheme();
      document.documentElement.dataset.xmsTheme = resolvedTheme;
      this.ui.setTheme(resolvedTheme);
    }
    if (patch.maxConcurrency !== undefined) {
      this.downloader.queue.setMaxConcurrency(this.settings.maxConcurrency);
    }
    this.domEngine.applySettingsToDocument();
  }

  private resetSettings(): void {
    this.updateSettings({ ...DEFAULT_SETTINGS });
    this.ui.refreshLocale();
    this.ui.syncFabVisibility();
  }

  private getDiagnostics(): RuntimeDiagnostics {
    const net = this.interceptor.getStats();
    return {
      version: APP_VERSION,
      manager: this.compat.managerName,
      storageBackend: this.compat.storageBackend,
      hasGmXhr: this.compat.hasGmXhr,
      hasGmDownload: this.compat.hasGmDownload,
      hasClipboard: this.compat.hasGmClipboard,
      interceptorActive: net.active,
      interceptedResponses: net.interceptedResponses,
      cachedTweets: this.cache.size,
      capturedQueryIds: net.capturedQueryIds,
      resolvedTheme: this.themeObserver ? this.themeObserver.getTheme() : "dark",
    };
  }

  private exportHistory(): void {
    const locale = resolveLocale(this.settings.locale);
    const payload = this.history.exportPayload();
    const { dateCompact } = formatDateParts(new Date(), this.settings.dateTimezone);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    this.compat.saveBlobToDisk(blob, `x-media-saver-history-${dateCompact}.json`);
    this.ui.showToast({
      id: "hist-export",
      kind: "success",
      title: t(locale, "toastHistoryExported"),
      inModal: true,
    });
  }

  private async importHistory(file: File, mode: "replace" | "merge"): Promise<void> {
    const locale = resolveLocale(this.settings.locale);
    try {
      const json = JSON.parse(await file.text());
      if (mode === "replace") {
        await this.history.replaceFromJson(json);
        this.ui.showToast({
          id: "hist-import",
          kind: "success",
          title: t(locale, "toastHistoryImported"),
          inModal: true,
        });
      } else {
        await this.history.mergeFromJson(json);
        this.ui.showToast({
          id: "hist-merge",
          kind: "success",
          title: t(locale, "toastHistoryMerged"),
          inModal: true,
        });
      }
    } catch {
      this.ui.showToast({
        id: "hist-err",
        kind: "error",
        title: t(locale, "toastInvalidFile"),
        inModal: true,
      });
    }
  }

  private async clearHistory(): Promise<void> {
    const locale = resolveLocale(this.settings.locale);
    await this.history.clear();
    this.ui.showToast({
      id: "hist-clear",
      kind: "info",
      title: t(locale, "toastHistoryCleared"),
      inModal: true,
    });
  }
}

// Guard against double injection
const globalGuard = window as unknown as Record<string, unknown>;
if (!globalGuard.__XMS_BOOTED__) {
  globalGuard.__XMS_BOOTED__ = true;
  new XMediaSaverApp().boot();
}

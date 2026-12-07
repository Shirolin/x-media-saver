import type { ResolvedTheme, ThemePreference } from "./types.ts";

/**
 * Classifies an rgb/rgba CSS color string into X's 3 official themes:
 * - Light:   #FFFFFF (luminance high)
 * - Dim:     #15202B (blue-tinted dark slate)
 * - Dark:    #000000 (Lights Out pure dark)
 */
export function classifyXBackgroundColor(bgColor: string | null | undefined): ResolvedTheme {
  if (!bgColor) return "dark";
  const m = bgColor.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches) {
      return "light";
    }
    return "dark";
  }
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;

  if (luminance > 150) return "light";
  // X Dim background is rgb(21, 32, 43) -> distinctly bluish dark
  if (b - r >= 12 && b >= 32) return "dim";
  return "dark";
}

export class ThemeObserver {
  private preference: ThemePreference;
  private current: ResolvedTheme = "dark";
  private observer: MutationObserver | null = null;
  private listeners = new Set<(theme: ResolvedTheme) => void>();

  constructor(initialPref: ThemePreference) {
    this.preference = initialPref;
  }

  start(): void {
    this.recompute();
    if (typeof MutationObserver === "undefined") return;

    const target = document.body || document.documentElement;
    if (!target) return;

    this.observer = new MutationObserver(() => this.recompute());
    this.observer.observe(target, {
      attributes: true,
      attributeFilter: ["style", "class", "data-theme"],
    });
    if (document.documentElement && document.documentElement !== target) {
      this.observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["style", "class", "data-theme"],
      });
    }
  }

  setPreference(pref: ThemePreference): void {
    this.preference = pref;
    this.recompute();
  }

  getTheme(): ResolvedTheme {
    return this.current;
  }

  onChange(cb: (theme: ResolvedTheme) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  recompute(): ResolvedTheme {
    let next: ResolvedTheme;
    if (this.preference !== "auto") {
      next = this.preference;
    } else if (typeof document !== "undefined" && typeof getComputedStyle === "function") {
      const bodyBg = document.body ? getComputedStyle(document.body).backgroundColor : "";
      const htmlBg = document.documentElement
        ? getComputedStyle(document.documentElement).backgroundColor
        : "";
      const effectiveBg =
        bodyBg && bodyBg !== "rgba(0, 0, 0, 0)" && bodyBg !== "transparent" ? bodyBg : htmlBg;
      next = classifyXBackgroundColor(effectiveBg);
    } else {
      next = "dark";
    }

    if (next !== this.current) {
      this.current = next;
      for (const cb of this.listeners) {
        try {
          cb(next);
        } catch {
          // ignore
        }
      }
    }
    return this.current;
  }

  destroy(): void {
    this.observer?.disconnect();
    this.observer = null;
  }
}

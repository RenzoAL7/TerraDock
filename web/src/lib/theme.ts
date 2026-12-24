import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";
const THEME_KEY = "terradock.theme";

/**
 * Light and dark theme of one page. The choice is stored only when the user
 * makes it; until then the page uses `fallback`. `browserColors` tints the
 * browser's own bar.
 */
export function createTheme(
  fallback: Theme,
  browserColors: Record<Theme, string>,
) {
  const listeners = new Set<() => void>();
  let current: Theme = fallback;
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") current = stored;
  } catch {
    /* preference is optional */
  }

  /** Puts the theme on <html>, where the color tokens of the CSS read it. */
  function apply() {
    document.documentElement.dataset.theme = current;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", browserColors[current]);
  }

  function toggle() {
    current = current === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, current);
    } catch {
      /* preference is optional */
    }
    apply();
    listeners.forEach((listener) => listener());
  }

  function useTheme(): Theme {
    return useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => current,
    );
  }

  return { apply, toggle, useTheme };
}

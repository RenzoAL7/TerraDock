import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";
const THEME_KEY = "terradock.theme";
const listeners = new Set<() => void>();

function stored(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}
let current: Theme = stored();

/** Puts the theme on <html>, where the color tokens of styles.css read it. */
export function applyTheme() {
  document.documentElement.dataset.theme = current;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", current === "dark" ? "#090a1a" : "#ffffff");
}

export function toggleTheme() {
  current = current === "dark" ? "light" : "dark";
  try {
    localStorage.setItem(THEME_KEY, current);
  } catch {
    /* preference is optional */
  }
  applyTheme();
  listeners.forEach((listener) => listener());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}

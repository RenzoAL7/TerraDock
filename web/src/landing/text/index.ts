import { createContext, use } from "react";
import { en } from "./en";
import { es } from "./es";
import type { Language } from "./types";

export type { Language } from "./types";
export const texts = { es, en };

export const TextContext = createContext(es);
export const useText = () => use(TextContext);

/** The language each page declares in its <html lang>. */
export const pageLanguage = (): Language =>
  document.documentElement.lang === "en" ? "en" : "es";

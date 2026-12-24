import { createTheme } from "../lib/theme";

/** The public site opens in light; the visitor can switch to dark. */
export const {
  apply: applySiteTheme,
  toggle: toggleSiteTheme,
  useTheme: useSiteTheme,
} = createTheme("light", { dark: "#131519", light: "#ffffff" });

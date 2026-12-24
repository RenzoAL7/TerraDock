import { createTheme } from "../lib/theme";

export const {
  apply: applyTheme,
  toggle: toggleTheme,
  useTheme,
} = createTheme("light", { dark: "#181b20", light: "#ffffff" });

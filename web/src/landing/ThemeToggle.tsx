import { Moon, Sun } from "lucide-react";
import { toggleSiteTheme, useSiteTheme } from "./siteTheme";
import { useText } from "./text";

export function ThemeToggle() {
  const { theme } = useText();
  const dark = useSiteTheme() === "dark";
  const label = dark ? theme.light : theme.dark;
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={label}
      title={label}
      onClick={toggleSiteTheme}
    >
      {dark ? (
        <Sun size={18} aria-hidden="true" />
      ) : (
        <Moon size={18} aria-hidden="true" />
      )}
    </button>
  );
}

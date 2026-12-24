import { Moon, Sun } from "lucide-react";
import { toggleSiteTheme, useSiteTheme } from "./siteTheme";

export function ThemeToggle() {
  const dark = useSiteTheme() === "dark";
  const label = dark ? "Usar tema claro" : "Usar tema oscuro";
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

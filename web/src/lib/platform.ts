/** Name of the shortcut modifier on this machine: ⌘ on Apple, Ctrl elsewhere. */
export const MOD = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? "")
  ? "⌘"
  : "Ctrl";
/** How "redo" is usually pressed on this machine. */
export const REDO_KEYS = MOD === "⌘" ? "⇧ ⌘ Z" : "Ctrl Y";

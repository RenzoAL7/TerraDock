/** Folders opened from this browser, newest first. Only their paths are kept. */
export interface RecentProject {
  name: string;
  path: string;
}

const RECENT_KEY = "terradock.recent";
const LIMIT = 6;

function isRecent(value: unknown): value is RecentProject {
  const item = value as Partial<RecentProject> | null;
  return typeof item?.name === "string" && typeof item.path === "string";
}

export function withRecent(
  list: readonly RecentProject[],
  entry: RecentProject,
): RecentProject[] {
  return [entry, ...list.filter((r) => r.path !== entry.path)].slice(0, LIMIT);
}

/** The server only opens folders inside its root: others would always fail. */
export function insideRoot(path: string, root: string): boolean {
  if (path === root) return true;
  const separator = root.includes("\\") ? "\\" : "/";
  return path.startsWith(
    root.endsWith(separator) ? root : `${root}${separator}`,
  );
}

export function readRecent(): RecentProject[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter(isRecent).slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

export function writeRecent(list: readonly RecentProject[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* the list is a convenience */
  }
}

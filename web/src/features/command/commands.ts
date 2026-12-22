import type { ReactNode } from "react";

export interface Command {
  id: string;
  group: "Acciones" | "Recursos" | "Archivos" | "Recientes";
  label: string;
  /** Secondary text: the address of a resource, the folder of a project. */
  detail?: string;
  /** Extra words that find it, never shown. */
  keywords?: string;
  shortcut?: string;
  icon: ReactNode;
  run: () => void;
}

const LIMIT = 40;
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** 0 when the label starts with the query; higher is a weaker match. */
function rank(command: Command, terms: string[], query: string) {
  const label = fold(command.label);
  const all = `${label} ${fold(command.detail ?? "")} ${fold(command.keywords ?? "")}`;
  if (!terms.every((term) => all.includes(term))) return -1;
  if (label.startsWith(query)) return 0;
  return terms.every((term) => label.includes(term)) ? 1 : 2;
}

/**
 * Commands matching every word of `query`, ignoring case and accents, best
 * matches first. Without a query, everything in its original order.
 */
export function searchCommands(
  commands: readonly Command[],
  query: string,
): Command[] {
  const text = fold(query.trim());
  if (!text) return commands.slice(0, LIMIT);
  const terms = text.split(/\s+/);
  return commands
    .map((command) => ({ command, score: rank(command, terms, text) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => a.score - b.score)
    .slice(0, LIMIT)
    .map(({ command }) => command);
}

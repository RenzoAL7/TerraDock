import type { Arrangement } from "../features/architecture/arrangement";

/**
 * What can be undone from the diagram: moving things around, which only
 * changes the picture, and creating or editing resources, which changes the
 * text of a file. What is typed in the code has the editor's own history.
 */
interface StepBase {
  /** Completes "Deshacer: …". */
  label: string;
  /** Steps in a row with the same key are one (typing a value). */
  key?: string;
  /** When it was made, in ms. */
  at: number;
}
export interface LayoutStep extends StepBase {
  kind: "layout";
  before: Arrangement;
  after: Arrangement;
}
export interface TextStep extends StepBase {
  kind: "text";
  path: string;
  before: string;
  after: string;
  /** The resource this step created. */
  created?: string;
}
export type Step = LayoutStep | TextStep;
export interface History {
  past: Step[];
  future: Step[];
}

export const EMPTY: History = { past: [], future: [] };
const LIMIT = 100;
/** A pause longer than this starts another step. */
const PAUSE = 1_000;

const same = (a: Step) =>
  a.kind === "text"
    ? a.before === a.after
    : JSON.stringify(a.before) === JSON.stringify(a.after);

/** Adds what was just done. Whatever had been undone cannot be redone. */
export function record({ past }: History, step: Step): History {
  const last = past.at(-1);
  if (
    step.key &&
    last?.key === step.key &&
    last.kind === step.kind &&
    step.at - last.at < PAUSE
  ) {
    const joined = { ...step, before: last.before } as Step;
    const kept = past.slice(0, -1);
    return { past: same(joined) ? kept : [...kept, joined], future: [] };
  }
  if (same(step)) return { past, future: [] };
  return { past: [...past, step].slice(-LIMIT), future: [] };
}

/** Moves `step` (the last one, unless told) from done to undone. */
export function undone({ past, future }: History, step: Step): History {
  return { past: past.filter((s) => s !== step), future: [step, ...future] };
}
/** Moves `step` from undone back to done. */
export function redone({ past, future }: History, step: Step): History {
  return { past: [...past, step], future: future.filter((s) => s !== step) };
}
/** Forgets the steps that no longer apply. */
export const keep = (
  { past, future }: History,
  test: (step: Step) => boolean,
): History => ({ past: past.filter(test), future: future.filter(test) });

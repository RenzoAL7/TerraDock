import { describe, expect, it } from "vitest";
import {
  EMPTY,
  keep,
  record,
  redone,
  undone,
  type LayoutStep,
  type TextStep,
} from "./history";

const text = (before: string, after: string, extra = {}): TextStep => ({
  kind: "text",
  label: "cambiar instance_type",
  at: 0,
  path: "main.tf",
  before,
  after,
  ...extra,
});
const move = (x: number, extra = {}): LayoutStep => ({
  kind: "layout",
  label: "mover a",
  at: 0,
  before: { nodes: {}, lines: {} },
  after: {
    nodes: { a: { x, y: 0, width: 214, height: 96 } },
    lines: {},
  },
  ...extra,
});

describe("diagram history", () => {
  it("goes back and forward, and forgets what was undone after a new change", () => {
    const [one, two, three] = [move(1), move(2), move(3)];
    let history = record(record(EMPTY, one), two);
    history = undone(history, two);
    expect(history).toEqual({ past: [one], future: [two] });
    history = undone(history, one);
    expect(history.future).toEqual([one, two]);
    history = redone(history, one);
    expect(history).toEqual({ past: [one], future: [two] });
    expect(record(history, three)).toEqual({ past: [one, three], future: [] });
  });

  it("joins the values typed in a row in the same field, and nothing else", () => {
    const key = "aws_instance.a:instance_type";
    let history = record(EMPTY, text("a", "ab", { key, at: 0 }));
    history = record(history, text("ab", "abc", { key, at: 500 }));
    expect(history.past).toHaveLength(1);
    expect(history.past[0]).toMatchObject({ before: "a", after: "abc" });
    // After a pause, another field, or a drag: another step.
    history = record(history, text("abc", "abcd", { key, at: 5_000 }));
    history = record(history, text("abcd", "x", { key: "other", at: 5_100 }));
    history = record(history, move(1, { at: 5_200 }));
    history = record(history, move(2, { at: 5_300 }));
    expect(history.past).toHaveLength(5);
  });

  it("does not keep a change that ends where it began", () => {
    const key = "k";
    const typed = record(EMPTY, text("a", "ab", { key }));
    expect(record(typed, text("ab", "a", { key })).past).toEqual([]);
    expect(record(EMPTY, text("a", "a")).past).toEqual([]);
    expect(
      record(EMPTY, move(1, { after: { nodes: {}, lines: {} } })).past,
    ).toEqual([]);
  });

  it("can undo a step that is not the last, and drop some", () => {
    const [one, two] = [text("a", "b"), move(2)];
    const history = undone(record(record(EMPTY, one), two), one);
    expect(history).toEqual({ past: [two], future: [one] });
    expect(keep(history, (s) => s.kind === "text")).toEqual({
      past: [],
      future: [one],
    });
  });

  it("has a limit", () => {
    let history = EMPTY;
    for (let i = 1; i <= 130; i++) history = record(history, move(i));
    expect(history.past).toHaveLength(100);
  });
});

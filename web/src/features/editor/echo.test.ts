import { describe, expect, it } from "vitest";
import { Echoes } from "./echo";

describe("the text that comes back to the editor", () => {
  it("is recognized, also late or with some texts skipped", () => {
    const echoes = new Echoes();
    for (const text of ["a", "ab", "abc", "abcd"]) echoes.send(text);
    expect(echoes.receive("ab")).toBe(true);
    expect(echoes.receive("abcd")).toBe(true);
  });

  it("is a change from outside when the editor did not send it", () => {
    const echoes = new Echoes();
    echoes.send("a");
    expect(echoes.receive("from disk")).toBe(false);
    // Going back to an earlier text is a change too: undo, for example.
    expect(echoes.receive("a")).toBe(false);
  });

  it("counts each text once", () => {
    const echoes = new Echoes();
    echoes.send("a");
    echoes.send("ab");
    expect(echoes.receive("ab")).toBe(true);
    expect(echoes.receive("a")).toBe(false);
    expect(echoes.receive("ab")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { examples } from "../demo/examples";
import { iconImages } from "../lib/iconImages";
import {
  CARD,
  diagrams,
  multicloud,
  PERSON,
  singleCloud,
  WIDTH,
  type ArchitectureId,
} from "./diagrams";
import { texts } from "./text";

const ids: ArchitectureId[] = [...singleCloud, ...multicloud];
const codeOf = (id: ArchitectureId) =>
  examples.find((example) => example.id === id)!.content;

/** The keys and the length of every list, without the words. */
const shapeOf = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(shapeOf)
    : value && typeof value === "object" && !("$$typeof" in value)
      ? Object.fromEntries(
          Object.entries(value).map(([key, inner]) => [key, shapeOf(inner)]),
        )
      : typeof value;

describe("the languages of the landing", () => {
  it("say the same things", () => {
    expect(shapeOf(texts.en)).toEqual(shapeOf(texts.es));
  });

  it("give each section its own address", () => {
    for (const { sections } of Object.values(texts)) {
      const names = Object.values(sections);
      expect(new Set(names).size).toBe(names.length);
      for (const name of names) expect(name).toMatch(/^[a-z-]+$/);
    }
  });
});

describe.each(ids)("the drawing of %s", (id) => {
  const { height, groups, pieces, links } = diagrams[id];

  it("opens an example of the demo that uses the same clouds", () => {
    const code = codeOf(id);
    const clouds = groups.flatMap((group) =>
      group.kind === "cloud" ? [group.name] : [],
    );
    expect(clouds.includes("AWS")).toBe(/^resource "aws_/m.test(code));
    expect(clouds.includes("Oracle Cloud")).toBe(/^resource "oci_/m.test(code));
    expect(clouds).toHaveLength(
      (multicloud as readonly string[]).includes(id) ? 2 : 1,
    );
  });

  it("has a name for each piece and each label, in every language", () => {
    const labels = links.flatMap(({ label }) => label ?? []);
    for (const { architectures } of Object.values(texts)) {
      const text = architectures.items[id];
      expect(Object.keys(text.nodes)).toEqual(pieces.map((piece) => piece.id));
      expect(Object.keys(text.links ?? {})).toEqual(labels);
    }
  });

  it("keeps the pieces apart, inside the canvas and with their icon", () => {
    const boxes = pieces.map((piece) => ({
      ...piece,
      ...(piece.icon ? CARD : PERSON),
    }));
    for (const box of [...groups, ...boxes]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(WIDTH);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      if ("icon" in box && box.icon)
        expect(iconImages).toHaveProperty([box.icon]);
    }
    for (const [index, a] of boxes.entries())
      for (const b of boxes.slice(index + 1))
        expect(
          a.x + a.width < b.x ||
            b.x + b.width < a.x ||
            a.y + a.height < b.y ||
            b.y + b.height < a.y,
          `${a.id} and ${b.id}`,
        ).toBe(true);
    for (const { from, to } of links)
      for (const end of [from, to])
        expect(pieces.map((piece) => piece.id)).toContain(end);
  });
});

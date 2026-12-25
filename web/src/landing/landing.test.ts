import { describe, expect, it } from "vitest";
import { examples } from "../demo/examples";
import { review } from "../demo/lesson/firstNetwork";
import { practiceTexts } from "../features/analysis/practices";
import catalog from "../features/editor/catalog.json";
import { resourceExplanations } from "../lib/explanations";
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
import { projects } from "./Curtain";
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

describe("what the landing shows of the app", () => {
  const { explain, practices } = texts.es.features;

  it("is what the app says", () => {
    expect(explain.sample).toBe(resourceExplanations.aws_subnet.summary);
    const all = Object.values(practiceTexts);
    for (const { text, area } of practices.todos)
      expect(all).toContainEqual(expect.objectContaining({ todo: text, area }));
    for (const text of practices.dones)
      expect(all.map(({ done }) => done)).toContain(text);
  });

  it("counts the checks there are", () => {
    expect(practices.title).toMatch(/^Doce /);
    expect(Object.keys(practiceTexts)).toHaveLength(12);
  });
});

describe("the code the site shows", () => {
  // As `terraform fmt` leaves it: arguments in a row have their `=` in a column.
  const misaligned = (code: string) => {
    const lines = code.split("\n");
    const equals = lines.map((line) => {
      const [, start, value] = /^(\s+\w+ +)=\s(.*)$/.exec(line) ?? [];
      return start && !/[[{(]$/.test(value) ? start.length : undefined;
    });
    return lines.filter(
      (_, i) =>
        i > 0 && equals[i] && equals[i - 1] && equals[i] !== equals[i - 1],
    );
  };

  it("is aligned", () => {
    for (const { id, content } of examples)
      expect(misaligned(content), id).toEqual([]);
    for (const { title, solution } of review([], ""))
      expect(misaligned(solution), title).toEqual([]);
    for (const { cloud, network, subnet, server, linked, alone } of projects)
      for (const { code } of [network, subnet, server, linked, alone])
        expect(misaligned(code), cloud).toEqual([]);
    expect(misaligned("a {\n  b = 1\n  long = 2\n}")).toHaveLength(1);
  });
});

describe("the project of the curtain", () => {
  it("shows real types and arguments, with their official icon", () => {
    const blocks: Record<string, string> = catalog.blocks;
    for (const { cloud, network, subnet, server, linked, alone } of projects)
      for (const { code, icon } of [network, subnet, server, linked, alone]) {
        const type = /^resource "(\w+)"/.exec(code)![1];
        expect(iconImages, cloud).toHaveProperty([icon]);
        const known = (blocks[type] ?? "")
          .split(" ")
          .map((name) => name.replace(/[!?~{]+$/, ""));
        for (const [, name] of code.matchAll(/^ {2}(\w+)/gm))
          expect(known, type).toContain(name);
      }
  });

  it("joins the first piece outside with what its code names", () => {
    for (const { linked, ...project } of projects) {
      const [, type, name] = /^resource "(\w+)" "(\w+)"/.exec(
        project[linked.to].code,
      )!;
      expect(linked.code).toContain(`${type}.${name}.id`);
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
    expect(clouds.includes("Azure")).toBe(/^resource "azurerm_/m.test(code));
    expect(clouds.includes("Google Cloud")).toBe(
      /^resource "google_/m.test(code),
    );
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

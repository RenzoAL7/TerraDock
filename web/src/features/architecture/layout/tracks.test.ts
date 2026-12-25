import type { Edge } from "@xyflow/react";
import { describe, expect, it } from "vitest";
import type { Resource, ResourceEdge } from "../../../lib/types";
import { buildGraph } from "../graph";
import type { Point } from "./geometry";
import { routeEdges, routePath } from "./route";
import { largeProject, reference, resource, webApp } from "./testFixtures";
import { bridges } from "./tracks";

const layered = (resources: Resource[], edges: ResourceEdge[]) =>
  buildGraph(resources, edges, "", "", "layered");

/** Stretches of lines of different sources that run on top of each other. */
function onTop(edges: Edge[], routes: Map<string, Point[]>, closer = 3) {
  const stretches = edges.flatMap(({ id, source }) =>
    routes.get(id)!.flatMap((b, i, points) => {
      const a = points[i - 1];
      if (!a) return [];
      const vertical = a.x === b.x;
      return [
        {
          id,
          source,
          vertical,
          at: vertical ? a.x : a.y,
          from: vertical ? Math.min(a.y, b.y) : Math.min(a.x, b.x),
          to: vertical ? Math.max(a.y, b.y) : Math.max(a.x, b.x),
        },
      ];
    }),
  );
  const found: string[] = [];
  stretches.forEach((a, i) => {
    for (const b of stretches.slice(i + 1))
      if (
        a.source !== b.source &&
        a.vertical === b.vertical &&
        Math.abs(a.at - b.at) < closer &&
        Math.min(a.to, b.to) - Math.max(a.from, b.from) > 2
      )
        found.push(`${a.id} on ${b.id}`);
  });
  return found;
}

/** Two sources that feed the same three cards: a tangle, if drawn as one. */
const shared = () => {
  const from = ["aws_iam_role.a", "aws_s3_bucket.b"];
  const to = ["aws_instance.x", "aws_instance.y", "aws_instance.z"];
  return layered(
    [...from, ...to].map((id) => resource(id)),
    from.flatMap((a) => to.map((b) => reference(a, b))),
  );
};

describe("tracks", () => {
  it("never runs two sources on top of each other", () => {
    for (const { nodes, edges } of [
      layered(webApp().resources, webApp().edges),
      shared(),
    ])
      expect(onTop(edges, routeEdges(nodes, edges))).toEqual([]);
    // Fifteen variables through one gap: closer together, still apart.
    const { nodes, edges } = layered(
      largeProject(300).resources,
      largeProject(300).edges,
    );
    expect(onTop(edges, routeEdges(nodes, edges), 1.5)).toEqual([]);
  });

  it("keeps the lines of random projects apart", () => {
    let seed = 11;
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let round = 0; round < 30; round++) {
      const ids = Array.from({ length: 12 }, (_, i) =>
        i < 3 ? `var.v${i}` : `aws_instance.i${i}`,
      );
      const pairs = new Set<string>();
      for (let i = 0; i < 16; i++) {
        const b = 3 + random(9);
        const a = random(b);
        if (a !== b) pairs.add(`${a}:${b}`);
      }
      const { nodes, edges } = layered(
        ids.map((id) => resource(id)),
        [...pairs].map((pair) => {
          const [a, b] = pair.split(":").map(Number);
          return reference(ids[a], ids[b]);
        }),
      );
      expect(onTop(edges, routeEdges(nodes, edges)), `${round}`).toEqual([]);
    }
  });

  it("shares the way of one source, and arrives at different points", () => {
    const { nodes, edges } = shared();
    const routes = routeEdges(nodes, edges);
    for (const source of ["aws_iam_role.a", "aws_s3_bucket.b"]) {
      const lines = edges
        .filter((edge) => edge.source === source)
        .map((edge) => routes.get(edge.id)!);
      // All leave by the same point, on the same track.
      expect(new Set(lines.map((line) => JSON.stringify(line[0]))).size).toBe(
        1,
      );
      expect(
        new Set(lines.filter((l) => l.length > 2).map((l) => l[1].y)).size,
      ).toBe(1);
    }
    for (const target of ["x", "y", "z"]) {
      const ends = edges
        .filter((edge) => edge.target === `aws_instance.${target}`)
        .map((edge) => routes.get(edge.id)!.at(-1)!);
      expect(ends[0].y).toBe(ends[1].y);
      expect(Math.abs(ends[0].x - ends[1].x)).toBeGreaterThanOrEqual(10);
    }
  });

  it("crosses with a bridge only the lines of other sources", () => {
    const routes = new Map<string, Point[]>([
      [
        "a",
        [
          { x: 0, y: 50 },
          { x: 200, y: 50 },
        ],
      ],
      [
        "b",
        [
          { x: 60, y: 0 },
          { x: 60, y: 100 },
        ],
      ],
      [
        "same",
        [
          { x: 120, y: 0 },
          { x: 120, y: 100 },
        ],
      ],
    ]);
    const sources = new Map([
      ["a", "one"],
      ["b", "two"],
      ["same", "one"],
    ]);
    const over = bridges(routes, sources);
    expect([...over]).toEqual([["a", [{ x: 60, y: 50 }]]]);
    // Up to the bridge, over the line, and on.
    expect(routePath(routes.get("a")!, over.get("a"))).toBe(
      "M0 50L56 50A4 4 0 0 1 60 46A4 4 0 0 1 64 50L200 50M195 46.5L200 50L195 53.5",
    );
    expect(routePath(routes.get("b")!)).toBe(
      "M60 0L60 100M56.5 95L60 100L63.5 95",
    );
  });

  it("joins the bridges over lines that are too close", () => {
    const line = [
      { x: 0, y: 50 },
      { x: 200, y: 50 },
    ];
    const path = routePath(line, [
      { x: 66, y: 50 },
      { x: 60, y: 50 },
    ]);
    expect(path).toContain("L56 50A4 4 0 0 1 60 46L66 46A4 4 0 0 1 70 50");
  });
});

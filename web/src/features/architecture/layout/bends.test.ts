import { describe, expect, it } from "vitest";
import { arrange, arrangementOf } from "../arrangement";
import { buildGraph, type ResourceNode } from "../graph";
import {
  bendLine,
  bendOf,
  cardsOf,
  isMovable,
  moveStretch,
  runsOverCard,
  withBends,
} from "./bends";
import { createRouter, routeEdges } from "./route";
import { largeProject, reference, resource, webApp } from "./testFixtures";

const project = webApp();
const graph = () =>
  buildGraph(project.resources, project.edges, "", "", "layered");

describe("lines placed by hand", () => {
  const line = [
    { x: 100, y: 0 },
    { x: 100, y: 40 },
    { x: 300, y: 40 },
    { x: 300, y: 200 },
  ];

  it("moves a stretch sideways and keeps both ends", () => {
    expect(moveStretch(line, 1, 90)).toEqual([
      { x: 100, y: 0 },
      { x: 100, y: 90 },
      { x: 300, y: 90 },
      { x: 300, y: 200 },
    ]);
  });

  it("leaves a short piece at the node when its own stretch is moved", () => {
    expect(moveStretch(line, 2, 360)).toEqual([
      { x: 100, y: 0 },
      { x: 100, y: 40 },
      { x: 360, y: 40 },
      { x: 360, y: 188 },
      { x: 300, y: 188 },
      { x: 300, y: 200 },
    ]);
    const straight = [
      { x: 10, y: 0 },
      { x: 10, y: 100 },
    ];
    expect(moveStretch(straight, 0, 60)).toEqual([
      { x: 10, y: 0 },
      { x: 10, y: 12 },
      { x: 60, y: 12 },
      { x: 60, y: 88 },
      { x: 10, y: 88 },
      { x: 10, y: 100 },
    ]);
    // Back near its place, it is one straight line again.
    expect(moveStretch(moveStretch(straight, 0, 60), 2, 13)).toEqual(straight);
  });

  it("does not offer the short pieces at the nodes", () => {
    const short = [{ x: 100, y: 28 }, ...line.slice(1)];
    expect([0, 1, 2].map((i) => isMovable(short, i))).toEqual([
      false,
      true,
      true,
    ]);
  });

  it("follows its nodes: the ends move, and both together move it all", () => {
    const bend = bendOf(moveStretch(line, 1, 90));
    expect(bendLine(line, bend)).toEqual(moveStretch(line, 1, 90));
    const sourceMoved = [{ x: 150, y: 0 }, { x: 150, y: 40 }, ...line.slice(2)];
    expect(bendLine(sourceMoved, bend)![1]).toEqual({ x: 150, y: 90 });
    const both = line.map((p) => ({ x: p.x + 20, y: p.y + 30 }));
    expect(bendLine(both, bend)![1]).toEqual({ x: 120, y: 120 });
  });

  it("gives way while a card is on it, and comes back after", () => {
    const { nodes, edges } = buildGraph(
      [
        resource("aws_instance.a"),
        resource("aws_instance.b"),
        resource("aws_s3_bucket.c"),
      ],
      [reference("aws_instance.a", "aws_instance.b")],
      "",
      "",
      "layered",
    );
    const at = (id: string, x: number, y: number) => {
      nodes.find((n) => n.id === id)!.position = { x, y };
    };
    at("aws_instance.a", 0, 0);
    at("aws_instance.b", 0, 400);
    at("aws_s3_bucket.c", 1000, 0);
    const auto = routeEdges(nodes, edges);
    const id = edges[0].id;
    const placed = moveStretch(auto.get(id)!, 0, 300);
    const bends = { [id]: bendOf(placed) };
    expect(withBends(auto, bends, nodes, edges).get(id)).toEqual(placed);
    at("aws_s3_bucket.c", 200, 200);
    const now = routeEdges(nodes, edges);
    const shown = withBends(now, bends, nodes, edges).get(id)!;
    expect(shown).toEqual(now.get(id));
    expect(
      runsOverCard(shown, cardsOf(nodes), "aws_instance.a", "aws_instance.b"),
    ).toBe(false);
    at("aws_s3_bucket.c", 1000, 0);
    expect(withBends(auto, bends, nodes, edges).get(id)).toEqual(placed);
  });

  it("knows the automatic lines of the example are clear of the cards", () => {
    const { nodes, edges } = graph();
    const routes = routeEdges(nodes, edges);
    const cards = cardsOf(nodes);
    for (const { id, source, target } of edges)
      expect(runsOverCard(routes.get(id)!, cards, source, target), id).toBe(
        false,
      );
  });
});

describe("arrange", () => {
  it("puts everything back where it was", () => {
    const { nodes } = graph();
    const before = arrangementOf(nodes, {});
    const moved = nodes.map((n, i) => ({
      ...n,
      position: { x: n.position.x + i, y: n.position.y + 7 },
    }));
    expect(arrange(moved, before)).toEqual(nodes);
  });

  it("keeps a resource created since", () => {
    const { nodes } = graph();
    const before = arrangementOf(nodes.slice(0, -1), {});
    const next = arrange(nodes, before);
    expect(next.map((n) => n.id)).toEqual(nodes.map((n) => n.id));
  });
});

describe("createRouter", () => {
  const shift = (nodes: ResourceNode[], id: string, x: number, y: number) =>
    nodes.map((n) =>
      n.id === id
        ? { ...n, position: { x: n.position.x + x, y: n.position.y + y } }
        : n,
    );

  it("gives the same answer as starting again, whatever is dragged", () => {
    const { nodes, edges } = graph();
    const route = createRouter();
    let now = nodes;
    route(now, edges);
    let seed = 7;
    const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    for (let i = 0; i < 120; i++) {
      now = shift(
        now,
        nodes[random(nodes.length)].id,
        random(240) - 120,
        random(240) - 120,
      );
      const some = i % 5 ? edges : edges.slice(random(4));
      expect(route(now, some)).toEqual(routeEdges(now, some));
    }
  });

  it("drags a card among 1000 resources without looking for every line", () => {
    const { resources, edges: relations } = largeProject(1000);
    const { nodes, edges } = buildGraph(
      resources,
      relations,
      "",
      "",
      "layered",
    );
    const route = createRouter();
    const first = route(nodes, edges);
    const card = nodes.find((n) => n.type !== "scope")!;
    let best = Infinity;
    let now = nodes;
    for (let i = 0; i < 8; i++) {
      now = shift(now, card.id, 3, 2);
      const started = performance.now();
      const next = route(now, edges);
      best = Math.min(best, performance.now() - started);
      // The untouched lines are the same arrays: nothing draws them again.
      const kept = [...next].filter(([id, line]) => first.get(id) === line);
      expect(kept.length).toBeGreaterThan(edges.length * 0.8);
    }
    expect(best).toBeLessThan(120);
  });
});

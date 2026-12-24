import { describe, expect, it } from "vitest";
import { buildGraph, type ResourceNode } from "../graph";
import { absoluteBoxes, type Point } from "./geometry";
import { routeEdges, routePath } from "./route";
import { largeProject, reference, resource, webApp } from "./testFixtures";

type Project = ReturnType<typeof webApp>;
const layered = ({ resources, edges }: Project) =>
  buildGraph(resources, edges, "", "", "layered");

/** "reference over card" for each line that runs over a card. */
function overCards(nodes: ResourceNode[], routes: Map<string, Point[]>) {
  const cards = absoluteBoxes(nodes).filter((b) => b.node.type !== "scope");
  const found: string[] = [];
  for (const [id, points] of routes)
    for (const card of cards)
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        if (
          Math.max(a.x, b.x) > card.x &&
          Math.min(a.x, b.x) < card.x + card.width &&
          Math.max(a.y, b.y) > card.y &&
          Math.min(a.y, b.y) < card.y + card.height
        )
          found.push(`${id} over ${card.node.id}`);
      }
  return found;
}

describe("routeEdges", () => {
  it("draws no line over a card in the example a new user sees", () => {
    const { nodes, edges } = layered(webApp());
    const routes = routeEdges(nodes, edges);
    expect(routes.size).toBe(edges.length);
    expect(overCards(nodes, routes)).toEqual([]);
    // Only horizontal and vertical runs.
    for (const points of routes.values())
      for (let i = 1; i < points.length; i++)
        expect(
          points[i].x === points[i - 1].x || points[i].y === points[i - 1].y,
        ).toBe(true);
  });

  it.each([300, 1000])(
    "draws no line over a card with %i resources",
    (count) => {
      const { nodes, edges } = layered(largeProject(count));
      expect(overCards(nodes, routeEdges(nodes, edges))).toEqual([]);
    },
  );

  it("goes around a card dragged into the way", () => {
    const { nodes, edges } = layered({
      resources: [
        resource("aws_instance.a"),
        resource("aws_instance.b"),
        resource("aws_s3_bucket.moved"),
      ],
      edges: [reference("aws_instance.a", "aws_instance.b")],
    });
    const at = (id: string) => nodes.find((n) => n.id === id)!;
    at("aws_instance.b").position = { x: 20, y: 500 };
    at("aws_instance.a").position = { x: 20, y: 30 };
    at("aws_s3_bucket.moved").position = { x: 60, y: 260 };
    const routes = routeEdges(nodes, edges);
    expect(overCards(nodes, routes)).toEqual([]);
    const points = [...routes.values()][0];
    expect(points[0]).toEqual({ x: 127, y: 126 });
    expect(points.at(-1)).toEqual({ x: 127, y: 500 });
    expect(points.length).toBeGreaterThan(2);
  });

  it("still draws a reference between cards left on top of each other", () => {
    const { nodes, edges } = layered({
      resources: [resource("aws_instance.a"), resource("aws_instance.b")],
      edges: [reference("aws_instance.a", "aws_instance.b")],
    });
    for (const node of nodes) node.position = { x: 40, y: 40 };
    const points = [...routeEdges(nodes, edges).values()][0];
    expect(points.length).toBeGreaterThan(1);
    expect(routePath(points)).toMatch(/^M[\d.]+ [\d.]+/);
  });

  it("leaves a variable by its side and rounds the corners", () => {
    const { nodes, edges } = layered(webApp());
    const box = absoluteBoxes(nodes).find((b) => b.node.id === "var.ami_id")!;
    const points = routeEdges(nodes, edges).get(
      "var.ami_id:aws_instance.app_a",
    )!;
    expect(points[0]).toEqual({ x: box.x + box.width, y: box.y + 48 });
    expect(routePath(points).match(/Q/g)).toHaveLength(points.length - 2);
  });
});

describe("routeEdges timing (Node)", () => {
  // The best of several runs, like the layout: noise only makes a run slower.
  // About ten times what it takes, so a busy machine does not fail: this is
  // for noticing an algorithm that no longer scales.
  it.each([
    [300, 120],
    [1000, 1000],
  ])("routes %i resources in less than %i ms", (count, limit) => {
    const { nodes, edges } = layered(largeProject(count));
    let best = Infinity;
    for (let run = 0; run < 6; run++) {
      const started = performance.now();
      routeEdges(nodes, edges);
      best = Math.min(best, performance.now() - started);
    }
    expect(best).toBeLessThan(limit);
  });
});

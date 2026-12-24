import type { Edge } from "@xyflow/react";
import type { ResourceNode } from "../graph";
import { absoluteBoxes, type Box, type Point } from "./geometry";
import { inside, grow, simplify } from "./route";

/**
 * The shape a person gave to a line. A line is a chain of horizontal and
 * vertical stretches; the first and the last belong to the nodes, and each of
 * the others is one number: its height if horizontal, its x if vertical.
 */
export interface Bend {
  stretches: number[];
  /** Where the ends were: moving both nodes together moves the line too. */
  from: Point;
  to: Point;
}
export type Bends = Record<string, Bend>;

/** Free space a line placed by hand leaves around a card. */
const GAP = 4;
/** Length of the piece left at a node when its own stretch is moved. */
const STUB = 12;
/** Closer than this, a stretch joins the next parallel one. */
const SNAP = 6;

const isVertical = (a: Point, b: Point) => a.x === b.x;
/** The number that places each stretch of a line. */
const coordinates = (points: Point[]) =>
  points
    .slice(1)
    .map((p, i) => (isVertical(points[i], p) ? points[i].x : points[i].y));

function build(start: Point, end: Point, vertical: boolean, list: number[]) {
  const corners = list
    .slice(1)
    .map((next, i) =>
      (i % 2 === 0) === vertical
        ? { x: list[i], y: next }
        : { x: next, y: list[i] },
    );
  return simplify([start, ...corners, end]);
}

export function bendOf(points: Point[]): Bend {
  return {
    stretches: coordinates(points).slice(1, -1),
    from: points[0],
    to: points.at(-1)!,
  };
}

/** The line `bend` gives between the ends of the automatic one, if any. */
export function bendLine(auto: Point[], bend: Bend): Point[] | null {
  if (auto.length < 2) return null;
  const start = auto[0],
    end = auto.at(-1)!;
  const vertical = isVertical(start, auto[1]);
  const endsVertical = isVertical(auto.at(-2)!, end);
  const count = bend.stretches.length + 2;
  if ((count % 2 === 1 ? vertical : !vertical) !== endsVertical) return null;
  // Both ends moved alike (their VPC was dragged): so does the line.
  const move = { x: start.x - bend.from.x, y: start.y - bend.from.y };
  const along =
    Math.abs(end.x - bend.to.x - move.x) < 1 &&
    Math.abs(end.y - bend.to.y - move.y) < 1;
  const stretches = bend.stretches.map((value, i) =>
    along ? value + ((i % 2 === 1) === vertical ? move.x : move.y) : value,
  );
  return build(start, end, vertical, [
    vertical ? start.x : start.y,
    ...stretches,
    endsVertical ? end.x : end.y,
  ]);
}

/** Stretches that can be dragged: not the short pieces at the nodes. */
export function isMovable(points: Point[], index: number): boolean {
  const a = points[index],
    b = points[index + 1];
  if (!a || !b) return false;
  const atNode = index === 0 || index === points.length - 2;
  return !atNode || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > STUB * 3;
}

/** The line with stretch `index` moved to `value`, still from node to node. */
export function moveStretch(
  points: Point[],
  index: number,
  value: number,
): Point[] {
  const start = points[0],
    end = points.at(-1)!;
  const vertical = isVertical(start, points[1]);
  const list = coordinates(points);
  const last = list.length - 1;
  // Next to a parallel stretch it becomes part of it, without a tiny step.
  for (const near of [list[index - 2], list[index + 2], list[index]])
    if (near !== undefined && Math.abs(near - value) <= SNAP) value = near;
  value = Math.round(value);
  /** A point of the first or last stretch, just off its node. */
  const off = (node: Point, next: Point) =>
    isVertical(node, next)
      ? node.y + Math.sign(next.y - node.y) * STUB
      : node.x + Math.sign(next.x - node.x) * STUB;
  const moved = [
    ...list.slice(0, index),
    ...(index === 0 ? [list[0], off(start, points[1])] : []),
    value,
    ...(index === last ? [off(end, points.at(-2)!), list[last]] : []),
    ...list.slice(index + 1),
  ];
  return build(start, end, vertical, moved);
}

/** Whether the line runs over a card, or turns too close to its own nodes. */
export function runsOverCard(
  points: Point[],
  cards: Box[],
  source: string,
  target: string,
): boolean {
  const last = points.length - 2;
  return cards.some((card) => {
    const id = card.node.id;
    const wide = grow(card, GAP);
    return points.slice(1).some((p, i) => {
      const touches =
        (i === 0 && id === source) || (i === last && id === target);
      return inside(points[i], p, touches ? card : wide) > 0;
    });
  });
}

export const cardsOf = (nodes: ResourceNode[]) =>
  absoluteBoxes(nodes).filter((box) => box.node.type !== "scope");

/**
 * The automatic lines, with the ones placed by hand in their place. A line
 * placed by hand gives way while a card is on it: nothing covers a resource.
 */
export function withBends(
  routes: Map<string, Point[]>,
  bends: Bends,
  nodes: ResourceNode[],
  edges: Pick<Edge, "id" | "source" | "target">[],
): Map<string, Point[]> {
  const bent = edges.filter((edge) => Object.hasOwn(bends, edge.id));
  if (!bent.length) return routes;
  const cards = cardsOf(nodes);
  const lines = new Map(routes);
  for (const { id, source, target } of bent) {
    const line = bendLine(routes.get(id) ?? [], bends[id]);
    if (line && !runsOverCard(line, cards, source, target)) lines.set(id, line);
  }
  return lines;
}

import type { Edge } from "@xyflow/react";
import type { ResourceNode } from "../graph";
import {
  absoluteBoxes,
  GAP,
  laneOf,
  simplify,
  type Box,
  type Point,
  type Rect,
} from "./geometry";
import { cloudFrames, tagOf } from "./clouds";
import { BRIDGE, separate, type Line } from "./tracks";

/**
 * Lines run through the middle of the gaps between nodes. They may pass
 * beside a card, never closer than CLEAR, and never over one.
 */
const LANE: Point = { x: GAP.x / 2, y: GAP.y / 2 };
const CLEAR = 8;
/** A corner costs as much as this many pixels: fewer corners read better. */
const CORNER = 30;
/** Extra cost per pixel over a heading's text, and across a container that
 * has neither end of the reference: possible, but only without a better way. */
const OVER_TEXT = 3;
const ACROSS = 0.6;
/** A line over its own container would seem to start inside it. */
const OVER_OWN = 3;
const RADIUS = 6;
/** Half the width and the height of the arrow at the end of a line. */
const ARROW: Point = { x: 3.5, y: 5 };

interface Port {
  /** On the border of the node. */
  edge: Point;
  /** Where the line is clear of the node and may turn. */
  out: Point;
  vertical: boolean;
}
interface Soft extends Rect {
  weight: number;
}
interface Scope {
  box: Rect;
  soft: Soft[];
  /** Free columns of the heading, between the name and the details. */
  columns: number[];
}

const isCard = (box: Box) => box.node.type !== "scope";
export const grow = (r: Rect, by: number): Rect => ({
  x: r.x - by,
  y: r.y - by,
  width: r.width + by * 2,
  height: r.height + by * 2,
});
const holds = (r: Rect, p: Point) =>
  p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height;

/** Pixels of the horizontal or vertical segment a-b inside the rectangle. */
export function inside(a: Point, b: Point, r: Rect): number {
  if (a.x === b.x) {
    if (a.x <= r.x || a.x >= r.x + r.width) return 0;
    const top = Math.max(Math.min(a.y, b.y), r.y);
    return Math.max(0, Math.min(Math.max(a.y, b.y), r.y + r.height) - top);
  }
  if (a.y <= r.y || a.y >= r.y + r.height) return 0;
  const left = Math.max(Math.min(a.x, b.x), r.x);
  return Math.max(0, Math.min(Math.max(a.x, b.x), r.x + r.width) - left);
}

/** The texts of a VPC or subnet heading, with the measures of the cards. */
function headingTexts({ node, x, y, width }: Box) {
  const { label, name } = node.data.resource;
  const right = x + 44 + (label || name).length * 7.6;
  const details = x + width - 84;
  return {
    texts: [
      { x: x + 2, y: y + 8, width: right - x - 2, height: 42 },
      { x: details, y: y + 8, width: 82, height: 42 },
    ],
    columns: right + 12 < details ? [right + 6, details - 6] : [],
  };
}

/** Variables and outputs sit beside the diagram: their lines use that side. */
function sourcePort(box: Box): Port {
  const lane = laneOf(box.node.data.resource);
  if (isCard(box) && !box.node.parentId && lane >= 1 && lane <= 3) {
    const edge = { x: box.x + box.width, y: box.y + box.height / 2 };
    return { edge, out: { x: edge.x + LANE.x, y: edge.y }, vertical: false };
  }
  const edge = { x: box.x + box.width / 2, y: box.y + box.height };
  return { edge, out: { x: edge.x, y: edge.y + LANE.y }, vertical: true };
}
function targetPort(box: Box): Port {
  if (
    isCard(box) &&
    !box.node.parentId &&
    laneOf(box.node.data.resource) === 4
  ) {
    const edge = { x: box.x, y: box.y + box.height / 2 };
    return { edge, out: { x: edge.x - LANE.x, y: edge.y }, vertical: false };
  }
  const edge = { x: box.x + box.width / 2, y: box.y };
  return { edge, out: { x: edge.x, y: edge.y - LANE.y }, vertical: true };
}

/** Binary heap of states by cost; equal costs come out in insertion order. */
class Queue {
  private items: [cost: number, order: number, state: number][] = [];
  private order = 0;
  get size() {
    return this.items.length;
  }
  private before(a: number, b: number) {
    const x = this.items[a],
      y = this.items[b];
    return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  }
  private swap(a: number, b: number) {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
  }
  push(cost: number, state: number) {
    let i = this.items.push([cost, this.order++, state]) - 1;
    while (i && this.before(i, (i - 1) >> 1)) {
      this.swap(i, (i - 1) >> 1);
      i = (i - 1) >> 1;
    }
  }
  pop(): number {
    const state = this.items[0][2];
    const last = this.items.pop()!;
    if (this.items.length) {
      this.items[0] = last;
      for (let i = 0; ;) {
        const left = i * 2 + 1;
        let least = i;
        if (left < this.items.length && this.before(left, least)) least = left;
        if (left + 1 < this.items.length && this.before(left + 1, least))
          least = left + 1;
        if (least === i) break;
        this.swap(i, least);
        i = least;
      }
    }
    return state;
  }
}

const sorted = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);

/** The cheapest way from `a` to `b` around the cards (A* on their lanes). */
function search(
  a: Port,
  b: Port,
  cards: Rect[],
  scopes: Scope[],
): Point[] | null {
  const middle = (a.out.y + b.out.y) / 2;
  const boxes = [...cards, ...scopes.map((s) => s.box)];
  const xs = sorted([
    a.out.x,
    b.out.x,
    ...boxes.flatMap((r) => [r.x - LANE.x, r.x + r.width + LANE.x]),
    ...scopes.flatMap((s) => s.columns),
  ]);
  const ys = sorted([
    a.out.y,
    b.out.y,
    middle,
    ...boxes.flatMap((r) => [r.y - LANE.y, r.y + r.height + LANE.y]),
  ]);
  const walls = cards.map((r) => grow(r, CLEAR));
  const soft = scopes.flatMap((s) => s.soft);
  const columns = xs.length;
  const point = (state: number): Point => ({
    x: xs[(state >> 1) % columns],
    y: ys[Math.floor((state >> 1) / columns)],
  });
  const id = (p: Point, vertical: boolean) =>
    (ys.indexOf(p.y) * columns + xs.indexOf(p.x)) * 2 + (vertical ? 1 : 0);
  const start = id(a.out, a.vertical);
  const goal = id(b.out, b.vertical);
  const direction = (from: Point, to: Point) =>
    Math.sign(to.x - from.x) || Math.sign(to.y - from.y);
  const out = direction(a.edge, a.out),
    into = direction(b.out, b.edge);
  const count = columns * ys.length * 2;
  const cost = new Float64Array(count).fill(Infinity);
  const from = new Int32Array(count).fill(-1);
  const done = new Uint8Array(count);
  const left = (p: Point) => Math.abs(p.x - b.out.x) + Math.abs(p.y - b.out.y);
  const queue = new Queue();
  cost[start] = 0;
  queue.push(left(a.out), start);
  while (queue.size) {
    const state = queue.pop();
    if (done[state]) continue;
    done[state] = 1;
    if (state === goal) {
      const path: Point[] = [];
      for (let s = state; s !== -1; s = from[s]) path.push(point(s));
      return path.reverse();
    }
    const here = point(state);
    const reach = (next: number, price: number, p: Point) => {
      if (cost[state] + price >= cost[next]) return;
      cost[next] = cost[state] + price;
      from[next] = state;
      queue.push(cost[next] + left(p), next);
    };
    reach(state ^ 1, CORNER, here);
    const vertical = (state & 1) === 1;
    const step = vertical ? columns * 2 : 2;
    const at = vertical
      ? Math.floor((state >> 1) / columns)
      : (state >> 1) % columns;
    for (const side of [1, -1]) {
      // Not back over the node it leaves, nor into the other from inside.
      if (state === start && side === -out) continue;
      if (state + step * side === goal && side === -into) continue;
      if (at + side < 0 || at + side >= (vertical ? ys : xs).length) continue;
      const next = state + step * side;
      const there = point(next);
      if (walls.some((r) => inside(here, there, r) > 0)) continue;
      let price = Math.abs(there.x - here.x) + Math.abs(there.y - here.y);
      // Of two equal ways, the one that turns halfway.
      if (!vertical) price += Math.abs(here.y - middle) * 0.01;
      for (const r of soft) price += inside(here, there, r) * r.weight;
      reach(next, price, there);
    }
  }
  return null;
}

/** How a line was found, to know when it has to be looked for again. */
interface Found {
  points: Point[];
  /** Containers of both ends. */
  around: string;
  /** Nodes the search took into account. */
  known: Set<string>;
  /** Every way tried, up to the good one. */
  tried: Point[][];
}
const crosses = (path: Point[], r: Rect) =>
  path.some((p, i) => i > 0 && inside(path[i - 1], p, r) > 0);
const boxKey = ({ node, x, y, width, height }: Box) =>
  [
    x,
    y,
    width,
    height,
    node.type,
    node.parentId,
    node.data.resource.label || node.data.resource.name,
  ].join();

const same = (a: Point[], b: Point[]) =>
  a.length === b.length && a.every((p, i) => p.x === b[i].x && p.y === b[i].y);

/**
 * The corners of every reference, from node to node, around the cards and
 * without running over the lines of other nodes (see tracks.ts).
 * Each line starts by looking only at its two ends, and takes into account a
 * card or heading once it runs into it, so the cost depends on what is in the
 * way and not on the size of the diagram. A line that is boxed in (cards
 * dragged on top of each other) is drawn straight through.
 *
 * A router remembers its last answer. After a change it only looks again for
 * the lines it can affect, and the rest are the same arrays: dragging a node
 * stays fluid in large diagrams. The answer is the one a new router gives.
 */
export function createRouter() {
  let found = new Map<string, Found>();
  let drawn = new Map<string, Point[]>();
  let boxKeys = new Map<string, string>();
  return function route(
    nodes: ResourceNode[],
    edges: Pick<Edge, "id" | "source" | "target">[],
  ): Map<string, Point[]> {
    const boxes = absoluteBoxes(nodes);
    const byId = new Map(boxes.map((box) => [box.node.id, box]));
    const cards = boxes.filter(isCard);
    const scopes = boxes.filter((box) => !isCard(box));
    const headings = new Map(scopes.map((box) => [box, headingTexts(box)]));
    const keys = new Map(boxes.map((box) => [box.node.id, boxKey(box)]));
    const moved = boxes.filter(
      (box) => boxKeys.get(box.node.id) !== keys.get(box.node.id),
    );
    const changed = new Set([
      ...moved.map((box) => box.node.id),
      ...[...boxKeys.keys()].filter((id) => !keys.has(id)),
    ]);
    const parents = new Map(nodes.map((n) => [n.id, n.parentId]));
    const containersOf = (id: string) => {
      const list = new Set<string>();
      let parent = parents.get(id);
      while (parent !== undefined && !list.has(parent)) {
        list.add(parent);
        parent = parents.get(parent);
      }
      return list;
    };
    const next = new Map<string, Found>();
    const lines: Line[] = [];
    for (const edge of edges) {
      const source = byId.get(edge.source),
        target = byId.get(edge.target);
      if (!source || !target) continue;
      const around = new Set([
        ...containersOf(edge.source),
        ...containersOf(edge.target),
      ]);
      const softOf = (box: Box): Scope => {
        const { texts, columns } = headings.get(box)!;
        const own = box === source || box === target;
        return {
          box,
          columns,
          soft: [
            ...texts.map((r) => ({ ...r, weight: OVER_TEXT })),
            ...(own || !around.has(box.node.id)
              ? [
                  {
                    x: box.x,
                    y: box.y,
                    width: box.width,
                    height: box.height,
                    weight: own ? OVER_OWN : ACROSS,
                  },
                ]
              : []),
          ],
        };
      };
      const aroundKey = [...around].join();
      const before = found.get(edge.id);
      if (
        before &&
        before.around === aroundKey &&
        ![...before.known].some((id) => changed.has(id)) &&
        !moved.some((box) =>
          (isCard(box) ? [grow(box, CLEAR)] : softOf(box).soft).some((r) =>
            before.tried.some((path) => crosses(path, r)),
          ),
        )
      ) {
        next.set(edge.id, before);
        lines.push({ ...edge, points: before.points });
        continue;
      }
      const a = sourcePort(source),
        b = targetPort(target);
      // A card on top of an end cannot be avoided.
      const avoidable = cards.filter(
        (box) =>
          !holds(grow(box, CLEAR), a.out) && !holds(grow(box, CLEAR), b.out),
      );
      const known = new Set<Box>([source, target].filter(isCard));
      const knownScopes = new Map<Box, Scope>();
      const tried: Point[][] = [];
      for (let round = 0; round < 40; round++) {
        const path = search(a, b, [...known], [...knownScopes.values()]);
        if (!path) break;
        tried.push(path);
        let more = false;
        for (const box of avoidable)
          if (!known.has(box) && crosses(path, grow(box, CLEAR))) {
            known.add(box);
            more = true;
          }
        for (const box of scopes)
          if (!knownScopes.has(box)) {
            const scope = softOf(box);
            if (scope.soft.some((r) => crosses(path, r))) {
              knownScopes.set(box, scope);
              more = true;
            }
          }
        if (!more) break;
      }
      const middle = (a.out.y + b.out.y) / 2;
      const points = simplify([
        a.edge,
        ...(tried.at(-1) ?? [
          a.out,
          { x: a.out.x, y: middle },
          { x: b.out.x, y: middle },
          b.out,
        ]),
        b.edge,
      ]);
      next.set(edge.id, {
        points,
        around: aroundKey,
        known: new Set([
          edge.source,
          edge.target,
          ...[...known, ...knownScopes.keys()].map((box) => box.node.id),
        ]),
        tried,
      });
      lines.push({ ...edge, points });
    }
    const frames = cloudFrames(nodes, boxes);
    const routes = separate(lines, {
      cards,
      scopes,
      frames,
      tags: frames.map(tagOf),
      texts: [...headings.values()].flatMap(({ texts }) => texts),
    });
    for (const [id, points] of routes) {
      const before = drawn.get(id);
      if (before && same(before, points)) routes.set(id, before);
    }
    drawn = routes;
    found = next;
    boxKeys = keys;
    return routes;
  };
}

export const routeEdges = (
  nodes: ResourceNode[],
  edges: Pick<Edge, "id" | "source" | "target">[],
) => createRouter()(nodes, edges);

const n = (value: number) => String(Math.round(value * 10) / 10);

/**
 * SVG path through the points, with rounded corners, an arrow at the end and
 * a bridge at each point of `over`, where it goes over another line.
 */
export function routePath(points: Point[], over: Point[] = []): string {
  if (points.length < 2) return "";
  let d = `M${n(points[0].x)} ${n(points[0].y)}`;
  /** Space a corner may take from the stretch that ends at it. */
  let free = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const way = Math.sign(b.x - a.x);
    const jumps = way
      ? over
          .filter(
            (p) =>
              p.y === a.y &&
              inside(a, b, grow({ ...p, width: 0, height: 0 }, BRIDGE)) ===
                BRIDGE * 2,
          )
          .map((p) => p.x)
          .sort((p, q) => (p - q) * way)
      : [];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (i > 1) {
      // The corner at `a`, that the stretch before it left open.
      const before = points[i - 2];
      const r = Math.min(
        RADIUS,
        free,
        jumps.length ? Math.abs(jumps[0] - a.x) - BRIDGE : length / 2,
      );
      const from = toward(a, before, r),
        to = toward(a, b, r);
      d += `L${n(from.x)} ${n(from.y)}Q${n(a.x)} ${n(a.y)} ${n(to.x)} ${n(to.y)}`;
    }
    for (let j = 0; j < jumps.length; j++) {
      // Bridges that would touch are one, over all those lines.
      const first = jumps[j];
      while (Math.abs(jumps[j + 1] - jumps[j]) < BRIDGE * 2) j++;
      const turn = `A${BRIDGE} ${BRIDGE} 0 0 ${way > 0 ? 1 : 0}`;
      d += `L${n(first - BRIDGE * way)} ${n(a.y)}${turn} ${n(first)} ${n(a.y - BRIDGE)}`;
      if (jumps[j] !== first) d += `L${n(jumps[j])} ${n(a.y - BRIDGE)}`;
      d += `${turn} ${n(jumps[j] + BRIDGE * way)} ${n(a.y)}`;
    }
    free = jumps.length ? Math.abs(b.x - jumps.at(-1)!) - BRIDGE : length / 2;
  }
  const end = points.at(-1)!,
    before = points.at(-2)!;
  d += `L${n(end.x)} ${n(end.y)}`;
  const back = toward(end, before, ARROW.y);
  const side = end.x === before.x ? { x: ARROW.x, y: 0 } : { x: 0, y: ARROW.x };
  return `${d}M${n(back.x - side.x)} ${n(back.y - side.y)}L${n(end.x)} ${n(end.y)}L${n(back.x + side.x)} ${n(back.y + side.y)}`;
}

/** The point at `distance` from `a` on the way to `b`. */
function toward(a: Point, b: Point, distance: number): Point {
  return {
    x: a.x + Math.sign(b.x - a.x) * distance,
    y: a.y + Math.sign(b.y - a.y) * distance,
  };
}

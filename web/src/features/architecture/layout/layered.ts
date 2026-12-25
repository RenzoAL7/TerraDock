import { Graph, layout } from "@dagrejs/dagre";
import type { Edge } from "@xyflow/react";
import type { ResourceNode } from "../graph";
import { CLOUD_PAD, cloudOf } from "./clouds";
import {
  bottomUp,
  childrenByParent,
  CONTENT,
  fitFrame,
  GAP,
  laneOf,
  LEAF,
  minSize,
  PAD,
  ROOT,
  type Point,
  type Size,
} from "./geometry";

/** Space between ranks and between the columns of a rank. */
const RANK_SEP = 48;
const NODE_SEP = GAP.x;
/** Lanes 1-3 (providers, variables, locals) go left; outputs (4) right. */
const LEFT_LANES = [1, 2, 3];
const RIGHT_LANE = 4;
const LANE_SEP = 48;
/** Space between rows of disconnected parts. */
const ROW_SEP = 40;
/** Space between the outlines of two clouds: lines go through it. */
const CLOUD_SEP: Point = { x: 56, y: 48 };
/** Width/height ratio the packed rows of disconnected parts aim for. */
const ASPECT = 1.6;

/** Larger connected parts keep dagre's places, with their short references. */
const SYMMETRIC_NODES = 30;
/** Rows up to this many nodes try every order (120). */
const SYMMETRIC_ROW = 5;

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

interface Part {
  ids: string[];
  positions: Map<string, Point>;
  width: number;
  height: number;
}

/**
 * The node `id` and its containers, up to the top level. A broken or cyclic
 * chain stops after 64 steps instead of looping.
 */
function chain(id: string, parentOf: Map<string, string | undefined>) {
  const ids = [id];
  let current = parentOf.get(id);
  while (current !== undefined && ids.length < 64 && parentOf.has(current)) {
    ids.push(current);
    current = parentOf.get(current);
  }
  return ids;
}

/**
 * References as edges between siblings: an edge between nodes in different
 * containers is lifted to the children of their closest common container.
 * An edge between a node and one of its own containers has no siblings to
 * connect and is skipped.
 */
export function liftEdges(
  nodes: ResourceNode[],
  edges: Pick<Edge, "source" | "target">[],
): Map<string | undefined, [string, string][]> {
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]));
  const lifted = new Map<string | undefined, Map<string, [string, string]>>();
  for (const { source, target } of edges) {
    if (!parentOf.has(source) || !parentOf.has(target)) continue;
    const up = chain(source, parentOf),
      down = chain(target, parentOf);
    const containersOfTarget = new Set(down.slice(1));
    // The deepest container of both; undefined is the top level.
    const common = up.slice(1).find((id) => containersOfTarget.has(id));
    const a = common === undefined ? up.at(-1)! : up[up.indexOf(common) - 1];
    const b =
      common === undefined ? down.at(-1)! : down[down.indexOf(common) - 1];
    if (a === b) continue;
    const pairs = lifted.get(common) ?? new Map<string, [string, string]>();
    pairs.set(`${a}\u0000${b}`, [a, b]);
    lifted.set(common, pairs);
  }
  return new Map(
    [...lifted].map(([key, pairs]) => [
      key,
      [...pairs.values()].sort(
        (x, y) => byText(x[0], y[0]) || byText(x[1], y[1]),
      ),
    ]),
  );
}

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [
      item,
      ...rest,
    ]),
  );
}

/**
 * The order of a row that reads best around its middle: first the fewest
 * crossed references, then equal widths on both sides, then by name.
 */
function balanced(
  row: string[],
  widthOf: (id: string) => number,
  crossings: (order: string[]) => number = () => 0,
): string[] {
  if (row.length < 2 || row.length > SYMMETRIC_ROW) return row;
  let best = row,
    bestCost = [Infinity, Infinity, Infinity];
  for (const order of permutations([...row].sort(byText))) {
    let uneven = 0,
      unsorted = 0;
    for (let i = 0; i < order.length; i++) {
      uneven += Math.abs(
        widthOf(order[i]) - widthOf(order[order.length - 1 - i]),
      );
      for (let j = i + 1; j < order.length; j++)
        if (byText(order[i], order[j]) > 0) unsorted++;
    }
    const cost = [crossings(order), uneven, unsorted];
    const k = cost.findIndex((value, i) => value !== bestCost[i]);
    if (k >= 0 && cost[k] < bestCost[k]) {
      best = order;
      bestCost = cost;
    }
  }
  return best;
}

/** References that cross between two neighboring rows. */
function crossingsBetween(
  above: string[],
  below: string[],
  pairs: [string, string][],
): number {
  const top = new Map(above.map((id, i) => [id, i])),
    bottom = new Map(below.map((id, i) => [id, i]));
  const lines = pairs
    .map(([a, b]) => [top.get(a) ?? top.get(b), bottom.get(b) ?? bottom.get(a)])
    .filter(
      (l): l is [number, number] => l[0] !== undefined && l[1] !== undefined,
    );
  let count = 0;
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++)
      if ((lines[i][0] - lines[j][0]) * (lines[i][1] - lines[j][1]) < 0)
        count++;
  return count;
}

/**
 * Centers every rank of a part on the same axis, so both sides mirror each
 * other. The ranks and their heights are dagre's. Returns the new width.
 */
function mirror(
  positions: Map<string, Point>,
  sizes: Map<string, Size>,
  pairs: [string, string][],
): number {
  const rows = new Map<number, string[]>();
  for (const [id, p] of positions) {
    const middle = Math.round(p.y + sizes.get(id)!.height / 2);
    // Rounding may leave one pixel between nodes of the same rank.
    const key = [middle, middle - 1, middle + 1].find((y) => rows.has(y));
    if (key === undefined) rows.set(middle, [id]);
    else rows.get(key)!.push(id);
  }
  const ranks = [...rows]
    .sort(([a], [b]) => a - b)
    .map(([, ids]) =>
      ids.sort((a, b) => positions.get(a)!.x - positions.get(b)!.x),
    );
  const widthOf = (id: string) => sizes.get(id)!.width;
  const rowWidth = (row: string[]) =>
    row.reduce((sum, id) => sum + widthOf(id) + NODE_SEP, -NODE_SEP);
  const width = Math.max(...ranks.map(rowWidth));
  ranks.forEach((rank, i) => {
    ranks[i] = balanced(
      rank,
      widthOf,
      (order) =>
        (i ? crossingsBetween(ranks[i - 1], order, pairs) : 0) +
        (i + 1 < ranks.length
          ? crossingsBetween(order, ranks[i + 1], pairs)
          : 0),
    );
    let x = (width - rowWidth(ranks[i])) / 2;
    for (const id of ranks[i]) {
      positions.set(id, { x: Math.round(x), y: positions.get(id)!.y });
      x += widthOf(id) + NODE_SEP;
    }
  });
  return width;
}

/** Connected parts of the siblings, each laid out top to bottom with dagre. */
function layoutParts(
  ids: string[],
  sizes: Map<string, Size>,
  pairs: [string, string][],
): Part[] {
  const root = new Map(ids.map((id) => [id, id]));
  const find = (id: string): string => {
    let r = id;
    while (root.get(r) !== r) r = root.get(r)!;
    root.set(id, r);
    return r;
  };
  for (const [a, b] of pairs) {
    const ra = find(a),
      rb = find(b);
    if (ra !== rb) root.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  }
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const r = find(id);
    const list = groups.get(r);
    if (list) list.push(id);
    else groups.set(r, [id]);
  }
  const partOf = new Map<string, string>();
  for (const [r, list] of groups) for (const id of list) partOf.set(id, r);
  const pairsOf = new Map<string, [string, string][]>();
  for (const pair of pairs) {
    const r = partOf.get(pair[0])!;
    const list = pairsOf.get(r);
    if (list) list.push(pair);
    else pairsOf.set(r, [pair]);
  }
  return [...groups].map(([r, members]) => {
    if (members.length === 1) {
      const size = sizes.get(members[0])!;
      return {
        ids: members,
        positions: new Map([[members[0], { x: 0, y: 0 }]]),
        ...size,
      };
    }
    const g = new Graph();
    g.setGraph({
      rankdir: "TB",
      nodesep: NODE_SEP,
      ranksep: RANK_SEP,
      marginx: 0,
      marginy: 0,
    });
    g.setDefaultEdgeLabel(() => ({}));
    for (const id of members) g.setNode(id, { ...sizes.get(id)! });
    for (const [a, b] of pairsOf.get(r) ?? []) g.setEdge(a, b);
    layout(g);
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    const centers = new Map<string, Point>();
    for (const id of members) {
      const { x, y } = g.node(id);
      const { width, height } = sizes.get(id)!;
      centers.set(id, { x, y });
      minX = Math.min(minX, x - width / 2);
      minY = Math.min(minY, y - height / 2);
      maxX = Math.max(maxX, x + width / 2);
      maxY = Math.max(maxY, y + height / 2);
    }
    const positions = new Map<string, Point>();
    for (const id of members) {
      const c = centers.get(id)!;
      const { width, height } = sizes.get(id)!;
      positions.set(id, {
        x: Math.round(c.x - width / 2 - minX),
        y: Math.round(c.y - height / 2 - minY),
      });
    }
    return {
      ids: members,
      positions,
      width:
        members.length <= SYMMETRIC_NODES
          ? mirror(positions, sizes, pairsOf.get(r) ?? [])
          : Math.round(maxX - minX),
      height: Math.round(maxY - minY),
    };
  });
}

/**
 * Packs parts in centered rows from `origin`, largest first, in rows about
 * ASPECT times wider than tall and at least `minWidth` wide. Parts much lower
 * than a row go under it, not at its side. Returns the right and bottom
 * edges used.
 */
function pack(
  parts: Part[],
  origin: Point,
  out: Map<string, Point>,
  minWidth = 0,
): Point {
  if (!parts.length) return origin;
  const sorted = [...parts].sort(
    (a, b) =>
      b.ids.length - a.ids.length ||
      b.height - a.height ||
      byText(a.ids[0], b.ids[0]),
  );
  const area = sorted.reduce(
    (sum, p) => sum + (p.width + GAP.x) * (p.height + ROW_SEP),
    0,
  );
  const limit = Math.max(
    ...sorted.map((p) => p.width),
    Math.sqrt(area * ASPECT),
  );
  const widthOf = (row: Part[]) =>
    row.reduce((sum, p) => sum + p.width + GAP.x, -GAP.x);
  const rows: Part[][] = [];
  for (const part of sorted) {
    const row = rows.at(-1);
    if (
      row &&
      widthOf(row) + GAP.x + part.width <= limit &&
      part.height * 2 >= Math.max(...row.map((p) => p.height))
    )
      row.push(part);
    else rows.push([part]);
  }
  const width = Math.max(minWidth, ...rows.map(widthOf));
  let y = origin.y;
  for (const row of rows) {
    const byName = new Map(row.map((part) => [part.ids[0], part]));
    const height = Math.max(...row.map((p) => p.height));
    let x = origin.x + (width - widthOf(row)) / 2;
    for (const id of balanced(
      [...byName.keys()],
      (key) => byName.get(key)!.width,
    )) {
      const part = byName.get(id)!;
      const top = y + (height - part.height) / 2;
      for (const [node, p] of part.positions)
        out.set(node, { x: Math.round(x + p.x), y: Math.round(top + p.y) });
      x += part.width + GAP.x;
    }
    y += height + ROW_SEP;
  }
  return { x: origin.x + width, y: y - ROW_SEP };
}

/**
 * The top level, one group per cloud with room for its outline, and another
 * for what is in none (modules, other providers). The ones that others refer
 * to go first, side by side or one below the other, whichever is closer to
 * ASPECT. Returns the right edge.
 */
function packClouds(
  kids: ResourceNode[],
  sizes: Map<string, Size>,
  pairs: [string, string][],
  origin: Point,
  out: Map<string, Point>,
): number {
  const groups = new Map<string, string[]>();
  for (const { id, data } of kids) {
    const cloud = cloudOf(data.resource) ?? "";
    const list = groups.get(cloud);
    if (list) list.push(id);
    else groups.set(cloud, [id]);
  }
  const parts = [...groups].map(([cloud, ids]): Part => {
    const own = new Set(ids);
    const positions = new Map<string, Point>();
    const pad = cloud ? CLOUD_PAD : { top: 0, side: 0, bottom: 0 };
    const { x, y } = pack(
      layoutParts(
        ids,
        sizes,
        pairs.filter(([a, b]) => own.has(a) && own.has(b)),
      ),
      { x: pad.side, y: pad.top },
      positions,
    );
    return { ids, positions, width: x + pad.side, height: y + pad.bottom };
  });
  const partOf = new Map(parts.flatMap((p) => p.ids.map((id) => [id, p])));
  const referred = new Map(parts.map((p) => [p, 0]));
  for (const [a, b] of pairs) {
    const from = partOf.get(a)!,
      to = partOf.get(b)!;
    if (from === to) continue;
    referred.set(from, referred.get(from)! + 1);
    referred.set(to, referred.get(to)! - 1);
  }
  parts.sort(
    (a, b) =>
      referred.get(b)! - referred.get(a)! ||
      b.ids.length - a.ids.length ||
      byText(a.ids[0], b.ids[0]),
  );
  const total = (sizes: number[], gap: number) =>
    sizes.reduce((sum, size) => sum + size + gap, -gap);
  const widths = parts.map((p) => p.width),
    heights = parts.map((p) => p.height);
  const off = (width: number, height: number) =>
    Math.abs(Math.log(width / height / ASPECT));
  // The columns of variables, already placed, count as well.
  const beside =
    off(origin.x + total(widths, CLOUD_SEP.x), Math.max(...heights)) <=
    off(origin.x + Math.max(...widths), total(heights, CLOUD_SEP.y));
  let { x, y } = origin,
    right = origin.x;
  for (const { positions, width, height } of parts) {
    for (const [id, p] of positions) out.set(id, { x: x + p.x, y: y + p.y });
    right = Math.max(right, x + width);
    if (beside) x += width + CLOUD_SEP.x;
    else y += height + CLOUD_SEP.y;
  }
  return right;
}

/**
 * Layered layout: references run top to bottom inside each container. The
 * containers are laid out from the innermost (subnets) to the top level,
 * each as a single box for its parent; dagre's compound mode is not used.
 * At the top level each cloud has its own area; providers, variables and
 * locals keep their own columns on the left and outputs on the right, ordered
 * by where their neighbors are. Rows are centered, with equal nodes on both sides, so a diagram reads
 * the same way left and right. The input order does not change the result.
 */
export function layeredLayout(
  nodes: ResourceNode[],
  edges: Pick<Edge, "source" | "target">[],
): ResourceNode[] {
  const children = childrenByParent(nodes);
  const lifted = liftEdges(nodes, edges);
  const sizes = new Map<string, Size>();
  const positions = new Map<string, Point>();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const sizeOf = (n: ResourceNode) =>
    sizes.get(n.id) ?? (n.type === "scope" ? fitFrame(n, []) : LEAF);
  const isLane = (n: ResourceNode) =>
    !n.parentId && n.type !== "scope" && laneOf(n.data.resource) > 0;

  for (const container of bottomUp(nodes)) {
    const kids = (children.get(container) ?? [])
      .filter((n) => container !== undefined || !isLane(n))
      .sort((a, b) => byText(a.id, b.id));
    const kidSizes = new Map(kids.map((n) => [n.id, sizeOf(n)]));
    const ids = new Set(kids.map((n) => n.id));
    const pairs = (lifted.get(container) ?? []).filter(
      ([a, b]) => ids.has(a) && ids.has(b),
    );
    if (container === undefined) {
      const lanes = nodes.filter(isLane);
      const left = LEFT_LANES.filter((lane) =>
        lanes.some((n) => laneOf(n.data.resource) === lane),
      );
      const start = {
        x: ROOT.x + left.length * (LEAF.width + LANE_SEP),
        y: ROOT.y,
      };
      const right = packClouds(kids, kidSizes, pairs, start, positions);
      placeLanes(lanes, left, right, edges, positions, sizes, byId);
    } else {
      const node = byId.get(container)!;
      pack(
        layoutParts(
          kids.map((n) => n.id),
          kidSizes,
          pairs,
        ),
        CONTENT,
        positions,
        minSize(node).width - CONTENT.x - PAD.right,
      );
      sizes.set(
        container,
        fitFrame(
          node,
          kids.map((n) => ({
            ...positions.get(n.id)!,
            ...kidSizes.get(n.id)!,
          })),
        ),
      );
    }
  }
  return nodes.map((n) => ({
    ...n,
    position: positions.get(n.id) ?? { x: ROOT.x, y: ROOT.y },
    style: sizeOf(n),
  }));
}

/** Absolute center of a laid-out node, adding its containers' positions. */
function center(
  id: string,
  positions: Map<string, Point>,
  sizes: Map<string, Size>,
  byId: Map<string, ResourceNode>,
): Point | undefined {
  const node = byId.get(id);
  const own = positions.get(id);
  if (!node || !own) return undefined;
  let x = own.x,
    y = own.y,
    parent = node.parentId,
    guard = 0;
  while (parent && guard++ < 64) {
    const p = positions.get(parent);
    if (!p) return undefined;
    x += p.x;
    y += p.y;
    parent = byId.get(parent)?.parentId;
  }
  const size = sizes.get(id) ?? LEAF;
  return { x: x + size.width / 2, y: y + size.height / 2 };
}

function placeLanes(
  lanes: ResourceNode[],
  left: number[],
  mainRight: number,
  edges: Pick<Edge, "source" | "target">[],
  positions: Map<string, Point>,
  sizes: Map<string, Size>,
  byId: Map<string, ResourceNode>,
) {
  const laneIds = new Set(lanes.map((n) => n.id));
  const neighbors = new Map<string, string[]>();
  for (const { source, target } of edges) {
    if (laneIds.has(source) && !laneIds.has(target))
      neighbors.set(source, [...(neighbors.get(source) ?? []), target]);
    if (laneIds.has(target) && !laneIds.has(source))
      neighbors.set(target, [...(neighbors.get(target) ?? []), source]);
  }
  const columns = [
    ...left.map((lane, i) => ({
      lane,
      x: ROOT.x + i * (LEAF.width + LANE_SEP),
    })),
    { lane: RIGHT_LANE, x: mainRight + LANE_SEP },
  ];
  for (const { lane, x } of columns) {
    const items = lanes
      .filter((n) => laneOf(n.data.resource) === lane)
      .map((n) => {
        const ys = (neighbors.get(n.id) ?? [])
          .map((id) => center(id, positions, sizes, byId)?.y)
          .filter((y): y is number => y !== undefined);
        return {
          id: n.id,
          bary: ys.length
            ? ys.reduce((a, b) => a + b, 0) / ys.length
            : Infinity,
        };
      })
      .sort((a, b) => a.bary - b.bary || byText(a.id, b.id));
    let bottom = ROOT.y - GAP.y;
    for (const item of items) {
      const want = Number.isFinite(item.bary)
        ? item.bary - LEAF.height / 2
        : bottom + GAP.y;
      const y = Math.round(Math.max(want, bottom + GAP.y, ROOT.y));
      positions.set(item.id, { x, y });
      bottom = y + LEAF.height;
    }
  }
}

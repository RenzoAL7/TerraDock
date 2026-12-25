import { simplify, type Box, type Point, type Rect } from "./geometry";

/**
 * The search of route.ts finds the way of each line by itself, so several
 * lines end up on the middle of the same gap. Here each source gets a track
 * of its own: lines of the same source share it, like a trunk with branches,
 * and lines of different sources run side by side and reach a card at
 * different points. Of the possible orders, the one with fewest crossings.
 */

/** Distance between two tracks, and between two arrows on the same card. */
const TRACK = 8;
const ARROWS = 14;
/** A track stays this far from cards, and from the border of a container. */
const CARD = 6;
const BORDER = 5;
/** How far from the middle of its card the line of a variable can start. */
const GIVE = 30;
/** Lines arrive at a card this far from its corners. */
const CORNER = 16;
/** Room for the arrow between the last corner and the node. */
const STEM = 9;
/** Tracks further apart than this never get in each other's way. */
const NEAR = 64;
/** Two stretches that end this close, one after the other, look like one. */
const TOUCH = 6;
/** Places closer than this are the same: moving them apart is still to come. */
const SAME = 1.5;
/** Radius of the bridge of a line over another. */
export const BRIDGE = 4;

export interface Line {
  id: string;
  source: string;
  target: string;
  points: Point[];
}
interface Turn {
  /** Where along the track, and to which side of it. */
  at: number;
  side: number;
}
/** One stretch of a line. */
interface Piece {
  line: Line;
  index: number;
  at: number;
  from: number;
  to: number;
  low: number;
  high: number;
  /** The card or container this stretch arrives at. */
  arrives?: string;
}
/** Stretches of the same source that run together. */
interface Track extends Omit<Piece, "line" | "index"> {
  order: number;
  source: string;
  pieces: Piece[];
  turns: Turn[];
}
type Axis = "x" | "y";

export interface Obstacles {
  cards: Box[];
  scopes: Box[];
  /** Outlines of the clouds. */
  frames: Rect[];
  /** The corners of those outlines, with their names. */
  tags: Rect[];
  /** Names and details of the containers. */
  texts: Rect[];
}

const span = (r: Rect, axis: Axis): [number, number] =>
  axis === "x" ? [r.x, r.x + r.width] : [r.y, r.y + r.height];

const BUCKET = 128;

/**
 * The obstacles by their place across the stretches of one direction: each
 * stretch only looks at the ones near it, not at the whole diagram.
 */
class Nearby {
  readonly boxes: Map<string, Box>;
  private readonly cards = new Map<number, Box[]>();
  private readonly scopes = new Map<number, Box[]>();
  private readonly texts = new Map<number, Rect[]>();

  constructor(
    readonly all: Obstacles,
    readonly across: Axis,
    readonly along: Axis,
  ) {
    this.boxes = new Map(
      [...all.cards, ...all.scopes].map((box) => [box.node.id, box]),
    );
    const add = <T>(
      map: Map<number, T[]>,
      item: T,
      low: number,
      high: number,
    ) => {
      const end = Math.floor(high / BUCKET);
      for (let i = Math.floor(low / BUCKET); i <= end; i++) {
        const list = map.get(i);
        if (list) list.push(item);
        else map.set(i, [item]);
      }
    };
    for (const card of all.cards) add(this.cards, card, ...span(card, across));
    for (const text of all.texts) add(this.texts, text, ...span(text, across));
    for (const scope of all.scopes)
      for (const border of span(scope, across))
        add(this.scopes, scope, border, border);
  }

  /** What is closer than NEAR to `at`; some of it may come twice. */
  near(at: number) {
    const of = <T>(map: Map<number, T[]>) => {
      const found: T[] = [];
      const end = Math.floor((at + NEAR) / BUCKET);
      for (let i = Math.floor((at - NEAR) / BUCKET); i <= end; i++) {
        const list = map.get(i);
        if (list) found.push(...list);
      }
      return found;
    };
    return {
      cards: of(this.cards),
      scopes: of(this.scopes),
      texts: of(this.texts),
    };
  }
}

/** How far a stretch can move sideways without running into anything. */
function limit(piece: Piece, nearby: Nearby) {
  const { across, along, all, boxes } = nearby;
  const { line, index, from, to } = piece;
  const { points } = line;
  const { at } = piece;
  const first = index === 0,
    last = index === points.length - 2;
  const { cards, scopes, texts } = nearby.near(at);
  /** Borders it is almost on, and names it runs over. */
  const beside: [number, number][] = [];
  const within = (r: Rect) => {
    const [start, end] = span(r, along);
    if (to <= start || from >= end) return;
    for (const border of span(r, across))
      if (Math.abs(border - at) < BORDER)
        beside.push([border - BORDER, border + BORDER]);
      else if (border < at) piece.low = Math.max(piece.low, border + BORDER);
      else piece.high = Math.min(piece.high, border - BORDER);
  };
  if (first) {
    // Lines leave a node by the middle of its side. Those of a variable are
    // long, and give way a little to the border of a container or a cloud.
    piece.low = piece.high = at;
    if (across === "x" || last) return;
    piece.low = at - GIVE;
    piece.high = at + GIVE;
  } else {
    const avoid = (r: Rect, by: number) => {
      const [start, end] = span(r, along);
      if (to <= start - by || from >= end + by) return;
      const [low, high] = span(r, across);
      if (high + by <= at) piece.low = Math.max(piece.low, high + by);
      else if (low - by >= at) piece.high = Math.min(piece.high, low - by);
      else piece.low = piece.high = at;
    };
    /** Lines arrive anywhere on the side of the node but its corners. */
    const arrive = (r: Rect) => {
      const [low, high] = span(r, across);
      piece.low = Math.max(piece.low, low + CORNER);
      piece.high = Math.min(piece.high, high - CORNER);
    };
    // The corners next to a node keep some distance from it.
    const clear = (node: number, by: number) => {
      if (at < node) piece.high = Math.min(piece.high, node - by);
      else if (at > node) piece.low = Math.max(piece.low, node + by);
    };
    if (index === 1) clear(points[0][across], CARD);
    if (index === points.length - 3) clear(points.at(-1)![across], STEM);
    const target = last ? boxes.get(line.target) : undefined;
    if (target) arrive(target);
    for (const box of cards) if (box !== target) avoid(box, CARD);
    for (const text of texts) {
      const [low, high] = span(text, across);
      // A line that has to run over a name may do it anywhere.
      if (at <= low || at >= high) avoid(text, 0);
    }
    for (const box of scopes) if (box !== target) within(box);
    // Where it is now is always possible.
    piece.low = Math.min(piece.low, at);
    piece.high = Math.max(piece.high, at);
  }
  if (first) scopes.forEach(within);
  all.frames.forEach(within);
  for (const tag of all.tags) {
    const [start, end] = span(tag, along);
    const [low, high] = span(tag, across);
    if (to > start && from < end && at > low - BORDER && at < high + 2)
      beside.push([low - BORDER, high + 2]);
  }
  // Off a border it would seem to be part of, to the side that has room.
  for (const [low, high] of beside) {
    if (piece.at < low || piece.at > high) continue;
    const sides = [low - 1, high + 1].sort(
      (a, b) => Math.abs(a - at) - Math.abs(b - at),
    );
    const to = sides.find((v) => v >= piece.low && v <= piece.high);
    if (to === undefined) continue;
    piece.at = to;
    if (to < low) piece.high = Math.min(piece.high, to);
    else piece.low = Math.max(piece.low, to);
  }
  if (first) piece.low = piece.high = piece.at;
  piece.low = Math.min(piece.low, piece.at);
  piece.high = Math.max(piece.high, piece.at);
}

/** The stretches of every line in one direction, with their limits. */
function piecesOf(lines: Line[], nearby: Nearby) {
  const { across, along } = nearby;
  const pieces: Piece[] = [];
  for (const line of lines)
    line.points.slice(1).forEach((b, index) => {
      const a = line.points[index];
      if (a[across] !== b[across]) return;
      const piece: Piece = {
        line,
        index,
        at: a[across],
        from: Math.min(a[along], b[along]),
        to: Math.max(a[along], b[along]),
        low: a[across] - NEAR,
        high: a[across] + NEAR,
        arrives: index === line.points.length - 2 ? line.target : undefined,
      };
      limit(piece, nearby);
      pieces.push(piece);
    });
  return pieces;
}

/** Joins the stretches of a source that run through the same gap. */
function tracksOf(pieces: Piece[], across: Axis, along: Axis): Track[] {
  const bySource = new Map<string, Piece[]>();
  for (const piece of pieces) {
    const list = bySource.get(piece.line.source);
    if (list) list.push(piece);
    else bySource.set(piece.line.source, [piece]);
  }
  const tracks: Track[] = [];
  const trackOf = new Map<string, Track>();
  const key = (line: Line, index: number) => `${line.id}\u0000${index}`;
  for (const [source, own] of bySource) {
    let mine: Track[] = [];
    // The ones that cannot move first: the others join them where they are.
    const rank = (p: Piece) => (p.low === p.high ? 0 : p.arrives ? 1 : 2);
    for (const piece of own.sort(
      (a, b) => rank(a) - rank(b) || a.at - b.at || a.from - b.from,
    )) {
      let track: Track = {
        order: 0,
        source,
        at: piece.at,
        from: piece.from,
        to: piece.to,
        low: piece.low,
        high: piece.high,
        arrives: piece.arrives,
        pieces: [piece],
        turns: [],
      };
      // A new stretch may also bring together two that were apart.
      for (let again = true; again;) {
        const other = mine.find(
          (t) =>
            t.from <= track.to &&
            track.from <= t.to &&
            Math.abs(t.at - track.at) < NEAR &&
            // Both can be where the first one is.
            t.at >= track.low &&
            t.at <= track.high &&
            !(t.arrives && track.arrives && t.arrives !== track.arrives),
        );
        again = !!other;
        if (!other) break;
        mine = mine.filter((t) => t !== other);
        track = {
          ...other,
          from: Math.min(other.from, track.from),
          to: Math.max(other.to, track.to),
          low: Math.max(other.low, track.low),
          high: Math.min(other.high, track.high),
          arrives: other.arrives ?? track.arrives,
          pieces: [...other.pieces, ...track.pieces],
        };
      }
      mine.push(track);
    }
    tracks.push(...mine);
  }
  for (const track of tracks)
    for (const { line, index } of track.pieces)
      trackOf.set(key(line, index), track);
  for (const track of tracks) {
    const seen = new Set<string>();
    for (const { line, index } of track.pieces) {
      const { points } = line;
      for (const [corner, far, next] of [
        [index, index - 1, index - 2],
        [index + 1, index + 2, index + 2],
      ]) {
        if (!points[far] || trackOf.get(key(line, next)) === track) continue;
        const at = points[corner][along];
        const side = Math.sign(points[far][across] - points[corner][across]);
        if (seen.has(`${at} ${side}`)) continue;
        seen.add(`${at} ${side}`);
        track.turns.push({ at, side });
      }
    }
  }
  tracks.sort(
    (a, b) =>
      a.at - b.at ||
      a.from - b.from ||
      a.to - b.to ||
      (a.source < b.source ? -1 : 1),
  );
  tracks.forEach((track, i) => (track.order = i));
  return tracks;
}

/** Lines crossed, and corners on top of each other, with `a` before `b`. */
function crossed(a: Track, b: Track): number {
  let count = 0;
  const into = (turn: Turn, other: Track, side: number) => {
    if (turn.side !== side) return 0;
    if (turn.at < other.from - SAME || turn.at > other.to + SAME) return 0;
    const end =
      Math.abs(turn.at - other.from) <= SAME ||
      Math.abs(turn.at - other.to) <= SAME;
    if (!end) return 1;
    // Two corners at the same place that turn to the same side can nest.
    return other.turns.some(
      (t) => Math.abs(t.at - turn.at) <= SAME && t.side !== side,
    )
      ? 1
      : 0;
  };
  for (const turn of a.turns) count += into(turn, b, 1);
  for (const turn of b.turns) count += into(turn, a, -1);
  return count;
}

/** The order of the tracks of a gap: the fewest crossings, then as found. */
function ordered(group: Track[], pairs: Map<Track, Track[]>): Track[] {
  // How much each track minds being placed before the ones left.
  const weight = new Map(group.map((t) => [t, new Map<Track, number>()]));
  for (const a of group)
    for (const b of pairs.get(a)!) {
      if (a.order > b.order) continue;
      // `a` is before `b` now. If one cannot get past the other, so it stays.
      const stays = b.at > a.high || a.at < b.low;
      const gain = stays ? -1000 : crossed(a, b) - crossed(b, a);
      if (gain > 0) weight.get(a)!.set(b, gain);
      else if (gain < 0) weight.get(b)!.set(a, -gain);
    }
  const left = new Set(group);
  const out: Track[] = [];
  while (left.size) {
    let best: Track | undefined,
      least = Infinity;
    for (const track of left) {
      let sum = 0;
      for (const [other, w] of weight.get(track)!)
        if (left.has(other)) sum += w;
      if (sum < least) {
        best = track;
        least = sum;
      }
    }
    left.delete(best!);
    out.push(best!);
  }
  return out;
}

/** Places the tracks of a gap in that order, as near as possible to it. */
function place(group: Track[], pairs: Map<Track, Track[]>): number[] {
  const index = new Map(group.map((t, i) => [t, i]));
  const near = group.map((t) => pairs.get(t)!.map((o) => index.get(o)!));
  const room = group.map(() => 1);
  const apart = (i: number, j: number) =>
    (group[i].arrives && group[i].arrives === group[j].arrives
      ? ARROWS
      : TRACK) * Math.min(room[i], room[j]);
  for (let round = 0; ; round++) {
    const tight = new Set<number>();
    /** Pushes everything after what it follows, or before what follows it. */
    const push = (at: number[], after: boolean) => {
      for (let k = 0; k < group.length; k++) {
        const i = after ? k : group.length - 1 - k;
        for (const j of near[i])
          if (after ? j < i : j > i)
            at[i] = after
              ? Math.max(at[i], at[j] + apart(i, j))
              : Math.min(at[i], at[j] - apart(i, j));
        const { low, high } = group[i];
        if (after ? at[i] < low : at[i] > high) at[i] = after ? low : high;
      }
    };
    const start = () => group.map((t) => t.at);
    const down = start(),
      up = start();
    push(down, true);
    push(down, false);
    push(up, false);
    push(up, true);
    group.forEach((t, i) => {
      if (down[i] < t.low - 0.01 || up[i] > t.high + 0.01) tight.add(i);
    });
    // Both are good answers, one to each side: so is the one between them.
    if (!tight.size || round === 14)
      return group.map((t, i) =>
        Math.min(t.high, Math.max(t.low, Math.round((down[i] + up[i]) / 2))),
      );
    // No room for all: closer together, but only where it is needed.
    for (const i of tight)
      for (const j of [i, ...near[i]])
        room[j] = Math.min(room[j], 0.8 ** (round + 1));
  }
}

function spread(lines: Line[], nearby: Nearby) {
  const { across, along } = nearby;
  const tracks = tracksOf(piecesOf(lines, nearby), across, along);
  const pairs = new Map<Track, Track[]>(tracks.map((t) => [t, []]));
  tracks.forEach((a, i) => {
    for (let j = i + 1; j < tracks.length; j++) {
      const b = tracks[j];
      if (b.at - a.at > NEAR) break;
      if (a.source === b.source) continue;
      if (a.from >= b.to + TOUCH || b.from >= a.to + TOUCH) continue;
      if (b.low - a.high >= TRACK) continue;
      pairs.get(a)!.push(b);
      pairs.get(b)!.push(a);
    }
  });
  const seen = new Set<Track>();
  for (const first of tracks) {
    if (seen.has(first)) continue;
    seen.add(first);
    const group = [first];
    for (const track of group)
      for (const other of pairs.get(track)!)
        if (!seen.has(other)) {
          seen.add(other);
          group.push(other);
        }
    group.sort((a, b) => a.order - b.order);
    const sorted = group.length > 1 ? ordered(group, pairs) : group;
    const at = group.length > 1 ? place(sorted, pairs) : [first.at];
    sorted.forEach((track, i) => {
      for (const { line, index } of track.pieces)
        for (const corner of [index, index + 1])
          line.points[corner] = { ...line.points[corner], [across]: at[i] };
    });
  }
  for (const line of lines) line.points = simplify(line.points);
}

/** Gives every source its own tracks. The lines are new arrays. */
export function separate(lines: Line[], all: Obstacles): Map<string, Point[]> {
  const moved = lines.map((line) => ({ ...line, points: [...line.points] }));
  // Once the corners are apart, the next round sees the crossings that the
  // first one could not.
  const horizontal = new Nearby(all, "y", "x"),
    vertical = new Nearby(all, "x", "y");
  for (let round = 0; round < 3; round++) {
    spread(moved, horizontal);
    spread(moved, vertical);
  }
  return new Map(moved.map(({ id, points }) => [id, points]));
}

/**
 * Where each line goes over another one, by line: the horizontal stretch
 * makes a bridge over the vertical one. Lines of one source just join.
 */
export function bridges(
  routes: Map<string, Point[]>,
  sourceOf: Map<string, string>,
): Map<string, Point[]> {
  const vertical: { x: number; top: number; bottom: number; source: string }[] =
    [];
  for (const [id, points] of routes)
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if (a.x === b.x)
        vertical.push({
          x: a.x,
          top: Math.min(a.y, b.y),
          bottom: Math.max(a.y, b.y),
          source: sourceOf.get(id) ?? id,
        });
    }
  vertical.sort((a, b) => a.x - b.x);
  const found = new Map<string, Point[]>();
  for (const [id, points] of routes) {
    const source = sourceOf.get(id) ?? id;
    const over = new Map<string, Point>();
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if (a.y !== b.y) continue;
      const left = Math.min(a.x, b.x) + BRIDGE,
        right = Math.max(a.x, b.x) - BRIDGE;
      let low = 0,
        high = vertical.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (vertical[mid].x < left) low = mid + 1;
        else high = mid;
      }
      for (let k = low; k < vertical.length && vertical[k].x <= right; k++) {
        const v = vertical[k];
        if (v.source !== source && v.top < a.y && v.bottom > a.y)
          over.set(`${v.x} ${a.y}`, { x: v.x, y: a.y });
      }
    }
    if (over.size) found.set(id, [...over.values()]);
  }
  return found;
}

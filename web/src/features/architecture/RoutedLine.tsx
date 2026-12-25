import {
  createContext,
  useContext,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { BaseEdge, useReactFlow, type EdgeProps } from "@xyflow/react";
import { bendOf, isMovable, moveStretch, type Bend } from "./layout/bends";
import type { Point } from "./layout/geometry";
import { routePath } from "./layout/route";

export interface LineActions {
  /** A drag starts: returns whether a shape would run over a card. */
  grab: (id: string) => (points: Point[]) => boolean;
  /** Keeps a line where it was left, or gives it back to the automatic one. */
  place: (id: string, bend: Bend | null) => void;
}
export const Lines = createContext<LineActions>({
  grab: () => () => false,
  place: () => {},
});

/** Pixels before a press on a line counts as moving it. */
const START = 3;

/**
 * A reference. Each of its stretches can be dragged sideways; one that would
 * run over a card stays at its edge until the pointer is past the card.
 */
export function RoutedLine({ id, data, style }: EdgeProps) {
  const lines = useContext(Lines);
  const { screenToFlowPosition } = useReactFlow();
  const [moving, setMoving] = useState<Point[] | null>(null);
  const drag = useRef<{
    index: number;
    points: Point[];
    vertical: boolean;
    from: Point;
    offset: number;
    over: (points: Point[]) => boolean;
  } | null>(null);
  const points = moving ?? (data?.points as Point[] | undefined) ?? [];
  const over = data?.over as Point[] | undefined;
  const start = (event: PointerEvent<SVGGElement>) => {
    const index = Number((event.target as SVGElement).dataset.stretch);
    if (event.button !== 0 || !event.isPrimary || !points[index + 1]) return;
    const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const vertical = points[index].x === points[index + 1].x;
    drag.current = {
      index,
      points,
      vertical,
      from: { x: event.clientX, y: event.clientY },
      offset: vertical ? points[index].x - at.x : points[index].y - at.y,
      over: lines.grab(id),
    };
    // Of the group: the stretches change while the line does.
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<SVGGElement>) => {
    const now = drag.current;
    if (!now) return;
    const far = now.vertical
      ? event.clientX - now.from.x
      : event.clientY - now.from.y;
    if (!moving && Math.abs(far) < START) return;
    const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const next = moveStretch(
      now.points,
      now.index,
      (now.vertical ? at.x : at.y) + now.offset,
    );
    if (!now.over(next)) setMoving(next);
  };
  const end = (keep: boolean) => {
    if (!drag.current) return;
    drag.current = null;
    if (moving && keep) lines.place(id, bendOf(moving));
    setMoving(null);
  };
  return (
    <>
      <BaseEdge
        id={id}
        path={routePath(points, moving ? [] : over)}
        style={style}
        interactionWidth={0}
      />
      <g
        className={`line-stretches nopan nodrag ${moving ? "is-moving" : ""}`}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        onDoubleClick={(event) => {
          event.stopPropagation();
          lines.place(id, null);
        }}
      >
        <title>
          Arrastra para mover la línea. Doble clic para volver a la automática.
        </title>
        {points.slice(1).map((b, i) => {
          const a = points[i];
          return (
            isMovable(points, i) && (
              <path
                key={i}
                data-stretch={i}
                className={a.x === b.x ? "is-vertical" : "is-horizontal"}
                d={`M${a.x} ${a.y}L${b.x} ${b.y}`}
              />
            )
          );
        })}
      </g>
    </>
  );
}

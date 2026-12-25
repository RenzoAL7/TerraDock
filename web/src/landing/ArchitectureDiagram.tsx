import { UserRound } from "lucide-react";
import { iconImages } from "../lib/iconImages";
import {
  CARD,
  diagrams,
  PERSON,
  WIDTH,
  type ArchitectureId,
  type Group,
  type Link,
  type Piece,
} from "./diagrams";
import { useText } from "./text";

const sizeOf = (piece: Piece) => (piece.icon ? CARD : PERSON);

function Icon({
  name,
  x,
  y,
  size,
}: {
  name: string;
  x: number;
  y: number;
  size: number;
}) {
  return (
    <image
      className={name.startsWith("OCI_") ? "diagram-oci" : undefined}
      href={iconImages[name]}
      x={x}
      y={y}
      width={size}
      height={size}
    />
  );
}

function GroupBox({ group }: { group: Group }) {
  const { groups } = useText().architectures;
  const { kind, x, y, width, height } = group;
  return (
    <g className={`diagram-${kind}`}>
      <rect x={x} y={y} width={width} height={height} rx={10} />
      {kind === "cloud" ? (
        <text x={x + 16} y={y + 24}>
          {group.name}
        </text>
      ) : (
        <>
          <Icon name={group.icon} x={x + 12} y={y + 9} size={18} />
          <text x={x + 38} y={y + 23}>
            {groups[group.label]}
          </text>
        </>
      )}
    </g>
  );
}

function PieceCard({ piece, name }: { piece: Piece; name: string }) {
  const { x, y, icon, service } = piece;
  const { width, height } = sizeOf(piece);
  return (
    <g className={icon ? "diagram-piece" : "diagram-person"}>
      <rect x={x} y={y} width={width} height={height} rx={9} />
      {icon ? (
        <Icon name={icon} x={x + 12} y={y + 12} size={32} />
      ) : (
        <UserRound x={x + 10} y={y + 18} width={20} height={20} />
      )}
      <text x={x + (icon ? 54 : 37)} y={y + (service ? 25 : 32.5)}>
        {name}
      </text>
      {service && (
        <text className="diagram-service" x={x + 54} y={y + 42}>
          {service}
        </text>
      )}
    </g>
  );
}

/**
 * An elbow between two pieces: across the gap between them if one is beside
 * the other, or up and down if they overlap. The label goes halfway.
 */
function route(link: Link, pieces: Piece[]) {
  const [from, to] = [link.from, link.to].map((id) =>
    pieces.find((piece) => piece.id === id)!,
  );
  const a = sizeOf(from);
  const b = sizeOf(to);
  const beside = from.x + a.width < to.x;
  if (beside) {
    const [x1, x2] = [from.x + a.width, to.x];
    const [y1, y2] = [from.y + a.height / 2, to.y + b.height / 2];
    const middle = link.bend ?? (x1 + x2) / 2;
    return {
      path: `M${x1} ${y1}H${middle}V${y2}H${x2 - 2}`,
      at: { x: middle, y: y1 === y2 ? y1 - 14 : (y1 + y2) / 2 },
      over: y1 !== y2,
    };
  }
  const down = to.y > from.y;
  const [x1, x2] = [from.x + a.width / 2, to.x + b.width / 2];
  const [y1, y2] = down ? [from.y + a.height, to.y] : [from.y, to.y + b.height];
  const middle = (y1 + y2) / 2;
  return {
    path: `M${x1} ${y1}V${middle}H${x2}V${y2 + (down ? -2 : 2)}`,
    at: { x: (x1 + x2) / 2, y: middle },
    over: true,
  };
}

export function ArchitectureDiagram({ id }: { id: ArchitectureId }) {
  const { height, groups, pieces, links } = diagrams[id];
  const text = useText().architectures.items[id];
  const lines = links.map((link) => ({ ...link, ...route(link, pieces) }));
  return (
    <svg
      className="diagram"
      viewBox={`-1 -1 ${WIDTH + 2} ${height + 2}`}
      role="img"
      aria-label={`${text.name}. ${text.summary}`}
    >
      <defs>
        {/* invert(1) hue-rotate(180deg), for Oracle's icons in the dark. */}
        <filter id="oci-dark" colorInterpolationFilters="sRGB">
          <feColorMatrix values="0.574 -1.43 -0.144 0 1 -0.426 -0.43 -0.144 0 1 -0.426 -1.43 0.856 0 1 0 0 0 1 0" />
        </filter>
        <marker
          id="diagram-arrow"
          viewBox="0 0 8 8"
          refX={6}
          refY={4}
          markerWidth={7}
          markerHeight={7}
          orient="auto"
        >
          <path d="M0 0.5 7 4 0 7.5Z" />
        </marker>
      </defs>
      {groups.map((group) => (
        <GroupBox key={`${group.x},${group.y}`} group={group} />
      ))}
      {lines.map(({ from, to, reserve, path }) => (
        <path
          className={`diagram-link${reserve ? " diagram-reserve" : ""}`}
          key={`${from}-${to}`}
          d={path}
          markerEnd="url(#diagram-arrow)"
        />
      ))}
      {pieces.map((piece) => (
        <PieceCard key={piece.id} piece={piece} name={text.nodes[piece.id]} />
      ))}
      {lines.map(
        ({ from, to, label, at, over }) =>
          label && (
            <text
              className={`diagram-link-label${over ? " diagram-label-over" : ""}`}
              key={`${from}-${to}`}
              x={at.x}
              y={at.y + 4}
            >
              {text.links?.[label]}
            </text>
          ),
      )}
    </svg>
  );
}

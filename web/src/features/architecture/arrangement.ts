import type { Bends } from "./layout/bends";
import type { ResourceNode } from "./graph";
import { sizeOf, type Size } from "./layout/geometry";
import { stabilize } from "./layout/stable";

/** Where everything is: what moving, "Ordenar" and undoing them change. */
export interface Arrangement {
  nodes: Record<string, { parentId?: string; x: number; y: number } & Size>;
  lines: Bends;
}

export const arrangementOf = (
  nodes: ResourceNode[],
  lines: Bends,
): Arrangement => ({
  nodes: Object.fromEntries(
    nodes.map((node) => [
      node.id,
      { parentId: node.parentId, ...node.position, ...sizeOf(node) },
    ]),
  ),
  lines,
});

/**
 * Puts the nodes back where they were. Resources that did not exist then stay
 * where they are, and make room if the others come back on top of them.
 */
export function arrange(
  nodes: ResourceNode[],
  { nodes: places }: Arrangement,
): ResourceNode[] {
  let known = 0;
  const next = nodes.map((node) => {
    const place = Object.hasOwn(places, node.id) ? places[node.id] : undefined;
    if (!place || place.parentId !== node.parentId) return node;
    known++;
    const { x, y, width, height } = place;
    return {
      ...node,
      position: { x, y },
      style: { ...node.style, width, height },
    };
  });
  return known === nodes.length && known === Object.keys(places).length
    ? next
    : stabilize(next, next, []);
}

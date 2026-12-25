import type { Resource } from "../../../lib/types";
import type { ResourceNode } from "../graph";
import { absoluteBoxes, laneOf, type Box, type Rect } from "./geometry";

/**
 * The outline of each cloud: a frame with its name around everything the
 * project declares in it. It is not a node. It is measured from the ones
 * inside, so it follows them wherever they are dragged, and nothing in the
 * model or in the saved places knows about it.
 */
export type Cloud = "aws" | "azure" | "google" | "oci";

export const cloudNames: Record<Cloud, string> = {
  aws: "AWS",
  azure: "Azure",
  google: "Google Cloud",
  oci: "Oracle Cloud",
};
const providers: Record<string, Cloud> = {
  aws: "aws",
  awscc: "aws",
  azurerm: "azure",
  azuread: "azure",
  azapi: "azure",
  google: "google",
  "google-beta": "google",
  oci: "oci",
};

/** Space between the outline and what is inside; the name goes on top. */
export const CLOUD_PAD = { top: 52, side: 24, bottom: 24 };
/** Height of the corner with the name. */
export const CLOUD_TAG = 24;

/**
 * The cloud a block belongs to. Modules, variables and resources of other
 * providers (`random_id`) are in none.
 */
export function cloudOf(r: Resource): Cloud | undefined {
  if (laneOf(r) || !r.type.includes("_")) return undefined;
  const provider = r.type.slice(0, r.type.indexOf("_"));
  return Object.hasOwn(providers, provider) ? providers[provider] : undefined;
}

export interface CloudFrame extends Rect {
  cloud: Cloud;
  name: string;
  /** Where its provider creates things, if the code says it. */
  region?: string;
}

/** The corner of an outline with the name and the region. */
export const tagOf = ({ x, y, name, region }: CloudFrame): Rect => ({
  x,
  y,
  width: name.length * 7.5 + 24 + (region ? region.length * 6.8 + 10 : 0),
  height: CLOUD_TAG,
});

/** The outline around some boxes. */
export function frameOf(boxes: Rect[]): Rect {
  const left = Math.min(...boxes.map((b) => b.x)),
    top = Math.min(...boxes.map((b) => b.y));
  return {
    x: left - CLOUD_PAD.side,
    y: top - CLOUD_PAD.top,
    width:
      Math.max(...boxes.map((b) => b.x + b.width)) - left + CLOUD_PAD.side * 2,
    height:
      Math.max(...boxes.map((b) => b.y + b.height)) -
      top +
      CLOUD_PAD.top +
      CLOUD_PAD.bottom,
  };
}

/** The region of each cloud, when all its provider blocks agree on one. */
function regions(nodes: ResourceNode[]) {
  const found = new Map<Cloud, string | undefined>();
  for (const { data } of nodes) {
    const { block, name, properties } = data.resource;
    if (block !== "provider" || !Object.hasOwn(providers, name)) continue;
    const value = properties.find((p) => p.name === "region")?.value;
    const region = typeof value === "string" ? value : undefined;
    const cloud = providers[name];
    if (!found.has(cloud)) found.set(cloud, region);
    else if (found.get(cloud) !== region) found.set(cloud, undefined);
  }
  return found;
}

export function cloudFrames(
  nodes: ResourceNode[],
  boxes: Box[] = absoluteBoxes(nodes),
): CloudFrame[] {
  const inside = new Map<Cloud, Box[]>();
  for (const box of boxes) {
    if (box.node.parentId) continue;
    const cloud = cloudOf(box.node.data.resource);
    if (!cloud) continue;
    const list = inside.get(cloud);
    if (list) list.push(box);
    else inside.set(cloud, [box]);
  }
  const region = regions(nodes);
  return [...inside]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([cloud, list]) => ({
      cloud,
      name: cloudNames[cloud],
      region: region.get(cloud),
      ...frameOf(list),
    }));
}

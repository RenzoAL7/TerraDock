import { describe, expect, it } from "vitest";
import type { Resource, ResourceEdge } from "../../../lib/types";
import { buildGraph, type ResourceNode } from "../graph";
import { cloudFrames, cloudOf } from "./clouds";
import { absoluteBoxes, laneOf, overlaps } from "./geometry";
import { stabilize } from "./stable";
import { overlapping, reference, resource, shuffled } from "./testFixtures";

const layered = (resources: Resource[], edges: ResourceEdge[] = []) =>
  buildGraph(resources, edges, "", "", "layered");

const provider = (name: string, region?: string): Resource => ({
  ...resource(`provider.${name}`),
  properties: region
    ? [
        {
          name: "region",
          expression: `"${region}"`,
          value: region,
          editable: true,
          kind: "literal",
          line: 1,
          deferred: false,
        } as Resource["properties"][number],
      ]
    : [],
});

const two = [
  provider("aws", "us-east-1"),
  provider("oci"),
  resource("var.compartment"),
  resource("aws_vpc.main"),
  resource("aws_subnet.app", "aws_vpc.main"),
  resource("aws_instance.app", "aws_subnet.app"),
  resource("aws_s3_bucket.files"),
  resource("oci_core_vcn.main"),
  resource("oci_objectstorage_bucket.copy"),
  resource("random_id.suffix"),
  resource("output.url"),
];
const references = [
  reference("oci_objectstorage_bucket.copy", "aws_s3_bucket.files"),
  reference("var.compartment", "oci_core_vcn.main"),
  reference("aws_instance.app", "output.url"),
  reference("random_id.suffix", "aws_s3_bucket.files"),
];

/** What is inside an outline and does not belong there. */
function strangers(nodes: ResourceNode[]) {
  const frames = cloudFrames(nodes);
  const found = frames.flatMap((frame) =>
    absoluteBoxes(nodes)
      .filter(
        (box) =>
          !box.node.parentId &&
          cloudOf(box.node.data.resource) !== frame.cloud &&
          overlaps(frame, box, 0),
      )
      .map((box) => `${box.node.id} in ${frame.cloud}`),
  );
  for (const a of frames)
    for (const b of frames)
      if (a.cloud < b.cloud && overlaps(a, b, 0))
        found.push(`${a.cloud} on ${b.cloud}`);
  return found;
}

describe("clouds", () => {
  it("knows the cloud of each block", () => {
    const of = (id: string) => cloudOf(resource(id));
    expect(of("aws_vpc.main")).toBe("aws");
    expect(of("azurerm_subnet.app")).toBe("azure");
    expect(of("google_compute_instance.vm")).toBe("google");
    expect(of("oci_core_vcn.main")).toBe("oci");
    for (const id of ["random_id.x", "var.aws_region", "provider.aws"])
      expect(of(id), id).toBeUndefined();
  });

  it("frames each cloud apart, with only its own resources inside", () => {
    const { nodes } = layered(two, references);
    const frames = cloudFrames(nodes);
    expect(frames.map(({ name, region }) => [name, region])).toEqual([
      ["AWS", "us-east-1"],
      ["Oracle Cloud", undefined],
    ]);
    expect(strangers(nodes)).toEqual([]);
    expect(overlapping(nodes)).toEqual([]);
    // The one the other refers to goes first.
    const [aws, oci] = frames;
    expect(oci.x < aws.x || oci.y < aws.y).toBe(true);
  });

  it("does not say a region when the providers use several", () => {
    const { nodes } = layered([
      provider("aws", "us-east-1"),
      { ...provider("aws", "eu-west-1"), id: "provider.aws.europe" },
      resource("aws_vpc.main"),
    ]);
    expect(cloudFrames(nodes)[0].region).toBeUndefined();
  });

  it("follows what is dragged", () => {
    const { nodes } = layered(two, references);
    const before = cloudFrames(nodes)[0];
    const moved = nodes.map((n) =>
      n.id === "aws_s3_bucket.files"
        ? { ...n, position: { x: n.position.x, y: n.position.y + 500 } }
        : n,
    );
    const after = cloudFrames(moved)[0];
    expect(after.y).toBe(before.y);
    expect(after.height).toBeGreaterThan(before.height + 300);
  });

  it("places what is typed in its own cloud", () => {
    const more = [
      ...["a", "b", "c", "d", "e", "f"].flatMap((name) => [
        resource(`aws_sqs_queue.${name}`),
        resource(`oci_queue_queue.${name}`),
      ]),
      resource("google_storage_bucket.first"),
      resource("google_storage_bucket.second"),
      resource("var.other"),
      resource("module.vendor"),
    ];
    for (const seed of [1, 2, 3, 4]) {
      let resources = two;
      let { nodes } = layered(resources, references);
      for (const added of shuffled(more, seed)) {
        const kept = new Map(nodes.map((n) => [n.id, n.position]));
        resources = [...resources, added];
        const next = buildGraph(resources, references, "");
        nodes = stabilize(nodes, next.nodes, next.edges);
        expect(strangers(nodes), `${seed} ${added.id}`).toEqual([]);
        expect(overlapping(nodes), `${seed} ${added.id}`).toEqual([]);
        // Variables on the left never move because of a resource.
        for (const n of nodes)
          if (laneOf(n.data.resource) === 1)
            expect(n.position).toEqual(kept.get(n.id));
      }
    }
  });

  it("moves another cloud as a whole when an outline grows into it", () => {
    const start = layered(two, references).nodes;
    const at = (nodes: ResourceNode[], id: string) =>
      nodes.find((n) => n.id === id)!.position;
    const inside = Array.from({ length: 6 }, (_, i) =>
      resource(`aws_instance.more${i}`, "aws_subnet.app"),
    );
    const next = buildGraph([...two, ...inside], references, "");
    const nodes = stabilize(start, next.nodes, next.edges);
    expect(strangers(nodes)).toEqual([]);
    const move = (id: string) => ({
      x: at(nodes, id).x - at(start, id).x,
      y: at(nodes, id).y - at(start, id).y,
    });
    expect(move("oci_core_vcn.main")).toEqual(
      move("oci_objectstorage_bucket.copy"),
    );
  });
});

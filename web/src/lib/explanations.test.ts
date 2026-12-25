import { describe, expect, it } from "vitest";
import { examples } from "../demo/examples";
import { templates } from "../features/create/templates";
import {
  blockExplanations,
  explanationOf,
  propertyNotes,
  resourceExplanations,
} from "./explanations";
import type { Resource } from "./types";

const block = (
  id: string,
  kind: Resource["block"],
  type: string,
  properties: Record<string, string> | [string, string][] = {},
  dependsOn: string[] = [],
): Resource => ({
  id,
  block: kind,
  type,
  name: id.slice(id.indexOf(".") + 1),
  file: "main.tf",
  line: 1,
  category: "other",
  label: id,
  properties: (Array.isArray(properties)
    ? properties
    : Object.entries(properties)
  ).map(([name, expression]) => ({
    name,
    expression,
    kind: "expression",
    editable: false,
    line: 1,
  })),
  dependsOn,
});
const notesOf = (resource: Resource) =>
  propertyNotes(resource, explanationOf(resource)!);

/** Each resource of the examples, with the names it declares at the top. */
const written = examples.flatMap((example) =>
  [
    ...example.content.matchAll(/^resource "(\w+)" "\w+" \{\n([\s\S]*?)^\}/gm),
  ].map(([, type, body]) => ({
    type,
    names: [...body.matchAll(/^ {2}(\w+)\s*[={]/gm)].map(([, name]) => name),
  })),
);

describe("explanations", () => {
  it("cover every type of the palette, with each argument it writes", () => {
    for (const { type, attributes } of templates) {
      expect(resourceExplanations, type).toHaveProperty(type);
      for (const { name } of attributes)
        expect(
          resourceExplanations[type].properties,
          `${type}.${name}`,
        ).toHaveProperty(name);
    }
  });

  it("cover every type of the examples, with each argument they use", () => {
    expect(written.length).toBeGreaterThan(15);
    for (const { type, names } of written) {
      expect(resourceExplanations, type).toHaveProperty(type);
      const resource = block(
        `${type}.x`,
        "resource",
        type,
        names.map((name): [string, string] => [name, '""']),
      );
      const explained = notesOf(resource).declared.map((note) => note.name);
      expect(explained, type).toEqual([...new Set(names)]);
    }
  });

  it("cover the blocks of the language", () => {
    for (const kind of [
      "variable",
      "local",
      "output",
      "provider",
      "data",
      "module",
    ] as const)
      expect(explanationOf(block(`${kind}.x`, kind, kind))).toBe(
        blockExplanations[kind],
      );
    // A query is explained as such, not as the resource it asks about.
    expect(explanationOf(block("data.aws_vpc.x", "data", "aws_vpc"))).toBe(
      blockExplanations.data,
    );
  });

  it("are missing, not generic, for a type nobody has explained", () => {
    for (const type of ["aws_sqs_queue", "random_id", "constructor"])
      expect(
        explanationOf(block(`${type}.x`, "resource", type)),
      ).toBeUndefined();
  });

  it("stay short and link to the official pages", () => {
    const all = [
      ...Object.values(resourceExplanations),
      ...Object.values(blockExplanations),
    ];
    for (const { summary, properties, docs } of all) {
      expect(summary.length).toBeLessThanOrEqual(170);
      for (const text of Object.values(properties))
        expect(text.length, text).toBeLessThanOrEqual(190);
      for (const text of [summary, ...Object.values(properties)])
        expect(text).toMatch(/^[A-ZÁÉÍÓÚ].*\.$/);
      expect(docs.length).toBeGreaterThan(0);
      for (const { href } of docs)
        expect(href).toMatch(
          /^https:\/\/(docs\.aws\.amazon\.com|docs\.oracle\.com|docs\.cloud\.google\.com|learn\.microsoft\.com|registry\.terraform\.io|developer\.hashicorp\.com)\//,
        );
    }
    for (const [type, { docs }] of Object.entries(resourceExplanations))
      expect(docs.map((doc) => new URL(doc.href).hostname)).toEqual([
        {
          aws: "docs.aws.amazon.com",
          azurerm: "learn.microsoft.com",
          google: "docs.cloud.google.com",
          oci: "docs.oracle.com",
        }[type.split("_")[0]],
        "registry.terraform.io",
      ]);
  });

  it("only explain the region of the AWS provider", () => {
    const region = { region: '"us-east-1"' };
    const names = (id: string) =>
      notesOf(block(id, "provider", "provider", region)).declared.map(
        (note) => note.name,
      );
    expect(names("provider.aws")).toEqual(["region"]);
    expect(names("provider.aws.west")).toEqual(["region"]);
    expect(names("provider.google-beta")).toEqual(["region"]);
    expect(names("provider.googleworkspace")).toEqual([]);
    expect(names("provider.awscc")).toEqual([]);
  });
});

describe("property notes", () => {
  it("say which property connects the block with each reference", () => {
    const { declared, others } = notesOf(
      block(
        "aws_instance.api",
        "resource",
        "aws_instance",
        {
          subnet_id: "aws_subnet.app.id",
          user_data: "templatefile(var.script, {})",
          monitoring: "true",
        },
        ["aws_subnet.app", "var.script"],
      ),
    );
    expect(declared).toEqual([
      {
        name: "subnet_id",
        text: resourceExplanations.aws_instance.properties.subnet_id,
        references: ["aws_subnet.app"],
      },
      // Not explained, but it is why the diagram draws the line.
      { name: "user_data", text: undefined, references: ["var.script"] },
    ]);
    expect(others.map((note) => note.name)).toEqual([
      "ami",
      "instance_type",
      "vpc_security_group_ids",
    ]);
  });

  it("gather repeated nested blocks in one note", () => {
    const { declared } = notesOf(
      block(
        "aws_security_group.app",
        "resource",
        "aws_security_group",
        [
          [
            "ingress",
            "ingress {\n security_groups = [aws_security_group.lb.id]",
          ],
          [
            "ingress",
            "ingress {\n security_groups = [aws_security_group.vpn.id]",
          ],
        ],
        ["aws_security_group.lb", "aws_security_group.vpn"],
      ),
    );
    expect(declared).toHaveLength(1);
    expect(declared[0].references).toEqual([
      "aws_security_group.lb",
      "aws_security_group.vpn",
    ]);
  });

  it("do not mistake a longer name or a data source for the reference", () => {
    const { declared } = notesOf(
      block(
        "aws_subnet.a",
        "resource",
        "aws_subnet",
        {
          vpc_id: "data.aws_vpc.main.id",
          cidr_block: "var.cidr_app",
          availability_zone: "aws_vpc.main-2.zone",
        },
        ["aws_vpc.main", "aws_vpc.main-2", "data.aws_vpc.main", "var.cidr"],
      ),
    );
    expect(declared.map((note) => note.references)).toEqual([
      ["data.aws_vpc.main"],
      [],
      ["aws_vpc.main-2"],
    ]);
  });

  it("recognize provider configurations by the name the code gives them", () => {
    const { declared } = notesOf(
      block("aws_vpc.main", "resource", "aws_vpc", { provider: "aws.west" }, [
        "provider.aws.west",
      ]),
    );
    expect(declared[0].references).toEqual(["provider.aws.west"]);
  });

  it("leave the inputs of a module unexplained", () => {
    const { declared } = notesOf(
      block("module.app", "module", "module", {
        source: '"./app"',
        tags: "{}",
        provider: '"x"',
        count: "2",
      }),
    );
    expect(declared.map((note) => note.name)).toEqual(["source", "count"]);
  });
});

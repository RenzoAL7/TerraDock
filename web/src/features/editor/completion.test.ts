import { describe, expect, it } from "vitest";
import type { Resource } from "../../lib/types";
import { resourceExplanations } from "../../lib/explanations";
import { templates } from "../create/templates";
import catalog from "./catalog.json";
import { complete, matching, rest } from "./completion";
import { targets, values } from "./values";

const resource = (id: string, block: Resource["block"] = "resource") =>
  ({ id, block, type: id.split(".")[0], name: "" }) as Resource;

/** Suggestions at the `|` of a text, with what accepting the first writes. */
function at(source: string, resources: Resource[] = [], explicit = false) {
  const offset = source.indexOf("|");
  const text = source.replace("|", "");
  const found = complete(text, offset, resources, explicit);
  const items = found ? matching(found, text, offset) : [];
  return {
    labels: items.map(({ label }) => label),
    items,
    accept(label = items[0]?.label) {
      const item = items.find((i) => i.label === label)!;
      return text.slice(0, found!.from) + item.insert + text.slice(found!.to);
    },
  };
}
const inside = (type: string, line: string) =>
  `resource "${type}" "x" {\n  ${line}\n}\n`;

describe("values of an argument", () => {
  it("lists the sizes of a family of instances, from the smallest", () => {
    const t3 = at(inside("aws_instance", 'instance_type = "t3.|"'));
    expect(t3.labels).toEqual([
      "t3.nano",
      "t3.micro",
      "t3.small",
      "t3.medium",
      "t3.large",
      "t3.xlarge",
      "t3.2xlarge",
    ]);
    expect(t3.items[1].detail).toBe("2 vCPU · 1 GiB");
    expect(t3.accept("t3.micro")).toBe(
      inside("aws_instance", 'instance_type = "t3.micro"'),
    );
  });

  it("closes the quotes that are missing, and replaces the whole value", () => {
    expect(
      at(inside("aws_instance", 'instance_type = "t3.|')).accept("t3.small"),
    ).toBe(inside("aws_instance", 'instance_type = "t3.small"'));
    expect(
      at(inside("aws_instance", 'instance_type = "t3.|micro"')).accept(
        "t3.large",
      ),
    ).toBe(inside("aws_instance", 'instance_type = "t3.large"'));
  });

  it("starts with the usual sizes, and says which ones are ARM", () => {
    const all = at(inside("aws_instance", 'instance_type = "|"'));
    expect(all.labels[0]).toBe("t3.nano");
    expect(all.items.length).toBeGreaterThan(1000);
    const arm = (type: string) =>
      all.items.find(({ label }) => label === type)!.detail!.includes("ARM");
    expect(["t4g.micro", "m7g.large", "a1.large"].every(arm)).toBe(true);
    expect(["t3.micro", "g4dn.xlarge", "m7i.large"].some(arm)).toBe(false);
  });

  it("knows the values of other services and clouds", () => {
    for (const [type, line, label] of [
      ["aws_db_instance", 'instance_class = "db.t3.|"', "db.t3.micro"],
      ["aws_lambda_function", 'runtime = "python|"', "python3.13"],
      ["aws_ebs_volume", 'type = "|"', "gp3"],
      ["aws_lambda_function", 'architectures = ["|"]', "arm64"],
      ["oci_core_instance", 'shape = "VM.Standard.E5|"', "VM.Standard.E5.Flex"],
      ["azurerm_storage_account", 'account_tier = "|"', "Premium"],
      ["azurerm_virtual_network", 'location = "eastus|"', "eastus2"],
      [
        "azurerm_linux_virtual_machine",
        'size = "Standard_B2|"',
        "Standard_B2ats_v2",
      ],
      ["oci_objectstorage_bucket", 'access_type = "|"', "NoPublicAccess"],
      ["oci_load_balancer_load_balancer", 'shape = "|"', "flexible"],
    ])
      expect(at(inside(type, line)).labels, line).toContain(label);
    expect(at('provider "oci" {\n  region = "sa-|"\n}').labels).toContain(
      "sa-saopaulo-1",
    );
    expect(
      at(inside("oci_core_instance", 'source_details {\n    source_type = "|"'))
        .labels,
    ).toEqual(["image", "bootVolume"]);
  });

  it("writes the quotes itself when there are none", () => {
    const line = at(inside("aws_ebs_volume", "type = |"));
    expect(line.accept("gp3")).toBe(inside("aws_ebs_volume", 'type = "gp3"'));
    expect(at(inside("aws_vpc", "enable_dns_support = |")).labels).toEqual([
      "true",
      "false",
    ]);
  });
});

describe("references", () => {
  const source = (line: string) =>
    `resource "aws_vpc" "main" {\n}\nvariable "ami_id" {\n}\n${inside("aws_instance", line)}`;

  it("offers what the argument needs, even before typing", () => {
    expect(
      at(
        `resource "aws_vpc" "main" {\n}\n${inside("aws_subnet", "vpc_id = |")}`,
      ).labels,
    ).toEqual(["aws_vpc.main.id"]);
    expect(at(source("ami = |")).labels).toEqual(["var.ami_id"]);
    // Nothing to say about a name: silence until it is asked for.
    expect(at(source("key_name = |")).labels).toEqual([]);
    expect(at(source("key_name = |"), [], true).labels).toContain("var.ami_id");
  });

  it("puts brackets around the one reference of a list", () => {
    const groups = [resource("aws_security_group.web")];
    const written = (line: string) =>
      at(inside("aws_instance", line), groups).accept(
        "aws_security_group.web.id",
      );
    expect(written("vpc_security_group_ids = |")).toContain(
      "= [aws_security_group.web.id]\n",
    );
    expect(written("vpc_security_group_ids = [|]")).toContain(
      "= [aws_security_group.web.id]\n",
    );
  });

  it("follows the dots: type, name and data", () => {
    const vpc = [
      resource("aws_vpc.main"),
      resource("aws_vpc.other"),
      resource("data.aws_ami.linux", "data"),
    ];
    const value = (text: string) => at(`locals {\n  a = ${text}\n}`, vpc);
    expect(value("aws_vpc.|").labels).toEqual(["main", "other"]);
    const data = value("aws_vpc.main.|").labels;
    expect(data.slice(0, 2)).toEqual(["id", "arn"]);
    expect(data).toContain("cidr_block");
    expect(value("aws_vpc.main[0].|").labels).toContain("id");
    expect(value("data.|").labels).toEqual(["aws_ami"]);
    expect(value("data.aws_ami.linux.i|").labels[0]).toBe("id");
    expect(value('"${aws_vpc.main.a|}"').labels[0]).toBe("arn");
    expect(value("nothing.|").labels).toEqual([]);
  });

  it("knows the blocks written since the last valid code", () => {
    expect(at(source("subnet_id = aws_|")).labels).toContain("aws_vpc.main");
    expect(at(source("ami = var.|")).labels).toEqual(["ami_id"]);
  });
});

describe("Azure", () => {
  it("says the size of each machine, and which ones are ARM", () => {
    const sizes = at(
      inside("azurerm_linux_virtual_machine", 'size = "Standard_|"'),
    ).items;
    expect(sizes.length).toBeGreaterThan(500);
    const detail = (size: string) =>
      sizes.find(({ label }) => label === size)!.detail;
    expect(detail("Standard_B2ats_v2")).toBe("2 vCPU · 1 GiB");
    expect(detail("Standard_B2pts_v2")).toBe("2 vCPU · 1 GiB · ARM");
  });

  it("offers its provider, its types and what is already declared", () => {
    expect(at('provider "az|"').labels).toEqual(["azurerm"]);
    expect(at('resource "azurerm_sub|" "x" {\n}').labels).toContain(
      "azurerm_subnet",
    );
    const group = [resource("azurerm_resource_group.main")];
    expect(
      at(inside("azurerm_subnet", "resource_group_name = |"), group, true)
        .labels[0],
    ).toBe("azurerm_resource_group.main.name");
  });
});

describe("Google Cloud", () => {
  it("starts with the small machines, and says which ones are ARM", () => {
    const { items } = at(
      inside("google_compute_instance", 'machine_type = "|"'),
    );
    expect(items.length).toBeGreaterThan(400);
    expect(items[0].label).toMatch(/^e2-/);
    const detail = (type: string) =>
      items.find(({ label }) => label === type)!.detail;
    expect(detail("e2-micro")).toBe("2 vCPU · 1 GB");
    expect(detail("c4a-standard-1")).toBe("1 vCPU · 4 GB · ARM");
  });

  it("offers zones, regions and the groups of regions of a bucket", () => {
    const labels = (type: string, line: string) =>
      at(inside(type, line)).labels;
    expect(labels("google_compute_disk", 'zone = "us-central1|"')).toContain(
      "us-central1-a",
    );
    const regions = labels("google_compute_address", 'region = "us-central|"');
    expect(regions).toEqual(["us-central1"]);
    expect(labels("google_storage_bucket", 'location = "|"')[0]).toBe("US");
    expect(
      labels("google_cloud_run_v2_service", 'location = "us-central|"'),
    ).toEqual(["us-central1"]);
  });

  it("offers its provider, its types and what is already declared", () => {
    expect(at('provider "goo|"').labels).toEqual(["google"]);
    const network = [resource("google_compute_network.main")];
    expect(
      at(inside("google_compute_subnetwork", "network = |"), network, true)
        .labels[0],
    ).toBe("google_compute_network.main.id");
  });
});

describe("blocks and arguments", () => {
  it("offers the types of a resource, first the ones TerraDock explains", () => {
    const types = at('resource "aws_|" "x" {\n}').labels;
    expect(types).toContain("aws_instance");
    expect(Object.hasOwn(resourceExplanations, types[0])).toBe(true);
    expect(at('resource "oci_core_v|').accept("oci_core_vcn")).toBe(
      'resource "oci_core_vcn"',
    );
    expect(at('data "aws_a|"').labels).toContain("aws_ami");
  });

  it("offers the arguments of the type that are missing", () => {
    const names = at(
      `resource "aws_subnet" "x" {\n  vpc_id = aws_vpc.main.id\n  c|\n  cidr_block = "10.0.1.0/24"\n}`,
    );
    expect(names.labels).not.toContain("cidr_block");
    expect(names.labels).toContain("customer_owned_ipv4_pool");
    const vcn = at(inside("oci_core_subnet", "|"), [], true);
    expect(vcn.items.slice(0, 2).map(({ detail }) => detail)).toEqual([
      "Obligatorio",
      "Obligatorio",
    ]);
    expect(at(inside("oci_core_subnet", "vcn|")).accept()).toContain(
      "  vcn_id = \n",
    );
    // An argument can be renamed without touching its value.
    expect(at(inside("aws_vpc", 'cidr_bl| = "a"')).accept()).toBe(
      inside("aws_vpc", 'cidr_block = "a"'),
    );
  });

  it("goes inside nested blocks", () => {
    const nested = (line: string) =>
      inside("oci_core_instance", `create_vnic_details {\n    ${line}\n  }`);
    expect(at(nested("sub|")).labels).toContain("subnet_id");
    expect(
      at(inside("aws_security_group", 'dynamic "ingress" {\n content {\n fr|'))
        .labels,
    ).toContain("from_port");
    expect(
      at(inside("aws_instance", "root_block|")).accept("root_block_device"),
    ).toContain("root_block_device {\n  \n}");
  });

  it("offers the blocks of the language outside them", () => {
    expect(at("res|").accept()).toBe('resource "" "nombre" {\n  \n}');
    expect(at("|").labels).toEqual([]);
    expect(at("|", [], true).labels).toContain("variable");
  });
});

describe("silence", () => {
  it("says nothing where nothing can be completed", () => {
    for (const source of [
      "# res|",
      "/* res|",
      `a = <<EOT\nres|\nEOT\n`,
      inside("aws_vpc", 'tags = { Name = "ma|" }'),
      inside("aws_vpc", "tags = { Na|"),
      inside("aws_instance", "count = 1|"),
      'resource "aws_vpc" "ma|',
      inside("unknown_type", 'instance_type = "t3.|"'),
    ])
      expect(at(source).labels, source).toEqual([]);
  });

  it("is not confused by what comes before", () => {
    for (const before of [
      '# { " [\n',
      "/* { */\n",
      'locals {\n  a = "}{ \\" ${upper("x")} $${no}"\n}\n',
      'locals {\n  a = <<-EOT\n  { "\n  EOT\n}\n',
      'locals {\n  a = "left open\n}\n',
    ])
      expect(
        at(before + inside("aws_instance", 'instance_type = "t3.n|"')).labels,
        before,
      ).toEqual(["t3.nano"]);
  });
});

describe("the rest of the file", () => {
  it("offers a new block after a comment, an argument or another block", () => {
    for (const before of ["", "# note\n", "\n\n", 'module "a" {\n}\n\n'])
      expect(at(`${before}reso|`).labels, before).toEqual(["resource"]);
  });

  it("does not offer again what the block says above or below", () => {
    const block = (line: string) =>
      at(
        `resource "aws_subnet" "a" {\n  vpc_id = 1\n  ${line}\n  cidr_block = 2\n}\n`,
      ).labels;
    expect(block("vpc|")).toEqual([]);
    expect(block("cidr_b|")).not.toContain("cidr_block");
    expect(block("map_public|")).toContain("map_public_ip_on_launch");
  });
});

describe("the rest of a suggestion", () => {
  const first = (source: string) => {
    const typed = /[\w.-]*(?=\|)/.exec(source)![0];
    return rest(at(source).items[0], typed);
  };

  it("continues what is written, on its line", () => {
    expect(first("reso|")).toBe('urce "" "nombre" { … }');
    expect(first('resource "aws_vp|" "a" {\n}\n')).toBe("c");
    expect(first(inside("aws_vpc", "cidr_b|"))).toBe("lock = ");
  });

  it("is nothing when the word is in the middle", () => {
    const [item] = at('resource "subnet|" "a" {\n}\n').items;
    expect(item.label).not.toMatch(/^subnet/);
    expect(rest(item, "subnet")).toBe("");
  });
});

describe("the catalog", () => {
  const blocks: Record<string, string> = catalog.blocks;
  const names = (path: string) =>
    (blocks[path] ?? "").split(" ").map((name) => name.replace(/[!?~{]+$/, ""));

  // Every resource takes these: they are of Terraform, not of a provider.
  const META = ["count", "depends_on", "for_each", "lifecycle", "provider"];

  it("has every type and argument that TerraDock writes or explains", () => {
    for (const { type, attributes, blocks: nested = [] } of templates) {
      for (const { name } of attributes)
        expect(names(type), type).toContain(name);
      for (const block of nested)
        for (const { name } of block.attributes)
          expect(names(`${type}.${block.type}`), block.type).toContain(name);
    }
    for (const [type, { properties }] of Object.entries(resourceExplanations))
      for (const name of Object.keys(properties))
        expect([...META, ...names(type)], type).toContain(name);
  });

  it("has every argument with closed values, and every target", () => {
    for (const key of Object.keys(values).filter((k) => k.includes("."))) {
      const dot = key.lastIndexOf(".");
      expect(names(key.slice(0, dot)), key).toContain(key.slice(dot + 1));
    }
    for (const [type, output] of Object.values(targets).flat())
      expect(["id", ...names(type)], type).toContain(output.split("[")[0]);
  });
});

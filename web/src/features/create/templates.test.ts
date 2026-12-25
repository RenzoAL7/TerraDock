import { describe, expect, it } from "vitest";
import type { Resource } from "../../lib/types";
import {
  azureServerName,
  googleAccountId,
  googleName,
  bucketPrefix,
  buildResource,
  candidates,
  freeRange,
  nearest,
  providerOf,
  referencesOf,
  storageName,
  suggestName,
  templates,
  validFileName,
  validName,
} from "./templates";

const resource = (
  id: string,
  block: Resource["block"] = "resource",
): Resource => {
  const [type, name] =
    block === "variable" ? ["variable", id.slice(4)] : id.split(".");
  return {
    id,
    block,
    type,
    name,
    file: "main.tf",
    line: 1,
    category: "other",
    label: name,
    properties: [],
    dependsOn: [],
  };
};
const template = (type: string) => templates.find((t) => t.type === type)!;

describe("resource templates", () => {
  it("cover the common AWS types with unique, valid defaults", () => {
    const types = templates.map((t) => t.type);
    expect(new Set(types).size).toBe(types.length);
    for (const type of [
      "aws_vpc",
      "aws_subnet",
      "aws_security_group",
      "aws_instance",
      "aws_s3_bucket",
      "aws_iam_role",
      "aws_lambda_function",
      "aws_db_instance",
    ])
      expect(types).toContain(type);
    for (const t of templates) {
      expect(validName(t.defaultName)).toBe(true);
      const names = t.attributes.map((a) => a.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it("builds literals, names and chosen references, leaving out unassigned ones", () => {
    expect(
      buildResource(template("aws_subnet"), "app", {
        vpc_id: "aws_vpc.main.id",
      }),
    ).toEqual({
      type: "aws_subnet",
      name: "app",
      attributes: [
        { name: "vpc_id", expression: "aws_vpc.main.id" },
        { name: "cidr_block", value: "10.0.1.0/24" },
      ],
    });
    expect(buildResource(template("aws_subnet"), "app", {}).attributes).toEqual(
      [{ name: "cidr_block", value: "10.0.1.0/24" }],
    );
    expect(
      buildResource(template("aws_s3_bucket"), "Static_Assets", {}).attributes,
    ).toEqual([{ name: "bucket_prefix", value: "static-assets-" }]);
  });

  it("takes the region of an Azure resource from the group that is picked", () => {
    const network = template("azurerm_virtual_network");
    const group = { resource_group_name: "azurerm_resource_group.main.name" };
    expect(buildResource(network, "my_net", group).attributes).toEqual([
      { name: "name", value: "my-net" },
      {
        name: "resource_group_name",
        expression: "azurerm_resource_group.main.name",
      },
      { name: "location", expression: "azurerm_resource_group.main.location" },
      { name: "address_space", expression: '["10.0.0.0/16"]' },
    ]);
    // Nothing picked: neither of the two, instead of half a reference.
    expect(
      buildResource(network, "net", {}).attributes.map((a) => a.name),
    ).toEqual(["name", "address_space"]);
    expect(
      buildResource(template("azurerm_subnet"), "app", {
        virtual_network_name: "azurerm_virtual_network.main.name",
      }).attributes,
    ).toContainEqual({
      name: "resource_group_name",
      expression: "azurerm_virtual_network.main.resource_group_name",
    });
  });

  it("derives names Azure accepts", () => {
    for (const name of ["files", "_", "Mis_Archivos-2", "x".repeat(64)]) {
      expect(storageName(name), name).toMatch(/^[a-z0-9]{3,24}$/);
      expect(azureServerName("kv", name, 24), name).toMatch(
        /^[a-z](?!.*--)[a-z0-9-]{0,22}[a-z0-9]$/,
      );
    }
    expect(storageName("Mis_Archivos-2")).toBe("stmisarchivos2");
    expect(azureServerName("psql", "db_main")).toBe("psql-db-main");
  });

  it("derives names Google Cloud accepts", () => {
    for (const name of ["web", "_", "9_Mis_Archivos", "a_".repeat(32)]) {
      expect(googleName(name), name).toMatch(
        /^[a-z]([a-z0-9-]{0,61}[a-z0-9])?$/,
      );
      expect(googleAccountId(name), name).toMatch(
        /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/,
      );
    }
    expect(googleName("9_Mis_Archivos")).toBe("mis-archivos");
    expect(googleAccountId("app")).toBe("cuenta-app");
  });

  it("writes blocks inside blocks, and finds the references in them", () => {
    const machine = template("google_compute_instance");
    expect(referencesOf(machine).map(({ key }) => key)).toEqual([
      "network_interface.subnetwork",
    ]);
    expect(
      buildResource(machine, "web", {
        "network_interface.subnetwork": "google_compute_subnetwork.app.id",
      }).blocks,
    ).toEqual([
      {
        type: "boot_disk",
        attributes: [],
        blocks: [
          {
            type: "initialize_params",
            attributes: [{ name: "image", value: "debian-cloud/debian-13" }],
          },
        ],
      },
      {
        type: "network_interface",
        attributes: [
          {
            name: "subnetwork",
            expression: "google_compute_subnetwork.app.id",
          },
        ],
      },
    ]);
  });

  it("writes a subnet private unless it is said to be public", () => {
    const written = (type: string, access?: "private" | "public") =>
      buildResource(template(type), "app", {}, { access }).attributes.slice(-1);
    expect(written("aws_subnet")).toEqual([
      { name: "cidr_block", value: "10.0.1.0/24" },
    ]);
    expect(written("aws_subnet", "public")).toEqual([
      { name: "map_public_ip_on_launch", value: true },
    ]);
    for (const [access, value] of [
      ["private", true],
      ["public", false],
    ] as const)
      expect(written("oci_core_subnet", access)).toEqual([
        { name: "prohibit_public_ip_on_vnic", value },
      ]);
  });

  it("gives a new subnet a range that its network has free", () => {
    const network = (id: string, name: string, expression: string) => ({
      ...resource(id),
      category: "network" as const,
      properties: [
        {
          name,
          expression,
          kind: "literal" as const,
          editable: true,
          line: 2,
        },
      ],
    });
    const subnet = (id: string, parentId: string, range: string) => ({
      ...network(id, "cidr_block", `"${range}"`),
      parentId,
    });
    const all = [
      network("aws_vpc.main", "cidr_block", '"10.0.0.0/16"'),
      network("aws_vpc.main_2", "cidr_block", '"10.1.0.0/16"'),
      subnet("aws_subnet.a", "aws_vpc.main", "10.0.1.0/24"),
      subnet("aws_subnet.b", "aws_vpc.main", "10.0.2.0/23"),
      network(
        "azurerm_virtual_network.main",
        "address_space",
        '["10.9.0.0/16"]',
      ),
    ];
    const free = (type: string, references: Record<string, string>) =>
      freeRange(template(type), all, references);
    expect(free("aws_subnet", { vpc_id: "aws_vpc.main.id" })).toBe(
      "10.0.4.0/24",
    );
    expect(free("aws_subnet", { vpc_id: "aws_vpc.main_2.id" })).toBe(
      "10.1.1.0/24",
    );
    expect(free("aws_subnet", {})).toBe("10.0.1.0/24");
    const azure = {
      virtual_network_name: "azurerm_virtual_network.main.name",
    };
    expect(free("azurerm_subnet", azure)).toBe("10.9.1.0/24");
    expect(
      buildResource(template("azurerm_subnet"), "app", azure, {
        range: "10.9.1.0/24",
      }).attributes,
    ).toContainEqual({
      name: "address_prefixes",
      expression: '["10.9.1.0/24"]',
    });
  });

  it("connects to what is selected, or to what contains it", () => {
    const all = [
      resource("aws_vpc.one"),
      resource("aws_vpc.two"),
      { ...resource("aws_subnet.app"), parentId: "aws_vpc.two" },
      { ...resource("aws_instance.web"), parentId: "aws_subnet.app" },
      resource("aws_s3_bucket.files"),
    ];
    const vpc = (selected: string) =>
      nearest(candidates(all, "aws_vpc"), all, selected)?.id;
    expect(vpc("aws_vpc.two")).toBe("aws_vpc.two");
    expect(vpc("aws_subnet.app")).toBe("aws_vpc.two");
    expect(vpc("aws_instance.web")).toBe("aws_vpc.two");
    expect(vpc("aws_s3_bucket.files")).toBeUndefined();
    expect(vpc("")).toBeUndefined();
  });

  it("starts with the cloud the project uses", () => {
    expect(providerOf([])).toBe("AWS");
    expect(providerOf([resource("azurerm_subnet.app")])).toBe("Azure");
    expect(providerOf([resource("google_compute_network.main")])).toBe(
      "Google Cloud",
    );
    expect(providerOf([resource("oci_core_vcn.main")])).toBe("OCI");
    expect(
      providerOf([resource("azurerm_subnet.app"), resource("aws_vpc.main")]),
    ).toBe("AWS");
    // What is selected says it better, if it is of a cloud.
    const both = [
      resource("oci_core_vcn.red"),
      resource("aws_vpc.main"),
      resource("var.region", "variable"),
    ];
    expect(providerOf(both, "oci_core_vcn.red")).toBe("OCI");
    expect(providerOf(both, "var.region")).toBe("AWS");
  });

  it("derives a valid bucket_prefix from long names and names starting with _", () => {
    const valid = /^[a-z0-9][a-z0-9-]{0,35}-$/;
    for (const name of [
      "_logs",
      "__",
      "-",
      "A".repeat(64),
      "_".repeat(10) + "x",
    ])
      expect(bucketPrefix(name)).toMatch(valid);
    expect(bucketPrefix("_logs")).toBe("logs-");
    expect(bucketPrefix("__")).toBe("bucket-");
    expect(bucketPrefix("a".repeat(64))).toHaveLength(37);
    // Cut at a "-" without doubling it.
    expect(bucketPrefix("a".repeat(35) + "_b")).toBe("a".repeat(35) + "-");
    const s3 = template("aws_s3_bucket").attributes[0];
    expect("notice" in s3 && s3.notice!("a".repeat(40))).toContain("37");
    expect("notice" in s3 && s3.notice!("logs")).toBe("");
  });

  it("keeps the RDS template destroyable and says what to change for real AWS", () => {
    const rds = template("aws_db_instance");
    const attrs = buildResource(rds, "db", {}).attributes;
    expect(attrs).toContainEqual({ name: "storage_encrypted", value: true });
    expect(attrs).toContainEqual({ name: "deletion_protection", value: false });
    expect(attrs).toContainEqual({ name: "skip_final_snapshot", value: true });
    expect(rds.notice).toContain("deletion_protection");
    expect(rds.notice).toContain("skip_final_snapshot");
  });

  it("never derives a bucket_prefix S3 reserves", () => {
    expect(bucketPrefix("xn__logs")).toBe("bucket-xn--logs-");
    expect(bucketPrefix("sthree")).toBe("bucket-sthree-");
    expect(bucketPrefix("sthree_configurator")).toBe(
      "bucket-sthree-configurator-",
    );
    expect(bucketPrefix("amzn_s3_demo")).toBe("bucket-amzn-s3-demo-");
    expect(bucketPrefix("amzn_s3_demo_" + "x".repeat(40))).toHaveLength(37);
    // Close but not reserved: kept as is.
    expect(bucketPrefix("xn_logs")).toBe("xn-logs-");
    expect(bucketPrefix("amzn_s3")).toBe("amzn-s3-");
    const s3 = template("aws_s3_bucket").attributes[0];
    const notice = "notice" in s3 ? s3.notice! : () => "";
    expect(notice("sthree")).toContain("S3 reserva");
    expect(notice("sthree")).not.toContain("37");
    expect(notice("amzn_s3_demo_" + "x".repeat(40))).toContain("37");
  });

  it("offers only declarations of the referenced kind", () => {
    const all = [
      resource("aws_vpc.main"),
      resource("data.aws_vpc.shared", "data"),
      resource("var.ami_id", "variable"),
    ];
    expect(candidates(all, "aws_vpc").map((r) => r.id)).toEqual([
      "aws_vpc.main",
    ]);
    expect(candidates(all, "variable").map((r) => r.id)).toEqual([
      "var.ami_id",
    ]);
  });

  it("numbers the suggested name when it is taken", () => {
    const vpc = template("aws_vpc");
    expect(suggestName(vpc, [])).toBe("main");
    expect(
      suggestName(vpc, [resource("aws_vpc.main"), resource("aws_vpc.main_2")]),
    ).toBe("main_3");
    // Another type with the same name does not count.
    expect(suggestName(vpc, [resource("aws_subnet.main")])).toBe("main");
  });

  it("validates names and new file names like the server", () => {
    for (const name of ["a", "_x", "web-1", "Web_2"])
      expect(validName(name)).toBe(true);
    for (const name of ["", "1a", "a.b", "a b", "ñ", "x".repeat(65)])
      expect(validName(name)).toBe(false);
    for (const name of [
      "main.tf",
      "a.tf",
      "net-work_2.tf",
      "console.tf",
      "com10.tf",
    ])
      expect(validFileName(name)).toBe(true);
    for (const name of [
      ".tf",
      ".hidden.tf",
      "-x.tf",
      "../x.tf",
      "dir/x.tf",
      "x.tf.json",
      "a b.tf",
      "nul.tf",
      "NUL.tf",
      "con.backup.tf",
      "com1.tf",
      "Lpt9.tf",
    ])
      expect(validFileName(name)).toBe(false);
  });
});

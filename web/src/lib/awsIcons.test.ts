import { describe, expect, it } from "vitest";
import { awsIconName, awsIconNames } from "./awsIcons";
import { templatesOf } from "../features/create/templates";

const files = Object.keys(import.meta.glob("../assets/aws/*.svg")).map((path) =>
  path.replace(/^.*\/|\.svg$/g, ""),
);

describe("official AWS icons", () => {
  it("has a file for every icon of the map, and no unused file", () => {
    expect(files.sort()).toEqual(awsIconNames);
  });

  it("gives each type the tile of its service, or its own outline", () => {
    const icon = (type: string) => awsIconName({ type });
    expect(icon("aws_instance")).toBe("Arch_Amazon-EC2_64");
    expect(icon("aws_s3_bucket")).toBe("Arch_Amazon-Simple-Storage-Service_64");
    expect(icon("aws_lb_target_group")).toBe("Arch_Elastic-Load-Balancing_64");
    expect(icon("aws_db_subnet_group")).toBe("Arch_Amazon-RDS_64");
    expect(icon("aws_iam_role_policy")).toBe(icon("aws_iam_role"));
    expect(icon("aws_route53_record")).toBe("Arch_Amazon-Route-53_64");
    expect(icon("aws_route_table_association")).toBe(
      "Res_Amazon-Route-53_Route-Table_48",
    );
  });

  it("tells a public subnet from a private one", () => {
    const type = "aws_subnet";
    const publicIp = (value: boolean) => ({
      name: "map_public_ip_on_launch",
      expression: String(value),
      value,
      kind: "literal" as const,
      editable: true,
      line: 1,
    });
    for (const subnet of [
      { type, name: "app", properties: [publicIp(true)] },
      { type, name: "public_a" },
      { type, name: "a", label: "red-pública-a" },
    ])
      expect(awsIconName(subnet)).toBe("Public-subnet_32");
    for (const subnet of [
      { type },
      { type, name: "private_a" },
      { type, name: "app", properties: [publicIp(false)] },
    ])
      expect(awsIconName(subnet)).toBe("Private-subnet_32");
  });

  it("does not guess: no icon where AWS has none for the type", () => {
    for (const type of [
      "aws_security_group",
      "variable",
      "constructor",
      "google_compute_instance",
    ])
      expect(awsIconName({ type }), type).toBeUndefined();
  });

  it("covers what can be created from the diagram", () => {
    const without = templatesOf.AWS.filter(
      (template) => !awsIconName(template),
    );
    expect(without.map((t) => t.type)).toEqual(["aws_security_group"]);
  });
});

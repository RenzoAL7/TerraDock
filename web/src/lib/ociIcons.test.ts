import { describe, expect, it } from "vitest";
import { templatesOf } from "../features/create/templates";
import catalog from "../features/editor/catalog.json";
import { ociIconName, ociIconNames } from "./ociIcons";

const files = Object.keys(import.meta.glob("../assets/oci/*.svg")).map((path) =>
  path.replace(/^.*\/|\.svg$/g, ""),
);

describe("official OCI icons", () => {
  it("has a file for every icon of the map, and no unused file", () => {
    expect(files.sort()).toEqual([...ociIconNames].sort());
  });

  it("covers what can be created and what the editor suggests", () => {
    const suggested = Object.keys(catalog.blocks).filter((path) =>
      /^oci_\w+$/.test(path),
    );
    const types = [...templatesOf.OCI.map(({ type }) => type), ...suggested];
    // Oracle's deck has nothing for an address.
    expect(types.filter((type) => !ociIconName(type))).toEqual([
      "oci_core_public_ip",
    ]);
  });

  it("gives each type the icon of its service, or its own", () => {
    expect(ociIconName("oci_core_vcn")).toBe("OCI_VCN");
    expect(ociIconName("oci_core_instance")).toBe("OCI_Virtual-Machine");
    expect(ociIconName("oci_core_volume_attachment")).toBe("OCI_Block-Storage");
    expect(ociIconName("oci_objectstorage_object")).toBe("OCI_Object-Storage");
  });

  it("does not guess: no icon for other clouds or unknown types", () => {
    for (const type of ["aws_vpc", "oci_unknown_thing", "variable", ""])
      expect(ociIconName(type), type).toBeUndefined();
  });
});

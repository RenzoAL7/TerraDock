import { describe, expect, it } from "vitest";
import { templatesOf } from "../features/create/templates";
import catalog from "../features/editor/catalog.json";
import { googleIconName, googleIconNames } from "./googleIcons";

const files = Object.keys(import.meta.glob("../assets/google/*.svg")).map(
  (path) => path.replace(/^.*\/|\.svg$/g, ""),
);

describe("official Google Cloud icons", () => {
  it("has a file for every icon of the map, and no unused file", () => {
    expect(files.sort()).toEqual([...googleIconNames].sort());
  });

  it("covers what can be created and what the editor suggests", () => {
    const suggested = Object.keys(catalog.blocks).filter((path) =>
      /^google_\w+$/.test(path),
    );
    expect(suggested.length).toBeGreaterThan(70);
    const types = [
      ...templatesOf["Google Cloud"].map(({ type }) => type),
      ...suggested,
    ];
    expect(types.filter((type) => !googleIconName(type))).toEqual([]);
  });

  it("gives each type the icon of its service, or its own", () => {
    for (const [type, icon] of [
      ["google_compute_network", "virtual_private_cloud"],
      ["google_compute_network_endpoint_group", "cloud_load_balancing"],
      ["google_compute_subnetwork", "cloud_network"],
      ["google_compute_instance_template", "ComputeEngine-512-color-rgb"],
      ["google_compute_region_backend_service", "cloud_load_balancing"],
      ["google_compute_router_nat", "cloud_nat"],
      ["google_compute_router_peer", "cloud_router"],
      ["google_compute_route", "cloud_routes"],
      ["google_project_iam_member", "identity_and_access_management"],
      ["google_project_service", "api"],
      ["google_storage_bucket_object", "Cloud_Storage-512-color"],
    ])
      expect(googleIconName(type), type).toBe(icon);
  });

  it("does not guess: no icon for other clouds or unknown types", () => {
    for (const type of ["aws_vpc", "google_unknown", "googleworkspace_user"])
      expect(googleIconName(type), type).toBeUndefined();
  });
});

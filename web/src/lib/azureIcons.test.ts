import { describe, expect, it } from "vitest";
import { templatesOf } from "../features/create/templates";
import catalog from "../features/editor/catalog.json";
import { azureIconName, azureIconNames } from "./azureIcons";

const files = Object.keys(import.meta.glob("../assets/azure/*.svg")).map(
  (path) => path.replace(/^.*\/|\.svg$/g, ""),
);

describe("official Azure icons", () => {
  it("has a file for every icon of the map, and no unused file", () => {
    expect(files.sort()).toEqual([...azureIconNames].sort());
  });

  it("covers what can be created and what the editor suggests", () => {
    const suggested = Object.keys(catalog.blocks).filter((path) =>
      /^azurerm_\w+$/.test(path),
    );
    expect(suggested.length).toBeGreaterThan(70);
    const types = [...templatesOf.Azure.map(({ type }) => type), ...suggested];
    expect(types.filter((type) => !azureIconName(type))).toEqual([]);
  });

  it("gives each type the icon of its service, or its own", () => {
    for (const [type, icon] of [
      ["azurerm_virtual_network", "Virtual-Networks"],
      ["azurerm_virtual_network_gateway", "Virtual-Network-Gateways"],
      ["azurerm_subnet", "Subnet"],
      [
        "azurerm_subnet_network_security_group_association",
        "Network-Security-Groups",
      ],
      ["azurerm_windows_virtual_machine", "Virtual-Machine"],
      ["azurerm_virtual_machine_scale_set", "VM-Scale-Sets"],
      ["azurerm_mssql_database", "SQL-Database"],
      ["azurerm_mssql_firewall_rule", "SQL-Server"],
    ])
      expect(azureIconName(type), type).toMatch(
        new RegExp(`-icon-service-${icon}$`),
      );
  });

  it("does not guess: no icon for other clouds or unknown types", () => {
    for (const type of ["aws_vpc", "azurerm_unknown", "azuread_user", ""])
      expect(azureIconName(type), type).toBeUndefined();
  });
});

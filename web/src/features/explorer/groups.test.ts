import { describe, expect, it } from "vitest";
import type { Resource } from "../../lib/types";
import { groupResources } from "./groups";

const resource = (name: string, category: string) =>
  ({ id: name, name, category }) as Resource;

describe("groupResources", () => {
  it("agrupa por sección, conserva el orden y omite las vacías", () => {
    const groups = groupResources([
      resource("db", "database"),
      resource("vpc", "network"),
      resource("bucket", "storage"),
      resource("lb", "loadbalancer"),
    ]);
    expect(groups.map((g) => [g.name, g.resources.map((r) => r.id)])).toEqual([
      ["Red", ["vpc", "lb"]],
      ["Datos", ["db", "bucket"]],
    ]);
  });

  it("no pierde un recurso de una categoría desconocida", () => {
    const groups = groupResources([resource("x", "quantum")]);
    expect(groups).toEqual([
      { name: "Otros recursos", resources: [resource("x", "quantum")] },
    ]);
  });
});

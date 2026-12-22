import type { Category, Resource } from "../../lib/types";

/** Explorer sections, in the order people read an architecture. */
const sections: { name: string; categories: Category[] }[] = [
  { name: "Red", categories: ["network", "loadbalancer"] },
  { name: "Cómputo", categories: ["compute"] },
  { name: "Datos", categories: ["database", "storage"] },
  { name: "Seguridad", categories: ["security"] },
  { name: "Otros recursos", categories: ["other"] },
  { name: "Variables y locales", categories: ["variable", "local"] },
  { name: "Salidas", categories: ["output"] },
  { name: "Proveedores", categories: ["provider"] },
];

/** Resources by section, keeping their order; empty sections are left out. */
export function groupResources(resources: readonly Resource[]) {
  const known = new Set(sections.flatMap((s) => s.categories));
  return sections
    .map(({ name, categories }) => ({
      name,
      resources: resources.filter((r) =>
        categories.includes(known.has(r.category) ? r.category : "other"),
      ),
    }))
    .filter((group) => group.resources.length > 0);
}

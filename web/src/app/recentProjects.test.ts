import { describe, expect, it } from "vitest";
import { insideRoot, withRecent } from "./recentProjects";

const project = (path: string) => ({ name: path.split("/").pop()!, path });

describe("proyectos recientes", () => {
  it("pone primero el último abierto, sin repetirlo", () => {
    const list = withRecent(
      [project("/w/a"), project("/w/b")],
      project("/w/b"),
    );
    expect(list.map((r) => r.path)).toEqual(["/w/b", "/w/a"]);
  });

  it("conserva como máximo seis", () => {
    let list = [project("/w/0")];
    for (let i = 1; i < 10; i++) list = withRecent(list, project(`/w/${i}`));
    expect(list).toHaveLength(6);
    expect(list[0].path).toBe("/w/9");
  });

  it("solo ofrece carpetas dentro de la raíz permitida", () => {
    expect(insideRoot("/w", "/w")).toBe(true);
    expect(insideRoot("/w/a", "/w")).toBe(true);
    expect(insideRoot("/work/a", "/w")).toBe(false);
    expect(insideRoot("/w/a", "/")).toBe(true);
    expect(insideRoot("C:\\infra\\a", "C:\\infra")).toBe(true);
    expect(insideRoot("C:\\infra2", "C:\\infra")).toBe(false);
  });
});

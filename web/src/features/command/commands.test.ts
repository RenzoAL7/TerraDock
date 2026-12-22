import { describe, expect, it } from "vitest";
import { searchCommands, type Command } from "./commands";

const command = (label: string, detail = "", keywords = ""): Command => ({
  id: label,
  group: "Recursos",
  label,
  detail,
  keywords,
  icon: null,
  run: () => {},
});
const labels = (list: Command[]) => list.map((c) => c.label);

describe("searchCommands", () => {
  const list = [
    command("Ir a Código"),
    command("app-server", "aws_instance.app"),
    command("server"),
    command("Crear recurso", "", "nuevo añadir"),
  ];

  it("sin texto devuelve todo en su orden", () => {
    expect(labels(searchCommands(list, "  "))).toEqual(labels(list));
  });

  it("ignora mayúsculas y acentos", () => {
    expect(labels(searchCommands(list, "CODIGO"))).toEqual(["Ir a Código"]);
  });

  it("pone delante lo que empieza por el texto", () => {
    expect(labels(searchCommands(list, "server"))).toEqual([
      "server",
      "app-server",
    ]);
  });

  it("busca en la dirección y en las palabras clave, con todos los términos", () => {
    expect(labels(searchCommands(list, "aws app"))).toEqual(["app-server"]);
    expect(labels(searchCommands(list, "nuevo"))).toEqual(["Crear recurso"]);
    expect(searchCommands(list, "server inexistente")).toEqual([]);
  });

  it("limita los resultados", () => {
    const many = Array.from({ length: 300 }, (_, i) => command(`r${i}`));
    expect(searchCommands(many, "r")).toHaveLength(40);
  });
});

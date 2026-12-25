import { describe, expect, it } from "vitest";
import type { Resource } from "../../lib/types";
import { LESSON, review } from "./firstNetwork";

/**
 * What the analyzer says of code as tidy as the lesson's: one argument a
 * line, and nested blocks as an expression.
 */
function read(code: string): Resource[] {
  const lines = code.split("\n");
  return lines.flatMap((line, i): Resource[] => {
    const [, type, name] = /^resource "(\w+)" "(\w+)" \{/.exec(line) ?? [];
    if (!type) return [];
    const end = lines.indexOf("}", i);
    return [
      {
        id: `${type}.${name}`,
        block: "resource",
        type,
        name,
        file: "main.tf",
        line: i + 1,
        endLine: end + 1,
        category: "network",
        label: name,
        dependsOn: [],
        properties: lines.slice(i + 1, end).flatMap((text, at) => {
          const [, key, expression] = /^ {2}(\w+)\s*= (.*)$/.exec(text) ?? [];
          if (!key) return [];
          const literal = /^("[^$]*"|true|false)$/.test(expression);
          return [
            {
              name: key,
              expression,
              value: literal ? JSON.parse(expression) : undefined,
              kind: literal ? ("literal" as const) : ("expression" as const),
              editable: literal,
              line: i + 2 + at,
            },
          ];
        }),
      },
    ];
  });
}
const check = (code: string) => review(read(code), code);
/** The code after following the first steps of the lesson. */
const after = (steps: number, start = LESSON.content) => {
  let code = start;
  for (let i = 0; i < steps; i++) code += `\n${check(code)[i].missing}`;
  return code;
};
const hint = (code: string, step: number) =>
  check(code)[step - 1].checks.find((c) => !c.ok)?.hint;

describe("the lesson", () => {
  it("is five steps, and the solution of each one is right", () => {
    expect(check(LESSON.content).map((s) => s.ok)).toEqual(
      Array(5).fill(false),
    );
    for (let done = 1; done <= 5; done++) {
      const steps = check(after(done));
      expect(steps.map((s) => s.ok)).toEqual(steps.map((_, i) => i < done));
      expect(steps[done - 1].missing).toBe("");
    }
  });

  it("follows the names and the range the person chose", () => {
    const code = after(
      5,
      'resource "aws_vpc" "mi_red" {\n  cidr_block = "192.168.0.0/20"\n}\n',
    );
    expect(code.match(/resource "aws_vpc"/g)).toHaveLength(1);
    expect(code).not.toContain("aws_vpc.main");
    expect(code).toContain('"192.168.1.0/24"');
    expect(check(code).every((s) => s.ok)).toBe(true);
  });

  it("says what to change in a block that is not right yet", () => {
    const vpc = (range: string) =>
      `resource "aws_vpc" "main" {\n  cidr_block = ${range}\n}\n`;
    expect(hint(LESSON.content, 1)).toBe("");
    expect(hint(vpc('"10.0.0.0"'), 1)).toContain("cuatro números");
    expect(hint(vpc('"10.0.0.0/33"'), 1)).toContain("de `/16` a `/28`");

    const two = after(2);
    expect(hint(two.replace("aws_vpc.main.id", '"aws_vpc.main.id"'), 2)).toBe(
      "Escribe `vpc_id = aws_vpc.main.id`, sin comillas.",
    );
    expect(hint(two.replace("10.0.1.0/24", "10.1.0.0/24"), 2)).toContain(
      "una parte del rango de la red",
    );
    expect(hint(two.replace("= true", "= false"), 2)).toContain(
      "map_public_ip_on_launch",
    );

    const four = after(4);
    expect(hint(four.replace('"0.0.0.0/0"', '"10.0.0.0/8"'), 4)).toContain(
      "abre un bloque `route`",
    );
    expect(
      hint(four.replace("    gateway_id", "    # gateway_id"), 4),
    ).toContain("abre un bloque `route`");
    expect(
      hint(four.slice(0, four.indexOf('resource "aws_route_table_as')), 4),
    ).toContain("Falta el `aws_route_table_association`");
    expect(
      hint(
        four.replace(
          "subnet_id      = aws_subnet.public.id",
          'subnet_id      = "x"',
        ),
        4,
      ),
    ).toContain("En la unión escribe");

    const five = after(5);
    expect(hint(five.replace(/ {2}ami .*\n/, ""), 5)).toContain("una imagen");
    expect(hint(five.replace('"t3.micro"', '""'), 5)).toContain("un tamaño");
  });

  it("takes other ways of writing the same", () => {
    const old = after(2).replace("aws_vpc.main.id", '"${aws_vpc.main.id}"');
    expect(check(old)[1].ok).toBe(true);
    const apart = after(4).replace(/\n {2}route \{[^}]*\}\n/, "");
    expect(check(apart)[3].ok).toBe(false);
    expect(
      check(
        `${apart}
resource "aws_route" "internet" {
  route_table_id         = aws_route_table.public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.main.id
}
`,
      )[3].ok,
    ).toBe(true);
  });

  it("does not undo what is right when another block is half written", () => {
    const more = `resource "aws_vpc" "other" {\n}\n${after(5)}`;
    expect(check(more).every((s) => s.ok)).toBe(true);
  });
});

import type { NewAttribute, NewBlock, NewResource } from "../../lib/types";

const valueOf = (attribute: NewAttribute) =>
  "expression" in attribute
    ? attribute.expression
    : typeof attribute.value === "string"
      ? JSON.stringify(attribute.value)
      : String(attribute.value);

/** As `terraform fmt` does: the `=` of the arguments in a row, in a column. */
function lines(attributes: NewAttribute[], indent: string) {
  const values = attributes.map(valueOf);
  const alone = (index: number) => values[index].includes("\n");
  const width = (index: number) => {
    if (alone(index)) return 0;
    let from = index;
    let to = index;
    while (from > 0 && !alone(from - 1)) from--;
    while (to < values.length - 1 && !alone(to + 1)) to++;
    return Math.max(
      ...attributes.slice(from, to + 1).map(({ name }) => name.length),
    );
  };
  return attributes
    .map(
      ({ name }, index) =>
        `${indent}${name.padEnd(width(index))} = ${values[index].replaceAll("\n", `\n${indent}`)}\n`,
    )
    .join("");
}

function inside({ attributes, blocks = [] }: NewBlock, indent: string): string {
  const own = lines(attributes, indent);
  const nested = blocks.map(
    (block) =>
      `${indent}${block.type} {\n${inside(block, `${indent}  `)}${indent}}\n`,
  );
  return [own, ...nested].filter(Boolean).join("\n");
}

/** The block as the server will write it. */
export function preview(resource: NewResource) {
  return `resource "${resource.type}" "${resource.name}" {\n${inside(resource, "  ")}}`;
}

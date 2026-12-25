/** Ranges of IPv4 addresses, as `10.0.0.0/16`. */
export interface Range {
  start: number;
  bits: number;
}
const size = (bits: number) => 2 ** (32 - bits);
const write = ({ start, bits }: Range) =>
  `${[24, 16, 8, 0].map((by) => Math.floor(start / 2 ** by) % 256).join(".")}/${bits}`;

export function rangeOf(text: string | undefined): Range | undefined {
  const parts = text?.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/);
  if (!parts) return;
  const [a, b, c, d, bits] = parts.slice(1).map(Number);
  if (Math.max(a, b, c, d) > 255) return;
  return { start: ((a * 256 + b) * 256 + c) * 256 + d, bits };
}

/** Why AWS would not take a range for a network, or "" if it would. */
export function rangeProblem(text: string | undefined, like = "10.0.0.0/16") {
  if (text === undefined) return `Escribe \`cidr_block = "${like}"\`.`;
  const range = rangeOf(text);
  if (!range)
    return `Un rango son cuatro números de 0 a 255 y una barra, como \`${like}\`.`;
  if (range.bits < 16 || range.bits > 28)
    return "AWS acepta rangos de `/16` a `/28`.";
  const start = range.start - (range.start % size(range.bits));
  return start === range.start
    ? ""
    : `Con \`/${range.bits}\` este rango empieza en \`${write({ ...range, start })}\`.`;
}

export const fits = (part: Range | undefined, whole: Range | undefined) =>
  Boolean(part && whole) &&
  part!.start >= whole!.start &&
  part!.start + size(part!.bits) <= whole!.start + size(whole!.bits);

const overlap = (one: Range, other: Range) =>
  one.start < other.start + size(other.bits) &&
  other.start < one.start + size(one.bits);

/**
 * A part of a network for its next subnet: the first free /24 after the first
 * one, which is only used when no other is left. The second /24 (or all of a
 * small network) if everything is taken.
 */
export function subrange(
  whole: Range = { start: 10 * 2 ** 24, bits: 16 },
  used: Range[] = [],
) {
  const bits = Math.max(24, whole.bits);
  const parts = 2 ** (bits - whole.bits);
  const part = (at: number): Range => ({
    start: whole.start + (at % parts) * size(bits),
    bits,
  });
  for (let at = 1; at <= parts; at++)
    if (!used.some((one) => overlap(one, part(at)))) return write(part(at));
  return write(part(1));
}

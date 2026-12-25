import { describe, expect, it } from "vitest";
import { fits, rangeOf, rangeProblem, subrange } from "./ranges";

describe("ranges", () => {
  it("knows what AWS takes", () => {
    for (const range of ["10.0.0.0/16", "172.31.16.0/20", "192.168.1.240/28"])
      expect(rangeProblem(range), range).toBe("");
    expect(rangeProblem("10.0.0.0/8")).toContain("de `/16` a `/28`");
    expect(rangeProblem("10.0.300.0/24")).toContain("0 a 255");
    expect(rangeProblem("10.0.1.0/16")).toContain("`10.0.0.0/16`");
    expect(rangeProblem(undefined)).toContain("cidr_block");
  });

  it("finds a part of any network", () => {
    for (const range of [
      "10.0.0.0/16",
      "10.0.0.0/23",
      "10.0.0.0/24",
      "10.0.0.16/28",
    ]) {
      const part = subrange(rangeOf(range));
      expect(rangeProblem(part), range).toBe("");
      expect(fits(rangeOf(part), rangeOf(range)), range).toBe(true);
    }
    expect(fits(rangeOf("10.0.0.0/16"), rangeOf("10.0.1.0/24"))).toBe(false);
  });

  it("leaves out the parts that others have", () => {
    const network = rangeOf("10.0.0.0/22");
    const free = (...used: string[]) =>
      subrange(
        network,
        used.flatMap((text) => rangeOf(text) ?? []),
      );
    expect(free()).toBe("10.0.1.0/24");
    expect(free("10.0.1.0/24")).toBe("10.0.2.0/24");
    expect(free("10.0.1.128/28", "10.0.2.0/23")).toBe("10.0.0.0/24");
    expect(free("10.0.0.0/22")).toBe("10.0.1.0/24");
  });
});

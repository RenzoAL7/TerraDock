import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { groupPractices, practiceTexts } from "./practices";

const source = readFileSync("../internal/terraform/practices.go", "utf8");
const checks = source.slice(
  source.indexOf("func checkPractices"),
  source.indexOf("check.run("),
);
const ids = [...checks.matchAll(/\{"([a-z0-9-]+)", check\w+\}/g)].map(
  (match) => match[1],
);

test("every practice the server checks is explained, and no other", () => {
  expect(ids.length).toBeGreaterThan(5);
  expect(Object.keys(practiceTexts).sort()).toEqual([...ids].sort());
});

test("sources are official documentation", () => {
  for (const [id, text] of Object.entries(practiceTexts))
    expect(["docs.aws.amazon.com", "developer.hashicorp.com"], id).toContain(
      new URL(text.source.url).hostname,
    );
});

test("what could not be checked counts neither for nor against", () => {
  const group = groupPractices([
    { id: "tags", status: "ok", targets: [] },
    { id: "zones", status: "unknown", targets: [] },
    { id: "versions", status: "improve", targets: [] },
    { id: "from-a-newer-server", status: "improve", targets: [] },
  ]);
  expect(group.checked).toBe(2);
  expect(group.ok.map((p) => p.id)).toEqual(["tags"]);
  expect(group.improve.map((p) => p.id)).toEqual(["versions"]);
  expect(group.unknown.map((p) => p.id)).toEqual(["zones"]);
});

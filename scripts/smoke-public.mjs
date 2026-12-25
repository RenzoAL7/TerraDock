import assert from "node:assert/strict";

const base = new URL(process.env.PUBLIC_BASE_URL || "http://127.0.0.1:8088/");
const get = (path) =>
  fetch(new URL(path, base), {
    headers: { "Accept-Encoding": "br, gzip" },
    signal: AbortSignal.timeout(15_000),
  });
const assets = new Set();
for (const pathname of ["./", "en/", "demo/"]) {
  const pageURL = new URL(pathname, base);
  const page = await get(pageURL);
  assert.equal(page.status, 200, pathname);
  assert.match(
    page.headers.get("content-security-policy") || "",
    /connect-src https:\/\/terradock\.renzoaguilar\.dev\/cdn-cgi\/rum;/,
  );
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  const html = await page.text();
  assert.match(html, /TerraDock/);
  // The addresses of each language are pages of the site, not assets.
  const references = [
    ...html
      .replace(/<link\s[^>]*rel="(?:canonical|alternate)"[^>]*>/g, "")
      .matchAll(/(?:src|href)="([^"#]+)"/g),
  ];
  assert.ok(references.length >= 3, "compiled JS, CSS and favicon");
  for (const [, asset] of references) {
    const url = new URL(asset, pageURL);
    assert.equal(url.origin, base.origin, "local asset");
    const response = await get(url);
    assert.equal(response.status, 200, url.href);
    assert.match(response.headers.get("cache-control") || "", /immutable/);
    assets.add(url.href);
  }
}
// The parser of the demo is found as the browser does: page, worker, parser.
const follow = async (from, pattern) => {
  const found = (await (await get(from)).text()).match(pattern);
  assert.ok(found, `${pattern} in ${from}`);
  return new URL(`assets/${found[0]}`, base);
};
const script = [...assets].find((url) => /\/demo-[\w-]+\.js$/.test(url));
const worker = await follow(script, /demo-engine-[\w-]+\.js/);
const parser = await get(await follow(worker, /parser-[\w-]+\.bin/));
assert.equal(parser.status, 200, "parser");
assert.equal(parser.headers.get("content-type"), "application/wasm");
assert.match(parser.headers.get("cache-control") || "", /immutable/);
assert.equal(parser.headers.get("content-encoding"), "br");
assert.ok(WebAssembly.validate(await parser.arrayBuffer()), "parser");
// Without the final slash, to the same page: no internal port in the address.
for (const path of ["en", "demo"]) {
  const response = await fetch(new URL(path, base), {
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(response.status, 301, path);
  assert.equal(response.headers.get("location"), `/${path}/`);
}
for (const path of [
  "api",
  "api/session",
  "api/project",
  "src/main.tsx",
  ".git/config",
  "nonexistent-page",
  "demo/api/session",
]) {
  assert.equal((await get(path)).status, 404, path);
}
const release = await get("release.json");
assert.equal(release.status, 200);
const info = await release.json();
assert.equal(info.application, "terradock-public");
if (process.env.EXPECTED_REVISION)
  assert.equal(info.revision, process.env.EXPECTED_REVISION);
console.log(
  JSON.stringify({
    base: base.href,
    ...info,
    assets: assets.size,
    checks: "passed",
  }),
);

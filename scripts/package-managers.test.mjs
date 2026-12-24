import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  HOMEBREW_ARCHIVES,
  WINGET_ARCHIVES,
  generate,
  homebrewFormula,
  parseChecksums,
  parseVersion,
  wingetManifests,
} from "./package-managers.mjs";

// checksums.txt exactly as published in v0.3.0.
const checksums = `77f718029e86fc2a1a2c68948095b4462afc56260a950b983aefee85f4fca663  terradock_darwin_amd64.tar.gz
df8c89a7f74f7afbad14a349887c1b48de1509cd352cce2710eaeb46bda90d39  terradock_darwin_arm64.tar.gz
f3b6b7a73065e46e72d4733f5847b9233cb0bfee5ee2fac47e495b4cce1973b7  terradock_linux_amd64.tar.gz
4043b6170787e1e29127b7887490d7d14796ff74d347c4b1c0de10490871c97b  terradock_linux_arm64.tar.gz
b49c443be92fe116e094d3433d41cf06373c03aee519b7ae86002c16ec7d57c3  terradock_windows_amd64.zip
501dd74ee464dea2ad8ade469dec158558d48c4d3ffec58b01af757d83bd5d43  terradock_windows_arm64.zip
`;
const sums = parseChecksums(checksums);
const download =
  "https://github.com/RenzoAL7/TerraDock/releases/download/v0.3.0/";
const wingetDir = "manifests/r/RenzoAL7/TerraDock/0.3.0/";

test("acepta solo versiones estables", () => {
  assert.equal(parseVersion("v0.3.0"), "0.3.0");
  assert.equal(parseVersion("1.20.3"), "1.20.3");
  for (const bad of ["", "dev", "v1.2", "v1.2.3-rc.1", "01.2.3", "1.2.3\n"])
    assert.throws(() => parseVersion(bad), /Versión no válida/);
});

test("exige una suma válida por cada archivo publicado", () => {
  assert.equal(sums.size, 6);
  for (const name of [...HOMEBREW_ARCHIVES, ...WINGET_ARCHIVES]) {
    const without = checksums
      .split("\n")
      .filter((line) => !line.endsWith(name))
      .join("\n");
    assert.throws(() => parseChecksums(without), new RegExp(`Falta ${name}`));
  }
  assert.throws(() => parseChecksums(checksums + checksums), /repetido/);
  assert.throws(() => parseChecksums("<html>404</html>"), /Línea no válida/);
});

test("la fórmula une cada plataforma con su archivo y su suma", () => {
  const formula = homebrewFormula("0.3.0", sums);
  const found = [
    ...formula.matchAll(
      /on_(arm|intel) do\n\s+url "([^"]+)"\n\s+sha256 "([a-f0-9]{64})"/g,
    ),
  ].map(([, cpu, url, sha256]) => [cpu, url, sha256]);
  assert.deepEqual(
    found,
    HOMEBREW_ARCHIVES.map((name) => [
      name.includes("arm64") ? "arm" : "intel",
      download + name,
      sums.get(name),
    ]),
  );
  assert.ok(formula.indexOf("darwin_amd64") < formula.indexOf("on_linux"));
  assert.ok(formula.indexOf("on_linux") < formula.indexOf("linux_arm64"));
});

test("winget recibe los tres manifiestos en su ruta", () => {
  const manifests = wingetManifests("0.3.0", sums);
  const id = `${wingetDir}RenzoAL7.TerraDock`;
  assert.deepEqual(Object.keys(manifests), [
    `${id}.yaml`,
    `${id}.installer.yaml`,
    `${id}.locale.es-ES.yaml`,
  ]);
  for (const text of Object.values(manifests)) {
    assert.match(text, /^# yaml-language-server: \$schema=https:\/\/aka\.ms\//);
    assert.match(text, /^PackageIdentifier: RenzoAL7\.TerraDock$/m);
    assert.match(text, /^PackageVersion: 0\.3\.0$/m);
    assert.doesNotMatch(text, /undefined/);
  }
  const installers = [
    ...manifests[`${id}.installer.yaml`].matchAll(
      /- Architecture: (\S+)\n {2}InstallerUrl: (\S+)\n {2}InstallerSha256: ([A-F0-9]{64})\n/g,
    ),
  ].map(([, arch, url, sha256]) => [arch, url, sha256.toLowerCase()]);
  assert.deepEqual(installers, [
    [
      "x64",
      `${download}terradock_windows_amd64.zip`,
      sums.get("terradock_windows_amd64.zip"),
    ],
    [
      "arm64",
      `${download}terradock_windows_arm64.zip`,
      sums.get("terradock_windows_arm64.zip"),
    ],
  ]);
});

test("escribe los archivos en la carpeta indicada", () => {
  const dir = mkdtempSync(join(tmpdir(), "terradock-packages-"));
  try {
    const input = join(dir, "checksums.txt");
    writeFileSync(input, checksums);
    const paths = generate("v0.3.0", input, join(dir, "out"));
    assert.equal(paths.length, 4);
    assert.equal(
      readFileSync(join(dir, "out/homebrew/Formula/terradock.rb"), "utf8"),
      homebrewFormula("0.3.0", sums),
    );
    for (const path of paths) readFileSync(join(dir, "out", path));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

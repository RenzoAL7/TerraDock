// Generates the winget manifests of a release from its checksums.txt. It only
// writes files: publishing them is a separate step.
//
// Usage: node scripts/package-managers.mjs <version> <checksums.txt> <output-dir>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const REPO = "https://github.com/RenzoAL7/TerraDock";
const HOMEPAGE = "https://terradock.renzoaguilar.dev";
const SUMMARY = "Editor visual de Terraform que se ejecuta en tu equipo";
const WINGET_ID = "RenzoAL7.TerraDock";
// Newest schema winget-pkgs accepts; check its PR template before raising it.
const WINGET_SCHEMA = "1.28.0";

export const WINGET_ARCHIVES = [
  "terradock_windows_amd64.zip",
  "terradock_windows_arm64.zip",
];

/** Accepts 1.2.3 or v1.2.3. Pre-releases must not reach winget. */
export function parseVersion(text) {
  const version = text.replace(/^v/, "");
  if (!/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(version))
    throw new Error(`Versión no válida (se espera X.Y.Z): ${text}`);
  return version;
}

/** Reads sha256sum output and requires one hash per Windows archive. */
export function parseChecksums(text) {
  const sums = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = line.match(/^([a-f0-9]{64}) [ *](\S+)$/);
    if (!match) throw new Error(`Línea no válida en checksums.txt: ${line}`);
    const [, sha256, name] = match;
    if (sums.has(name)) throw new Error(`Archivo repetido: ${name}`);
    sums.set(name, sha256);
  }
  for (const name of WINGET_ARCHIVES)
    if (!sums.has(name)) throw new Error(`Falta ${name} en checksums.txt`);
  return sums;
}

// Pinned to the tag, never to releases/latest: the hash belongs to one version.
const archiveUrl = (version, name) =>
  `${REPO}/releases/download/v${version}/${name}`;

/** The three files winget-pkgs requires, keyed by their path in that repository. */
export function wingetManifests(version, sums) {
  const manifest = (type, body) =>
    `# yaml-language-server: $schema=https://aka.ms/winget-manifest.${type}.${WINGET_SCHEMA}.schema.json

PackageIdentifier: ${WINGET_ID}
PackageVersion: ${version}
${body}
ManifestType: ${type}
ManifestVersion: ${WINGET_SCHEMA}
`;
  const [x64, arm64] = WINGET_ARCHIVES;
  const installer = (arch, name) => `- Architecture: ${arch}
  InstallerUrl: ${archiveUrl(version, name)}
  InstallerSha256: ${sums.get(name).toUpperCase()}`;

  const [publisher, app] = WINGET_ID.split(".");
  const base = `manifests/${publisher[0].toLowerCase()}/${publisher}/${app}/${version}/${WINGET_ID}`;
  return {
    [`${base}.yaml`]: manifest("version", "DefaultLocale: es-ES"),
    [`${base}.installer.yaml`]: manifest(
      "installer",
      `InstallerType: zip
NestedInstallerType: portable
NestedInstallerFiles:
- RelativeFilePath: terradock.exe
  PortableCommandAlias: terradock
Installers:
${installer("x64", x64)}
${installer("arm64", arm64)}`,
    ),
    [`${base}.locale.es-ES.yaml`]: manifest(
      "defaultLocale",
      `PackageLocale: es-ES
Publisher: Renzo Aguilar Luna
PublisherUrl: https://github.com/RenzoAL7
PublisherSupportUrl: ${REPO}/issues
PackageName: TerraDock
PackageUrl: ${HOMEPAGE}
License: MIT
LicenseUrl: ${REPO}/blob/v${version}/LICENSE
ShortDescription: ${SUMMARY}
Moniker: terradock
Tags:
- aws
- diagram
- hcl
- infrastructure-as-code
- terraform
ReleaseNotesUrl: ${REPO}/releases/tag/v${version}`,
    ),
  };
}

/** Writes winget/ under the output directory; returns the paths. */
export function generate(versionText, checksumsFile, output) {
  const version = parseVersion(versionText);
  const sums = parseChecksums(readFileSync(checksumsFile, "utf8"));
  const files = {};
  for (const [path, text] of Object.entries(wingetManifests(version, sums)))
    files[`winget/${path}`] = text;
  for (const [path, text] of Object.entries(files)) {
    const target = join(output, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return Object.keys(files);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [version, checksums, output] = process.argv.slice(2);
  if (!version || !checksums || !output) {
    console.error(
      "Uso: node scripts/package-managers.mjs <versión> <checksums.txt> <salida>",
    );
    process.exit(2);
  }
  for (const path of generate(version, checksums, output))
    console.log(join(output, path));
}

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  renameSync,
  rmSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

// The parser of the demo, compiled for the browser. It is a .bin because
// Cloudflare keeps a copy of those near the visitor, and not of a .wasm.
// Usage: node scripts/build-public-demo.mjs [--compress]

const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "web/src/demo/generated");
const temporary = path.join(output, `parser-${process.pid}.bin`);
const parser = path.join(output, "parser.bin");
const go = process.env.GO || "go";
mkdirSync(output, { recursive: true });
try {
  execFileSync(
    go,
    [
      "build",
      "-trimpath",
      "-ldflags=-s -w",
      "-o",
      temporary,
      "./cmd/terradock-demo",
    ],
    {
      cwd: root,
      env: { ...process.env, GOOS: "js", GOARCH: "wasm", CGO_ENABLED: "0" },
      stdio: "inherit",
    },
  );
  const goroot = execFileSync(go, ["env", "GOROOT"], {
    encoding: "utf8",
  }).trim();
  // Go requires the support script from the exact compiler toolchain.
  copyFileSync(
    path.join(goroot, "lib/wasm/wasm_exec.js"),
    path.join(output, "wasm_exec.js"),
  );
  const modules = execFileSync(
    go,
    [
      "list",
      "-deps",
      "-f",
      "{{with .Module}}{{.Path}}|{{.Dir}}{{end}}",
      "./cmd/terradock-demo",
    ],
    {
      cwd: root,
      env: { ...process.env, GOOS: "js", GOARCH: "wasm" },
      encoding: "utf8",
    },
  );
  const notices = [
    `Go runtime\n\n${readFileSync(path.join(goroot, "LICENSE"), "utf8")}`,
  ];
  for (const entry of new Set(modules.trim().split("\n").filter(Boolean))) {
    const [name, directory] = entry.split("|");
    if (directory === root.replace(/\/$/, "")) continue;
    const license = readdirSync(directory).find((filename) =>
      /^LICENSE(?:\.txt|\.md)?$/i.test(filename),
    );
    if (!license) throw new Error(`Missing license for ${name}`);
    notices.push(
      `${name}\n\n${readFileSync(path.join(directory, license), "utf8")}`,
    );
  }
  writeFileSync(
    path.join(output, "parser-licenses.txt"),
    notices.join("\n\n--------------------\n\n"),
  );
  renameSync(temporary, parser);
  if (process.argv.includes("--compress")) {
    // As small as it gets, once: it takes seconds that a server has not.
    const binary = readFileSync(parser);
    writeFileSync(`${parser}.gz`, gzipSync(binary, { level: 9 }));
    writeFileSync(
      `${parser}.br`,
      brotliCompressSync(binary, {
        params: {
          [constants.BROTLI_PARAM_QUALITY]: 11,
          [constants.BROTLI_PARAM_LGWIN]: 24,
          [constants.BROTLI_PARAM_SIZE_HINT]: binary.length,
        },
      }),
    );
  }
} finally {
  rmSync(temporary, { force: true });
}

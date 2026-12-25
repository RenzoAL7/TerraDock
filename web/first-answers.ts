import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runnerImport, type Plugin } from "vite";
import type { DemoResponse } from "./src/demo/types";

const NAME = "virtual:first-answers";
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Runs the parser on the examples of the demo when it is built, so that their
 * diagrams are on screen while the browser downloads that same parser.
 */
async function answers() {
  const { module } = await runnerImport<
    typeof import("./src/demo/examples.ts")
  >(here("./src/demo/examples.ts"), {
    root: here("."),
    configFile: false,
    logLevel: "error",
  });
  await import(pathToFileURL(here("./src/demo/generated/wasm_exec.js")).href);
  const scope = globalThis as typeof globalThis & {
    Go: new () => {
      importObject: WebAssembly.Imports;
      run: (instance: WebAssembly.Instance) => Promise<void>;
    };
    terradockDemo: (request: string) => string;
  };
  const go = new scope.Go();
  const { instance } = await WebAssembly.instantiate(
    await readFile(here("./src/demo/generated/parser.bin")),
    go.importObject,
  );
  void go.run(instance);
  return Object.fromEntries(
    module.openable.map(({ id, content }) => {
      const answer: DemoResponse = JSON.parse(
        scope.terradockDemo(JSON.stringify({ operation: "parse", content })),
      );
      if (!answer.analysis?.valid)
        throw new Error(`The example ${id} is not valid: ${answer.error}`);
      return [id, answer.analysis];
    }),
  );
}

export const firstAnswers = (): Plugin => ({
  name: "first-answers",
  resolveId: (id) => (id === NAME ? `\0${NAME}` : undefined),
  load: async (id) =>
    id === `\0${NAME}`
      ? `export default JSON.parse(${JSON.stringify(JSON.stringify(await answers()))})`
      : undefined,
});

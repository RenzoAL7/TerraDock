// The build generates this file, so a fresh checkout does not have it yet.
declare module "*/generated/wasm_exec.js";

/** What the parser says of each example, by its id: see first-answers.ts. */
declare module "virtual:first-answers" {
  const answers: Record<string, import("./types").Analysis>;
  export default answers;
}

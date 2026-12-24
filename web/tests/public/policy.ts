import { readFile } from "node:fs/promises";

/** The Content-Security-Policy nginx sends with the pages. */
export async function publishedPolicy() {
  const nginx = await readFile("../docker/public-nginx.conf", "utf8");
  return /set \$csp "(default-src 'self';[^"]+)"/.exec(nginx)![1];
}

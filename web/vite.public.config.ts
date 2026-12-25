import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { firstAnswers } from "./first-answers";
import { publicDevPort, publicPreviewPort } from "./ports";

// Independent entry: never includes the local app, its proxy, or its public assets.
export default defineConfig({
  root: fileURLToPath(new URL("./public-site", import.meta.url)),
  base: "./",
  // Only what needs a fixed address, such as the image for shared links.
  publicDir: "public",
  appType: "mpa",
  plugins: [react(), firstAnswers()],
  server: {
    host: "127.0.0.1",
    port: publicDevPort,
    strictPort: true,
    // The demo offers the same example as the app.
    fs: {
      allow: [".", "../examples/web-app"].map((path) =>
        fileURLToPath(new URL(path, import.meta.url)),
      ),
    },
  },
  preview: { host: "127.0.0.1", port: publicPreviewPort, strictPort: true },
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        landing: fileURLToPath(
          new URL("./public-site/index.html", import.meta.url),
        ),
        english: fileURLToPath(
          new URL("./public-site/en/index.html", import.meta.url),
        ),
        demo: fileURLToPath(
          new URL("./public-site/demo/index.html", import.meta.url),
        ),
      },
    },
    outDir: fileURLToPath(new URL("./dist-public", import.meta.url)),
    emptyOutDir: true,
    sourcemap: false,
  },
  worker: {
    rollupOptions: {
      output: { entryFileNames: "assets/demo-engine-[hash].js" },
    },
  },
});

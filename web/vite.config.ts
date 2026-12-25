import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      // Monaco bundles its own copy of DOMPurify, which npm overrides cannot
      // reach: use the patched package instead.
      { find: /^.*\/dompurify\/dompurify\.js$/, replacement: "dompurify" },
    ],
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: { "/api": { target: "http://127.0.0.1:7331", changeOrigin: true } },
  },
  build: { sourcemap: false },
});

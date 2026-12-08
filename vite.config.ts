import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).displayVersion) },
  plugins: [react()],
  base: "./",
  resolve: {
    alias: [
      {
        find: "@novnc/novnc/lib/rfb.js",
        replacement: fileURLToPath(
          new URL("./vendor/novnc/core/rfb.js", import.meta.url),
        ),
      },
      {
        find: /^@openteam\/contracts$/,
        replacement: fileURLToPath(
          new URL("./vendor/packages/contracts/src/index.ts", import.meta.url),
        ),
      },
      {
        find: "@openteam/contracts",
        replacement: fileURLToPath(
          new URL("./vendor/packages/contracts/src", import.meta.url),
        ),
      },
      {
        find: "@openteam/client-core",
        replacement: fileURLToPath(
          new URL("./vendor/packages/client-core/src", import.meta.url),
        ),
      },
    ],
  },
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 700 },
  server: { host: "127.0.0.1", port: 5179, strictPort: true,
    watch: { ignored: ["**/android/**", "**/verification/**", "**/test-results/**", "**/releases/**"] },
  },
});

import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  retries: 0,
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/e2e-results.json" }],
  ],
  use: {
    baseURL: "http://127.0.0.1:5179",
    viewport: { width: 414, height: 896 },
    isMobile: true,
    hasTouch: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
        : existsSync(edge)
          ? { executablePath: edge }
          : {}),
      args: [
        "--disable-gpu",
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
      ],
    },
  },
  webServer: [
    {
      command: "node tests/fixture-server.mjs",
      url: "http://127.0.0.1:19889/api/auth/config",
      reuseExistingServer: process.env.OPENTEAM_TEST_REUSE === "1",
      timeout: 15000,
    },
    {
      command: process.env.OPENTEAM_TEST_PREVIEW === "1"
        ? "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5179 --strictPort"
        : "node node_modules/vite/bin/vite.js --host 127.0.0.1",
      url: "http://127.0.0.1:5179",
      reuseExistingServer: process.env.OPENTEAM_TEST_REUSE === "1",
      timeout: 20000,
    },
  ],
});

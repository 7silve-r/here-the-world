import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.ui.ts",
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  outputDir: "test-results/ui",
  use: {
    baseURL: "http://localhost:15174",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command:
      "node node_modules/vite/bin/vite.js --config vite.ui.config.ts --host 127.0.0.1 --port 15174 --strictPort",
    url: "http://localhost:15174",
    reuseExistingServer: false,
  },
});

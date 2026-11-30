import { defineConfig } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL || "http://127.0.0.1:5173";
if (
  process.env.E2E_REAL_API !== "true" ||
  !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(baseURL)
) {
  throw new Error(
    "Set E2E_REAL_API=true and a localhost E2E_BASE_URL for the isolated real-API environment.",
  );
}
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/setup.ts",
  testMatch: "**/*.e2e.ts",
  workers: 1,
  outputDir: "test-results/e2e",
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
    actionTimeout: 15_000,
    screenshot: "only-on-failure",
  },
});

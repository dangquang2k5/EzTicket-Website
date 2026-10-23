import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45000,
  expect: { timeout: 10000 },
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? (process.env.CI ? "http://localhost:3100" : "http://localhost:3000"),
    channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: process.env.CI && !process.env.PLAYWRIGHT_BASE_URL ? {
    command: "npm run start -- --port 3100",
    url: "http://localhost:3100",
    timeout: 60000,
    reuseExistingServer: false,
  } : undefined,
});

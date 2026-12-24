import { defineConfig, devices } from "@playwright/test";
if (process.env.GITHUB_ACTIONS !== "true" || process.env.VISION_MEETING_LOCAL_QA !== "1") {
  throw new Error("Use the dedicated disposable Postgres Vision meeting CI job.");
}
export default defineConfig({
  testDir: "e2e",
  testMatch: "vision-meeting-browser-qa.spec.ts",
  workers: 1,
  retries: 0,
  timeout: 420_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: "test-results/vision-meeting-intelligence/failures",
  globalSetup: "./scripts/vision-meeting-browser-qa-setup.ts",
  use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:3117", screenshot: "only-on-failure" },
  webServer: {
    command: "node scripts/vision-meeting-browser-qa-server.cjs",
    url: "http://127.0.0.1:3117",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

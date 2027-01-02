import { defineConfig, devices } from "@playwright/test";

const port = process.env.THEME_QA_PORT ?? "3107";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  timeout: 120_000,
  retries: process.env.CI ? 1 : 0,
  outputDir: "test-results/playwright-theme-qa",
  reporter: [["list"]],
  globalSetup: "./scripts/e2e-theme-qa-setup.ts",
  globalTeardown: "./scripts/theme-qa-report.ts",
  use: {
    baseURL,
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      testMatch: ["theme-responsive-qa.spec.ts", "public-visitor-qa.spec.ts", ...(process.env.PUBLIC_V4_QA === "1" ? ["public-v4-interiors.spec.ts"] : []), "vision-document-format.spec.ts", "ministry-performance-expansion.spec.ts", "cares-admin-visibility.spec.ts", "whatsapp-test-diagnostics.spec.ts", "featured-campaign.spec.ts", "giving-email-reconciliation.spec.ts"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "webkit-devices",
      testMatch: "theme-device-qa.spec.ts",
      use: { ...devices["Desktop Safari"] },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: "node scripts/e2e-webserver.cjs",
        url: baseURL,
        reuseExistingServer: false,
        timeout: 180_000,
        env: {
          ...process.env,
          E2E_PORT: port,
          PORT: port,
          ASK_SHEPHERD_ISOLATED_QA: "1",
          ASK_SHEPHERD_ENABLED: "1",
          NEXT_PUBLIC_ASK_SHEPHERD: "1",
          MIRACLE_WALL_ENABLED: "1",
          NEXT_PUBLIC_MIRACLE_WALL_ENABLED: "1",
          ASK_SHEPHERD_PRIVACY_SECRET: "synthetic-local-ask-shepherd-qa-only",
          ASK_SHEPHERD_AI_API_KEY: "",
          OPENAI_API_KEY: "",
        },
      },
});


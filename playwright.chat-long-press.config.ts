import { defineConfig, devices } from "@playwright/test";

const executablePath = process.env.CHAT_CHROMIUM_EXECUTABLE;

export default defineConfig({
  testDir: "e2e",
  testMatch: "chat-long-press-mobile.spec.ts",
  timeout: 210_000,
  expect: { timeout: 25_000 },
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium-mobile",
      use: { ...devices["Pixel 7"], launchOptions: executablePath ? { executablePath } : undefined },
    },
    {
      name: "webkit-iphone",
      use: { ...devices["iPhone 13"] },
    },
  ],
});

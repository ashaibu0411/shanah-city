import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const artifactDir = path.join(process.cwd(), "docs/devotions/audio-v2-screenshots");
const DEVOTION_ID = process.env.DEVOTION_SCREENSHOT_ID?.trim() ?? "dev-1796015847925";

async function setTheme(page: import("@playwright/test").Page, theme: "light" | "dark") {
  await page.evaluate((mode) => {
    localStorage.setItem("shanah-theme", mode);
    document.documentElement.dataset.theme = mode;
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, theme);
  await page.waitForTimeout(350);
}

async function shot(
  page: import("@playwright/test").Page,
  slug: string,
  width: number,
  height: number,
  theme: "light" | "dark",
  fullPage = true,
) {
  await page.setViewportSize({ width, height });
  await setTheme(page, theme);
  await page.waitForTimeout(500);
  await page.screenshot({
    path: path.join(artifactDir, `${slug}-${width}x${height}-${theme}.png`),
    fullPage,
    timeout: 60_000,
  });
}

test.describe("Devotional Audio V2 screenshots", () => {
  test.beforeAll(() => {
    fs.mkdirSync(artifactDir, { recursive: true });
  });

  test("member surfaces", async ({ page, baseURL }) => {
    test.setTimeout(300_000);
    test.skip(!baseURL, "PLAYWRIGHT_BASE_URL required");

    for (const theme of ["light", "dark"] as const) {
      await page.goto("/devotions", { waitUntil: "domcontentloaded" });
      await shot(page, "devotions-home", 390, 844, theme);
      await shot(page, "devotions-home", 768, 1024, theme, false);
      await shot(page, "devotions-home", 1280, 900, theme, false);

      const detail = await page.goto(`/devotions/${DEVOTION_ID}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      if (detail?.ok()) {
        await shot(page, "devotion-read", 390, 844, theme);
        await page.goto(`/devotions/${DEVOTION_ID}?mode=listen`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await page.getByRole("button", { name: /Listen to Devotion/i }).click().catch(() => undefined);
        await page.waitForTimeout(400);
        await shot(page, "devotion-listen-player", 390, 844, theme);
        await shot(page, "devotion-listen-player", 1280, 900, theme, false);
      }
    }
  });
});
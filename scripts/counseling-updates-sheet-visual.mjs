import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.COUNSELING_PREVIEW_URL ?? "http://localhost:3066";
const outDir = "docs/counseling-notifications-v5/screenshots";
const widths = [360, 390, 430];
const themes = ["light", "dark"];

const browser = await chromium.launch({ channel: "chrome" });
const report = [];
await mkdir(outDir, { recursive: true });

for (const theme of themes) {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.addInitScript((value) => {
      localStorage.setItem("shanah-app-theme", value);
      document.documentElement.classList.toggle("dark", value === "dark");
    }, theme);
    const id = `${theme}-${width}`;
    try {
      await page.goto(`${base}/marriage/updates-preview`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("#marriage-prep-notifications-panel", { timeout: 15000 });
      await page.waitForTimeout(400);
      const metrics = await page.evaluate(() => {
        const panel = document.querySelector("#marriage-prep-notifications-panel");
        const rect = panel?.getBoundingClientRect();
        const list = document.querySelector(".marriage-updates-list");
        return {
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          panel: rect
            ? {
                left: rect.left,
                right: rect.right,
                top: rect.top,
                bottom: rect.bottom,
                width: rect.width,
              }
            : null,
          listScrolls: Boolean(list && list.scrollHeight > list.clientHeight + 1),
          close: Boolean(document.querySelector(".marriage-updates-close")),
          open: document.querySelectorAll(".marriage-updates-action").length,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        };
      });
      const within =
        metrics.panel &&
        metrics.panel.left >= -1 &&
        metrics.panel.right <= metrics.viewport.width + 1 &&
        metrics.panel.top >= -1 &&
        metrics.panel.bottom <= metrics.viewport.height + 1;
      report.push({ id, within, ...metrics });
      await page.screenshot({ path: `${outDir}/updates-sheet-${id}.png` });
    } catch (error) {
      report.push({ id, error: error instanceof Error ? error.message : String(error) });
    }
    await page.close();
  }
}

await writeFile(`${outDir}/report.json`, JSON.stringify(report, null, 2));
await browser.close();
const problems = report.filter((row) => row.error || row.within === false || row.overflow);
console.log(JSON.stringify({ captured: report.length, problems }, null, 2));
if (problems.length) process.exitCode = 1;

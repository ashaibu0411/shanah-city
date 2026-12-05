import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.FINANCE_PREVIEW_URL ?? "http://127.0.0.1:3456";
const sections = ["dashboard", "record", "count", "sheets", "pending", "reconcile", "donors", "thanks", "reports", "statements", "settings"];
const widths = [320, 360, 390, 430, 768, 1440];
const themes = ["light", "dark"] as const;
const shotWidths = new Set([390, 1440]);

async function main() {
const browser = await chromium.launch();
const overflow: string[] = [];
await mkdir("docs/finance-team-workspace/screenshots", { recursive: true });

for (const theme of themes) {
  const context = await browser.newContext();
  await context.addInitScript((value) => {
    window.localStorage.setItem("shanah-app-theme", value);
  }, theme);
  const page = await context.newPage();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${base}/finance/samples`, { waitUntil: "networkidle" });
    await page.evaluate((value) => {
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.dataset.theme = value;
    }, theme);
    const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.evaluate(() => {
      document.querySelectorAll<HTMLElement>("*").forEach((element) => {
        const position = getComputedStyle(element).position;
        if (position === "fixed" || position === "sticky") element.style.visibility = "hidden";
      });
    });
    if (overflowPx > 1) overflow.push(`${theme} ${width}px overflow ${overflowPx}`);
    if (!shotWidths.has(width)) continue;
    for (const section of sections) {
      const target = page.locator(`#${section}`).first();
      await target.scrollIntoViewIfNeeded();
      await target.screenshot({ path: `docs/finance-team-workspace/screenshots/${section}-${theme}-${width}.png` });
    }
  }
  await context.close();
}

await browser.close();
await writeFile("docs/finance-team-workspace/screenshots/overflow.txt", overflow.join("\n") || "No horizontal overflow at 320, 360, 390, 430, 768, or 1440 in light or dark.");
if (overflow.length) {
  console.error(overflow.join("\n"));
  process.exit(1);
}
console.log("screenshots written");
}

main();

import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = process.env.FINANCE_PREVIEW_URL ?? "http://127.0.0.1:3456";
const shots = [
  ["dashboard", "/finance?sample=1"],
  ["record", "/finance/record?sample=1"],
  ["record-link", "/finance/record?sample=1&step=2"],
  ["count", "/finance/count?sample=1"],
  ["sheets", "/finance/sheets?sample=1"],
  ["pending", "/finance/pending?sample=1"],
  ["reconciliation", "/finance/reconciliation?sample=1"],
  ["donors", "/finance/donors?sample=1"],
  ["thanks", "/finance/thanks?sample=1"],
  ["reports", "/finance/reports?sample=1"],
  ["statements", "/finance/statements?sample=1"],
  ["settings", "/finance/settings?sample=1"],
  ["covenant", "/finance/covenant?sample=1"],
  ["covenant-enroll", "/finance/covenant?sample=1&tab=enroll"],
  ["covenant-member", "/covenant?sample=1"],
] as const;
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
      await page.setViewportSize({ width, height: width >= 768 ? 1100 : 844 });
      for (const [name, path] of shots) {
        await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
        await page.evaluate((value) => {
          document.documentElement.classList.toggle("dark", value === "dark");
          document.documentElement.dataset.theme = value;
        }, theme);
        const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflowPx > 1) overflow.push(`${theme} ${width}px ${name} overflow ${overflowPx}`);
        await page.evaluate(() => {
          document.querySelectorAll<HTMLElement>("*").forEach((element) => {
            if (element.closest(".finance-shell")) return;
            const position = getComputedStyle(element).position;
            if (position === "fixed" || position === "sticky") element.style.visibility = "hidden";
          });
        });
        if (!shotWidths.has(width)) continue;
        const shell = page.locator(".finance-shell").first();
        await shell.screenshot({ path: `docs/finance-team-workspace/screenshots/${name}-${theme}-${width}.png` });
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

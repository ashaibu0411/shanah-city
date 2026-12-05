import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const base = process.env.COMMUNITY_V8_BASE || "http://127.0.0.1:3088";
const token = process.env.COMMUNITY_V8_TOKEN || "v8-preview-session";
const outDir = path.join(process.cwd(), "docs", "community-premium-v8", "screenshots");
const widths = [320, 360, 390, 430, 768, 1440];
const themes = ["light", "dark"];

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }).catch(() =>
  chromium.launch({ headless: true }),
);

const metrics = [];

for (const theme of themes) {
  for (const width of widths) {
    const context = await browser.newContext({
      viewport: { width, height: width >= 768 ? 900 : 844 },
      deviceScaleFactor: 1,
    });
    await context.addCookies([
      { name: "shanah_session", value: token, url: base },
    ]);
    await context.addInitScript((selected) => {
      localStorage.setItem("shanah-app-theme", selected);
    }, theme);
    const page = await context.newPage();
    const started = Date.now();
    await page.goto(`${base}/community`, { waitUntil: "networkidle", timeout: 90000 });
    await page.evaluate((selected) => {
      document.documentElement.classList.toggle("dark", selected === "dark");
      document.documentElement.dataset.theme = selected;
      document.querySelectorAll("nextjs-portal").forEach((node) => node.remove());
    }, theme);
    await page.getByRole("heading", { name: "Community" }).waitFor({ timeout: 20000 });
    await page.locator(".community-v8-poster").first().waitFor({ timeout: 8000 });
    await page.waitForTimeout(600);
    const bodyText = await page.locator("body").innerText();
    if (bodyText.includes("Synthetic testimony")) {
      throw new Error(`QA fixture post is visible at ${width} ${theme}`);
    }
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return {
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        overflow: root.scrollWidth - root.clientWidth,
      };
    });
    const nav = await page.evaluate(() => {
      const entry = performance.getEntriesByType("navigation")[0];
      if (!entry) return null;
      return {
        domContentLoadedMs: Math.round(entry.domContentLoadedEventEnd),
        loadMs: Math.round(entry.loadEventEnd),
        transferBytes: entry.transferSize,
      };
    });
    const file = `community-v8-${theme}-${width}.png`;
    await page.screenshot({ path: path.join(outDir, file), fullPage: false });
    metrics.push({ theme, width, overflow, nav, elapsedMs: Date.now() - started, file });
    await context.close();
  }
}

const detail = await browser.newContext({ viewport: { width: 390, height: 844 } });
await detail.addCookies([{ name: "shanah_session", value: token, url: base }]);
const page = await detail.newPage();
await page.goto(`${base}/community`, { waitUntil: "networkidle", timeout: 90000 });
await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
await page.getByRole("button", { name: "What's on your mind?" }).click();
await page.getByRole("dialog", { name: "Create post" }).waitFor();
await page.screenshot({ path: path.join(outDir, "community-v8-composer-390.png") });
await page.keyboard.press("Escape").catch(() => undefined);
const close = page.getByRole("button", { name: "Close composer" });
if (await close.count()) await close.click();
const comments = page.getByRole("button", { name: /comment/i }).first();
if (await comments.count()) {
  await comments.click();
  await page.locator(".community-comments-sheet").waitFor({ timeout: 8000 });
  await page.screenshot({ path: path.join(outDir, "community-v8-comments-390.png") });
  await page.getByRole("button", { name: "Close comments" }).click();
}
await page.getByRole("button", { name: "Amina" }).click();
await page.locator(".community-story-viewer").waitFor({ timeout: 8000 });
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(outDir, "community-v8-story-390.png") });
await page.keyboard.press("Escape").catch(() => undefined);
await page.goto(`${base}/community`, { waitUntil: "networkidle", timeout: 90000 });
await page.getByRole("tab", { name: "Testimonies" }).click();
await page.getByText("No testimonies yet.").waitFor({ timeout: 8000 });
await page.screenshot({ path: path.join(outDir, "community-v8-empty-390.png") });
await detail.close();
await browser.close();

await writeFile(path.join(outDir, "metrics.json"), JSON.stringify(metrics, null, 2));
const overflow = metrics.filter((item) => item.overflow.overflow > 1);
if (overflow.length) {
  console.error(JSON.stringify(overflow, null, 2));
  process.exit(1);
}
console.log(`captured ${metrics.length} views`);
console.log(JSON.stringify(metrics, null, 2));

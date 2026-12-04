import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const local = process.env.READING_BASE_URL ?? "http://localhost:3065";
const production = "https://shanah-city.vercel.app";
const outDir = path.resolve("docs/reading-layout-v5/screenshots");
const widths = [360, 390, 430, 768, 1440];
const themes = ["light", "dark"];

const pages = [
  { id: "fasting-day", path: "/fasting-prayer-2027/day/1" },
  { id: "fasting-index", path: "/fasting-prayer-2027" },
  { id: "about", path: "/about" },
  { id: "about-public", path: "/church-site/about" },
  { id: "terms", path: "/terms" },
  { id: "privacy", path: "/privacy" },
  { id: "sermons", path: "/sermons" },
  { id: "calendar", path: "/calendar" },
  { id: "guest", path: "/guest" },
  { id: "sms-consent", path: "/sms-consent" },
];

const beforePages = new Set(["fasting-day", "fasting-index", "about", "terms", "privacy", "sermons"]);

async function prepare(page, theme) {
  await page.addInitScript((value) => {
    localStorage.setItem("shanah-app-theme", value);
  }, theme);
}

async function shot(page, file) {
  await page.screenshot({ path: file, fullPage: false });
}

async function measure(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const reading = document.querySelector(".reading-page, .directory-page");
    const box = reading?.getBoundingClientRect();
    return {
      overflow: root.scrollWidth > root.clientWidth + 1,
      scrollWidth: root.scrollWidth,
      clientWidth: root.clientWidth,
      column: box ? Math.round(box.width) : null,
    };
  });
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
await mkdir(outDir, { recursive: true });
const report = [];

for (const theme of themes) {
  for (const width of widths) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      deviceScaleFactor: 1,
      colorScheme: theme,
    });
    const page = await context.newPage();
    await prepare(page, theme);
    for (const item of pages) {
      const response = await page.goto(local + item.path, { waitUntil: "domcontentloaded", timeout: 60000 }).catch((error) => {
        report.push({ when: "after", ...item, theme, width, error: String(error) });
        return null;
      });
      if (!response) continue;
      await page.waitForTimeout(700);
      const metrics = await measure(page);
      const name = `after-${item.id}-${theme}-${width}.png`;
      await shot(page, path.join(outDir, name));
      report.push({ when: "after", id: item.id, theme, width, status: response.status(), ...metrics, file: name });
    }
    await context.close();
  }
}

for (const theme of themes) {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      deviceScaleFactor: 1,
      colorScheme: theme,
    });
    const page = await context.newPage();
    await prepare(page, theme);
    for (const item of pages.filter((entry) => beforePages.has(entry.id))) {
      const response = await page.goto(production + item.path, { waitUntil: "domcontentloaded", timeout: 60000 }).catch((error) => {
        report.push({ when: "before", ...item, theme, width, error: String(error) });
        return null;
      });
      if (!response) continue;
      await page.waitForTimeout(700);
      const metrics = await measure(page);
      const name = `before-${item.id}-${theme}-${width}.png`;
      await shot(page, path.join(outDir, name));
      report.push({ when: "before", id: item.id, theme, width, status: response.status(), ...metrics, file: name });
    }
    await context.close();
  }
}

await browser.close();
await writeFile(path.join(outDir, "report.json"), JSON.stringify(report, null, 2));
const problems = report.filter((row) => row.error || row.overflow || (row.status && row.status >= 400));
console.log(`captured ${report.length} views`);
console.log(`problems ${problems.length}`);
if (problems.length) console.log(JSON.stringify(problems, null, 2));

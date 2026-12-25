import { chromium } from "@playwright/test";

const urls = ["https://lifechange.org/", "https://lifechange.org/about/", "https://shanahcity.org/"];
const widths = [390, 768, 1024, 1440, 1920];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultNavigationTimeout(50000);
const rows = [];
for (const url of urls) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const row = await page.evaluate(({ url, width }) => {
      const read = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const s = getComputedStyle(el);
        return { size: s.fontSize, line: s.lineHeight, family: s.fontFamily.split(",")[0], weight: s.fontWeight };
      };
      const header = document.querySelector("header, .elementor-location-header, .church-header");
      return {
        url, width,
        h1: read("h1"),
        h2: read("h2"),
        p: read("p"),
        nav: read("nav a, .church-desktop-nav a"),
        header: header ? getComputedStyle(header).position : null,
        contentWidth: Math.round(document.documentElement.scrollWidth),
      };
    }, { url, width });
    rows.push(row);
    console.log(width, url, JSON.stringify(row.h1), "header", row.header);
  }
}
await browser.close();
console.log(JSON.stringify(rows, null, 2));

import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve("docs/digital-experience-2027/screenshots");
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultNavigationTimeout(60000);
await page.goto("https://lifechange.org/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
const data = await page.evaluate(() => {
  const styleOf = (el) => {
    const s = getComputedStyle(el);
    return { family: s.fontFamily, size: s.fontSize, weight: s.fontWeight, line: s.lineHeight, spacing: s.letterSpacing, transform: s.textTransform, color: s.color, bg: s.backgroundColor, radius: s.borderRadius, shadow: s.boxShadow, pad: s.padding };
  };
  const text = (el) => (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120);
  const hero = document.querySelector("h1");
  const header = document.querySelector("header, .elementor-location-header, #site-header");
  return {
    title: document.title,
    h1: hero ? { text: text(hero), ...styleOf(hero) } : null,
    header: header ? { className: String(header.className).slice(0, 80), ...styleOf(header), position: getComputedStyle(header).position, height: getComputedStyle(header).height } : null,
    ctas: [...document.querySelectorAll("a")].filter((el) => /watch live|plan your visit|get connected|giving/i.test(el.innerText || "")).slice(0, 6).map((el) => ({ text: text(el), ...styleOf(el) })),
    videos: [...document.querySelectorAll("video")].map((video) => ({ src: video.currentSrc || video.src, autoplay: video.autoplay, muted: video.muted })),
    tabs: [...document.querySelectorAll("[role=tab]")].map((tab) => text(tab)),
  };
});
console.log(JSON.stringify(data, null, 2));
for (const width of [390, 768, 1024, 1440, 1920]) {
  await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(root, `lifechange-org-home-${width}.jpg`), fullPage: true, type: "jpeg", quality: 58 });
  console.log("shot", width);
}
await browser.close();

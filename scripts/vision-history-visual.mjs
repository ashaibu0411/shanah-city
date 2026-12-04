import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.env.VISION_HISTORY_PREVIEW_URL || "http://127.0.0.1:3067/leadership/vision/history-preview";
const out = "docs/vision-history-v52/screenshots";
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const problems = [];
for (const theme of ["light", "dark"]) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(value => {
    localStorage.setItem("shanah-app-theme", value);
    document.documentElement.classList.toggle("dark", value === "dark");
  }, theme);
  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(value => {
    document.documentElement.classList.toggle("dark", value === "dark");
  }, theme);
  const text = await page.locator("body").innerText();
  if (text.includes("vision-deadline") || text.includes("user_preview_hidden") || text.includes("acceptedByPushProviders")) {
    problems.push(theme + " leaked technical text");
  }
  if (!text.includes("Suggestion accepted") || !text.includes("View suggestion") || !text.includes("Wednesday prayer night")) {
    problems.push(theme + " missing suggestion history");
  }
  const gutter = await page.evaluate(() => {
    const main = document.querySelector(".app-main");
    if (!main) return null;
    return Math.round(parseFloat(getComputedStyle(main).paddingLeft));
  });
  if (gutter !== 14) problems.push(theme + " shell gutter " + gutter);
  await page.getByRole("button", { name: "View suggestion" }).click();
  try {
    await page.waitForFunction(() => {
      const element = document.getElementById("vision-comment-comment-1");
      if (!element) return false;
      const box = element.getBoundingClientRect();
      return box.top >= 0 && box.top < window.innerHeight - 80;
    });
  } catch {
    problems.push(theme + " suggestion link did not scroll into view");
  }
  await page.screenshot({ path: `${out}/${theme}-390.png` });
  await page.getByRole("link", { name: "View feedback" }).scrollIntoViewIfNeeded();
  const feedbackClear = await page.getByRole("link", { name: "View feedback" }).evaluate(element => {
    const box = element.getBoundingClientRect();
    const nav = document.querySelector(".mobile-bottom-nav");
    const navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight;
    return box.bottom <= navTop - 4;
  });
  if (!feedbackClear) problems.push(theme + " feedback link sits under the navigation");
  await page.close();
}
await browser.close();
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Vision history screenshots saved.");

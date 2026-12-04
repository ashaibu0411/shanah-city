import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

const base = "http://127.0.0.1:3068";
const manifest = JSON.parse(
  await readFile(path.join(process.cwd(), ".tmp-marriage-v6", "manifest.json"), "utf8"),
);
const out = path.join("docs", "marriage-reading-v6", "screenshots");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const problems = [];

async function open(role, route, width, theme) {
  const page = await browser.newPage({ viewport: { width, height: width >= 768 ? 900 : 844 } });
  page.on("pageerror", (error) => problems.push(`${route} ${error.message}`));
  await page.addInitScript((value) => {
    localStorage.setItem("shanah-app-theme", value);
    document.documentElement.classList.toggle("dark", value === "dark");
  }, theme);
  await page.context().addCookies([{ name: "shanah_session", value: manifest.users[role].token, url: base }]);
  await page.goto(`${base}${route}`, { waitUntil: "networkidle", timeout: 60000 });
  await page.evaluate((value) => document.documentElement.classList.toggle("dark", value === "dark"), theme);
  return page;
}

const preview = await open("counselor", "/marriage/reading-preview", 390, "light");
await preview.waitForSelector("#marriage-session-select");
const optionCount = await preview.locator("#marriage-session-select option").count();
if (optionCount !== 8) problems.push(`preview options ${optionCount}`);
const selectText = await preview.locator("#marriage-session-select").innerText();
if (!selectText.includes("Foundations of Marriage")) problems.push("missing session title");
await preview.screenshot({ path: path.join(out, "session-selector-light-390.png") });
await preview.locator("#marriage-session-select").selectOption({ index: 7 });
const selected = await preview.locator("#marriage-session-select").inputValue();
if (!selected.includes("session-8") && !selected.includes("8")) {
  const label = await preview.locator("#marriage-session-select option:checked").innerText();
  if (!/8\./.test(label)) problems.push(`session 8 not selected: ${label}`);
}
await preview.getByRole("button", { name: "Previous" }).click();
await preview.screenshot({ path: path.join(out, "session-selector-previous-light-390.png") });
const scripture = preview.locator("button.marriage-scripture-link").first();
await scripture.scrollIntoViewIfNeeded();
const scriptureLabel = await scripture.innerText();
if (!scriptureLabel.trim()) problems.push("scripture control has no reference");
await scripture.click();
await preview.waitForSelector("dialog[open], dialog", { timeout: 8000 });
await preview.screenshot({ path: path.join(out, "scripture-reader-light-390.png") });
await preview.screenshot({ path: path.join(out, "teaching-light-390.png"), fullPage: false });
await preview.close();

const journey = await open("counselor", `/marriage/counselor/journey/${manifest.journeyId}`, 390, "light");
await journey.locator("#premarital-program").scrollIntoViewIfNeeded();
await journey.waitForSelector("#marriage-session-select");
const journeyOptions = await journey.locator("#marriage-session-select option").count();
if (journeyOptions !== 8) problems.push(`journey options ${journeyOptions}`);
const sections = await journey.locator(".marriage-c3m-journey-nav a").count();
const hidden = await journey.locator(".marriage-c3m-journey-nav").evaluate((nav) => nav.scrollWidth > nav.clientWidth + 1);
if (hidden) problems.push("journey section nav still scrolls horizontally");
if (sections < 5) problems.push(`journey sections ${sections}`);
await journey.screenshot({ path: path.join(out, "journey-program-light-390.png") });
await journey.close();

const compare = await open("partnerA", `/marriage/module/${manifest.moduleId}/compare`, 390, "light");
await compare.waitForTimeout(1000);
const compareText = await compare.locator("body").innerText();
if (/not available yet/i.test(compareText)) problems.push("comparison still locked");
await compare.screenshot({ path: path.join(out, "compare-ready-light-390.png") });
const widths = await compare.evaluate(() => {
  const main = document.querySelector(".app-main");
  const column = document.querySelector(".directory-page");
  return {
    main: main ? Math.round(main.getBoundingClientRect().width) : null,
    column: column ? Math.round(column.getBoundingClientRect().width) : null,
    gutter: main ? Math.round(parseFloat(getComputedStyle(main).paddingLeft)) : null,
  };
});
await compare.close();

const desktop = await open("counselor", "/marriage/counselor", 1440, "dark");
const desktopWidths = await desktop.evaluate(() => {
  const main = document.querySelector(".app-main");
  const column = document.querySelector(".directory-page");
  return {
    main: main ? Math.round(main.getBoundingClientRect().width) : null,
    column: column ? Math.round(column.getBoundingClientRect().width) : null,
  };
});
await desktop.screenshot({ path: path.join(out, "command-dark-1440.png") });
await desktop.close();

await browser.close();
console.log(JSON.stringify({ problems, widths, desktopWidths }, null, 2));
if (problems.length) process.exit(1);

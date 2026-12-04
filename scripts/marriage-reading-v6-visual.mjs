import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const base = process.env.MARRIAGE_V6_BASE || "http://127.0.0.1:3068";
const manifest = JSON.parse(
  await readFile(path.join(process.cwd(), ".tmp-marriage-v6", "manifest.json"), "utf8"),
);
const out = path.join("docs", "marriage-reading-v6", "screenshots");
await mkdir(out, { recursive: true });

const widths = [360, 390, 430, 768, 1440];
const themes = ["light", "dark"];
const journey = manifest.journeyId;
const moduleId = manifest.moduleId;

const routes = [
  { role: "partnerA", name: "hub", path: "/marriage" },
  { role: "partnerA", name: "about", path: "/marriage/about" },
  { role: "partnerA", name: "consent", path: "/marriage/consent" },
  { role: "partnerA", name: "journal", path: "/marriage/journal" },
  { role: "partnerA", name: "homework", path: "/marriage/homework" },
  { role: "partnerA", name: "feedback", path: "/marriage/feedback" },
  { role: "partnerA", name: "learn", path: "/marriage/learn" },
  { role: "partnerA", name: "module", path: `/marriage/module/${moduleId}` },
  { role: "partnerA", name: "module-review", path: `/marriage/module/${moduleId}/review` },
  { role: "partnerA", name: "module-submit", path: `/marriage/module/${moduleId}/submit` },
  { role: "partnerA", name: "module-discuss", path: `/marriage/module/${moduleId}/discuss` },
  { role: "partnerB", name: "compare", path: `/marriage/module/${moduleId}/compare` },
  { role: "counselor", name: "command", path: "/marriage/counselor" },
  { role: "counselor", name: "journey", path: `/marriage/counselor/journey/${journey}` },
  { role: "counselor", name: "homework-manager", path: `/marriage/counselor/journey/${journey}/homework` },
  { role: "counselor", name: "session-review", path: `/marriage/counselor/review/${journey}/session-1-foundations` },
  { role: "pastor", name: "pastor-hub", path: "/marriage" },
  { role: "pastor", name: "curriculum", path: "/marriage/admin/curriculum" },
  { role: "pastor", name: "certificates", path: "/marriage/admin/certificate-settings" },
  { role: "pastor", name: "deletion-requests", path: "/marriage/admin/deletion-requests" },
  { role: "coordinator", name: "assignments", path: "/marriage/admin/counselor-assignments" },
  { role: "partnerA", name: "reading-preview", path: "/marriage/reading-preview" },
  { role: "partnerA", name: "devotionals", path: "/couples/marriage/devotionals" },
];

const browser = await chromium.launch({ channel: "chrome", headless: true });
const problems = [];
const inspected = [];

for (const route of routes) {
  for (const theme of themes) {
    for (const width of widths) {
      const page = await browser.newPage({ viewport: { width, height: width >= 768 ? 900 : 844 } });
      await page.addInitScript((value) => {
        localStorage.setItem("shanah-app-theme", value);
        document.documentElement.classList.toggle("dark", value === "dark");
      }, theme);
      const token = manifest.users[route.role].token;
      await page.context().addCookies([
        { name: "shanah_session", value: token, url: base },
      ]);
      const response = await page.goto(`${base}${route.path}`, { waitUntil: "networkidle", timeout: 60000 });
      await page.waitForFunction(() => (document.body.innerText || "").trim().length > 40, { timeout: 15000 }).catch(() => {});
      await page.evaluate((value) => {
        document.documentElement.classList.toggle("dark", value === "dark");
      }, theme);
      const status = response?.status() ?? 0;
      const metrics = await page.evaluate(() => {
        const main = document.querySelector(".app-main");
        const reading = document.querySelector(".reading-page");
        const dashboard = document.querySelector(".directory-page");
        const body = document.body;
        const overflow = body.scrollWidth - body.clientWidth;
        const column = reading || dashboard;
        const columnWidth = column ? Math.round(column.getBoundingClientRect().width) : null;
        const nestedPad = column
          ? Math.round(parseFloat(getComputedStyle(column).paddingLeft))
          : null;
        return {
          overflow,
          columnWidth,
          nestedPad,
          text: (body.innerText || "").slice(0, 240),
          signedIn: !/Sign in to start/.test(body.innerText || ""),
        };
      });
      const key = `${route.name}-${theme}-${width}`;
      if (status >= 400) problems.push(`${key} status ${status}`);
      if (metrics.overflow > 1) problems.push(`${key} horizontal overflow ${metrics.overflow}`);
      if (route.path.startsWith("/marriage") && metrics.nestedPad !== 0 && metrics.columnWidth) {
        problems.push(`${key} nested padding ${metrics.nestedPad}`);
      }
      if (["hub", "command", "journey", "module", "assignments"].includes(route.name) && !metrics.signedIn) {
        problems.push(`${key} rendered signed out`);
      }
      if (width === 390 && theme === "light") {
        await page.screenshot({ path: path.join(out, `${route.name}-light-390.png`) });
      }
      if (width === 390 && theme === "dark") {
        await page.screenshot({ path: path.join(out, `${route.name}-dark-390.png`) });
      }
      if (route.name === "reading-preview" || route.name === "journey" || route.name === "hub") {
        await page.screenshot({ path: path.join(out, `${key}.png`) });
      }
      inspected.push({ route: route.path, role: route.role, theme, width, status, ...metrics, text: undefined });
      await page.close();
    }
  }
}

await writeFile(
  path.join("docs", "marriage-reading-v6", "inspection.json"),
  JSON.stringify({ inspected, problems }, null, 2),
);
await browser.close();
if (problems.length) {
  console.error(problems.slice(0, 40).join("\n"));
  console.error(`problems ${problems.length}`);
  process.exit(1);
}
console.log(`inspected ${inspected.length} views`);

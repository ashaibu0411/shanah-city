import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const base = process.env.MARRIAGE_V7_BASE || "http://127.0.0.1:3069";
const manifest = JSON.parse(
  await readFile(path.join(process.cwd(), ".tmp-marriage-v7", "manifest.json"), "utf8"),
);
const out = path.join("docs", "marriage-guided-v7", "screenshots");
await mkdir(out, { recursive: true });

const widths = [360, 390, 430, 768, 1440];
const themes = ["light", "dark"];
const routes = [
  { role: "counselor", name: "tasks", path: "/marriage/counselor" },
  {
    role: "counselor",
    name: "review",
    path: `/marriage/counselor/review/${manifest.readyJourneyId}/${manifest.sessionKey}`,
  },
  { role: "alex", name: "couple", path: "/marriage" },
];

const browser = await chromium.launch({ channel: "chrome", headless: true });
const problems = [];
const inspected = [];

for (const route of routes) {
  for (const theme of themes) {
    for (const width of widths) {
      const page = await browser.newPage({ viewport: { width, height: width >= 768 ? 900 : 844 } });
      await page.addInitScript((value) => {
        try {
          localStorage.setItem("shanah-app-theme", value);
          document.documentElement?.classList.toggle("dark", value === "dark");
        } catch {
          /* theme is applied again after navigation */
        }
      }, theme);
      await page.context().addCookies([
        { name: "shanah_session", value: manifest.users[route.role].token, url: base },
      ]);
      const response = await page.goto(`${base}${route.path}`, { waitUntil: "domcontentloaded", timeout: 60000 });
      const expected =
        route.name === "tasks"
          ? "Assessments awaiting review"
          : route.name === "review"
            ? "Side-by-side answers stay hidden"
            : "What to do next";
      await page.getByText(expected, { exact: false }).first().waitFor({ timeout: 20000 });
      if (route.name === "couple") {
        await page.locator("#couple-next-step").scrollIntoViewIfNeeded();
      }
      await page.evaluate((value) => {
        document.documentElement.classList.toggle("dark", value === "dark");
      }, theme);
      const status = response?.status() ?? 0;
      const metrics = await page.evaluate((privateAnswer) => {
        const reading = document.querySelector(".reading-page");
        const dashboard = document.querySelector(".directory-page");
        const column = reading || dashboard;
        const text = document.body.innerText || "";
        return {
          overflow: document.body.scrollWidth - document.body.clientWidth,
          columnWidth: column ? Math.round(column.getBoundingClientRect().width) : null,
          nestedPad: column ? Math.round(parseFloat(getComputedStyle(column).paddingLeft)) : null,
          signedIn: !/Sign in to start/.test(text),
          leakedAnswer: text.includes(privateAnswer),
          hasTasks: text.includes("Your counseling tasks"),
          hasReview: text.includes("Answers and comparison"),
          hasNext: text.includes("What to do next"),
          text: text.slice(0, 240),
        };
      }, manifest.privateAnswer);
      const key = `${route.name}-${theme}-${width}`;
      if (status >= 400) problems.push(`${key} status ${status}`);
      if (metrics.overflow > 1) problems.push(`${key} horizontal overflow ${metrics.overflow}`);
      if (metrics.nestedPad !== 0 && metrics.columnWidth) problems.push(`${key} nested padding ${metrics.nestedPad}`);
      if (!metrics.signedIn) problems.push(`${key} rendered signed out`);
      if (metrics.leakedAnswer) problems.push(`${key} showed a private answer`);
      if (route.name === "tasks" && !metrics.hasTasks) problems.push(`${key} missing task heading`);
      if (route.name === "review" && !metrics.hasReview) problems.push(`${key} missing review workspace`);
      if (route.name === "couple" && !metrics.hasNext) problems.push(`${key} missing couple next step`);
      if ((width === 390 || width === 1440) && (theme === "light" || theme === "dark")) {
        await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((node) => node.remove()));
        await page.screenshot({ path: path.join(out, `${key}.png`) });
      }
      inspected.push({ route: route.path, role: route.role, theme, width, status, overflow: metrics.overflow, columnWidth: metrics.columnWidth, nestedPad: metrics.nestedPad });
      await page.close();
    }
  }
}

async function denied(role) {
  const response = await fetch(
    `${base}/api/marriage/counselor/self-paced?journeyId=${encodeURIComponent(manifest.readyJourneyId)}&sessionKey=${encodeURIComponent(manifest.sessionKey)}`,
    { headers: { cookie: `shanah_session=${manifest.users[role].token}` } },
  );
  const body = await response.text();
  if (response.ok || body.includes(manifest.privateAnswer)) {
    problems.push(`${role} reached confidential review (${response.status})`);
  }
  return { role, status: response.status };
}

const access = [await denied("coordinator"), await denied("outsider"), await denied("alex")];

await writeFile(
  path.join("docs", "marriage-guided-v7", "inspection.json"),
  JSON.stringify({ inspected, access, problems }, null, 2),
);
await browser.close();
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`inspected ${inspected.length} views`);
console.log(JSON.stringify(access));

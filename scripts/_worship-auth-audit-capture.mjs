/**
 * Capture redacted worship audit screenshots with authorized staging QA sessions.
 * Does not print secrets. Output under docs/shanah-worship-redesign/screenshots/live/
 *
 * Requires: VERCEL_AUTOMATION_BYPASS_SECRET in shanah-city .env.local
 * and data/staging-qa-session-cookies.json
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const cityRoot = "C:\\Users\\zaqno\\Projects\\shanah-city";
const wtRoot = "C:\\Users\\zaqno\\Projects\\shanah-wt-worship-audit";
const require = createRequire(path.join(cityRoot, "package.json"));
const dotenv = require("dotenv");
dotenv.config({ path: path.join(cityRoot, ".env.local") });

const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
const base = (process.env.STAGING_BASE_URL?.trim() || "https://shanah-city-staging.vercel.app").replace(/\/$/, "");
const cookieFile = path.join(cityRoot, "data/staging-qa-session-cookies.json");

if (!bypass) {
  console.error("Missing VERCEL_AUTOMATION_BYPASS_SECRET");
  process.exit(1);
}
if (!fs.existsSync(cookieFile)) {
  console.error("Missing staging QA cookies file");
  process.exit(1);
}

const { chromium } = require("playwright");
void pathToFileURL;

const sessions = JSON.parse(fs.readFileSync(cookieFile, "utf8")).sessions;
const outDir = path.join(wtRoot, "docs/shanah-worship-redesign/screenshots/live");
fs.mkdirSync(outDir, { recursive: true });

const routes = [
  { id: "home", path: "/groups/group-choir" },
  { id: "setlists", path: "/groups/group-choir/setlists" },
  { id: "schedule", path: "/groups/group-choir/my-schedule" },
  { id: "connect", path: "/groups/group-choir/connect" },
  { id: "planner", path: "/worship" },
];

const viewports = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];

function redact(page) {
  return page.addStyleTag({
    content: `
      img, video { filter: blur(8px) !important; }
      [data-testid*="avatar"], .avatar, img[alt*="photo" i] { visibility: hidden !important; }
    `,
  });
}

const report = [];

const browser = await chromium.launch({ headless: true });
try {
  for (const key of ["assignAdmin", "followUpLeader"]) {
    const entry = sessions.find((s) => s.key === key);
    if (!entry?.cookie) continue;
    const cookieVal = entry.cookie.includes("=") ? entry.cookie.split("=").slice(1).join("=") : entry.cookie;

    for (const vp of viewports) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        colorScheme: "light",
      });
      await context.addCookies([
        {
          name: "shanah_session",
          value: cookieVal,
          domain: new URL(base).hostname,
          path: "/",
          httpOnly: true,
          secure: true,
          sameSite: "Lax",
        },
      ]);
      const page = await context.newPage();
      // Deployment protection bypass via header + query
      await page.setExtraHTTPHeaders({
        "x-vercel-protection-bypass": bypass,
        "x-vercel-set-bypass-cookie": "true",
      });

      for (const route of routes) {
        const url = `${base}${route.path}?x-vercel-protection-bypass=${encodeURIComponent(bypass)}`;
        const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }).catch((e) => ({ ok: () => false, status: () => 0, _err: e.message }));
        const status = typeof res?.status === "function" ? res.status() : 0;
        await page.waitForTimeout(1500);
        await redact(page).catch(() => {});
        const file = `${key}-${route.id}-${vp.name}-light.png`;
        if (status >= 200 && status < 400) {
          await page.screenshot({ path: path.join(outDir, file), fullPage: true });
        }
        const title = await page.title().catch(() => "");
        const bodyText = await page.locator("body").innerText().catch(() => "");
        const looksDenied = /sign in|not a member|access denied|unauthorized/i.test(bodyText.slice(0, 500));
        report.push({
          key,
          email: entry.email,
          route: route.id,
          viewport: vp.name,
          status,
          title: title.slice(0, 80),
          looksDenied,
          file: status >= 200 && status < 400 ? file : null,
        });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(outDir, "CAPTURE_REPORT.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ outDir: "docs/shanah-worship-redesign/screenshots/live", captures: report.length, ok: report.filter((r) => r.file).length }, null, 2));

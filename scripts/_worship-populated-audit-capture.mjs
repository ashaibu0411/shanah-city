/**
 * Capture populated Shanah Worship audit screenshots for staging QA roles.
 * Uses data/staging-worship-qa-sessions.json (gitignored cookies).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const cityRoot = "C:\\Users\\zaqno\\Projects\\shanah-city";
const wtRoot = "C:\\Users\\zaqno\\Projects\\shanah-wt-worship-audit";
const require = createRequire(path.join(cityRoot, "package.json"));
const dotenv = require("dotenv");
const { chromium } = require("playwright");

dotenv.config({ path: path.join(cityRoot, ".env.local") });
dotenv.config({ path: path.join(cityRoot, ".env.staging-database.local") });

const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
const base = (process.env.STAGING_BASE_URL?.trim() || "https://shanah-city-staging.vercel.app").replace(/\/$/, "");
if (!bypass) {
  console.error("Missing VERCEL_AUTOMATION_BYPASS_SECRET");
  process.exit(1);
}

const sessionFile = path.join(cityRoot, "data/staging-worship-qa-sessions.json");
if (!fs.existsSync(sessionFile)) {
  console.error("Missing staging-worship-qa-sessions.json — run provision first");
  process.exit(1);
}
const { sessions } = JSON.parse(fs.readFileSync(sessionFile, "utf8"));

const outDir = path.join(wtRoot, "docs/shanah-worship-redesign/screenshots/populated");
fs.mkdirSync(outDir, { recursive: true });

const roles = [
  { key: "worshipMember", label: "member" },
  { key: "worshipInstrumentalist", label: "instrumentalist" },
  { key: "worshipLeader", label: "leader" },
  { key: "worshipPastor", label: "pastor" },
  { key: "worshipOutsider", label: "outsider" },
];

const routes = [
  { id: "home", path: "/groups/group-choir" },
  { id: "setlists", path: "/groups/group-choir/setlists" },
  { id: "recordings", path: "/groups/group-choir/rehearsal/recordings" },
  { id: "rehearsal", path: "/groups/group-choir/rehearsal" },
  { id: "schedule", path: "/groups/group-choir/my-schedule" },
  { id: "connect", path: "/groups/group-choir/connect" },
  { id: "planner", path: "/worship" },
];

const viewports = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];

function signals(text) {
  const t = text.slice(0, 8000);
  return {
    hasAssignment: /Saturday Prayer|Way Maker|Your part|Alto|assignment/i.test(t),
    hasSetlist: /Open the Eyes|Way Maker|Goodness of God|Great Are You|setlist/i.test(t),
    hasRecording: /Way Maker|Alto stem|Full mix|recording/i.test(t),
    hasRehearsal: /rehearsal|Thursday|Dec 18|6:30/i.test(t),
    hasPreparation: /Preparation|Listen|checklist/i.test(t),
    joinGate: /Before you serve|Sign in to join|Ask your leader/i.test(t),
    denied: /access denied|not authorized|unauthorized/i.test(t),
    sampleAnnouncement: /sample|Choir rehearsal this Saturday/i.test(t),
  };
}

const report = [];
const browser = await chromium.launch({ headless: true });

try {
  for (const role of roles) {
    const entry = sessions.find((s) => s.key === role.key);
    if (!entry?.cookie) {
      report.push({ role: role.label, error: "missing session" });
      continue;
    }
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
      await page.setExtraHTTPHeaders({
        "x-vercel-protection-bypass": bypass,
        "x-vercel-set-bypass-cookie": "true",
      });

      for (const route of routes) {
        // Skip planner for outsider/member if we want — still capture for auth matrix
        const url = `${base}${route.path}?x-vercel-protection-bypass=${encodeURIComponent(bypass)}`;
        let status = 0;
        try {
          const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
          status = res?.status() ?? 0;
        } catch (e) {
          report.push({
            role: role.label,
            route: route.id,
            viewport: vp.name,
            status: 0,
            error: String(e.message || e).slice(0, 120),
          });
          continue;
        }
        await page.waitForTimeout(2500);
        await page
          .waitForFunction(
            () => !/Loading (worship home|setlists|team conversation)/i.test(document.body?.innerText || ""),
            { timeout: 20000 },
          )
          .catch(() => {});
        await page.waitForTimeout(800);
        await page.addStyleTag({
          content: `img, video { filter: blur(10px) !important; }`,
        }).catch(() => {});

        const bodyText = await page.locator("body").innerText().catch(() => "");
        const sig = signals(bodyText);
        const file = `${role.label}-${route.id}-${vp.name}-light.png`;
        if (status >= 200 && status < 500) {
          await page.screenshot({ path: path.join(outDir, file), fullPage: true });
        }
        report.push({
          role: role.label,
          email: entry.email,
          route: route.id,
          viewport: vp.name,
          status,
          file: status >= 200 && status < 500 ? file : null,
          ...sig,
        });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(outDir, "POPULATED_CAPTURE_REPORT.json"), JSON.stringify(report, null, 2));
const summary = {
  captures: report.filter((r) => r.file).length,
  memberHomePopulated: report.some((r) => r.role === "member" && r.route === "home" && r.hasAssignment),
  outsiderBlocked: report.some((r) => r.role === "outsider" && r.route === "home" && (r.joinGate || !r.hasAssignment)),
  leaderSetlist: report.some((r) => r.role === "leader" && r.route === "setlists" && r.hasSetlist),
};
console.log(JSON.stringify(summary, null, 2));

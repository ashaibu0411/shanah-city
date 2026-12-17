/**
 * Staging acceptance for Kids Q1 curriculum workflow.
 * Uses synthetic QA sessions from data/staging-qa-session-cookies.json.
 */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import dotenv from "dotenv";
import { chromium } from "playwright";

dotenv.config({ path: ".env.local", override: false });

const BASE = process.env.STAGING_BASE_URL ?? "https://shanah-city-staging-git-feature-00531b-zaqnombre-9816s-projects.vercel.app";
const SESSION_FILE = path.join(process.cwd(), "data", "staging-qa-session-cookies.json");
const OUT_DIR = path.join(process.cwd(), "docs", "kids-curriculum-q1", "staging-screenshots");
const BYPASS = process.env.STAGING_PUBLIC_WEBSITE_PREVIEW?.trim() || "";

const ROOM = "nursery";
const WEEK = "week-01";

function readSessions() {
  const json = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8"));
  const byKey = new Map((json.sessions ?? []).map((entry) => [entry.key, entry.cookie]));
  const leader = byKey.get("followUpLeader");
  const teacher = byKey.get("followUpWorker");
  if (!leader || !teacher) throw new Error("Missing followUpLeader/followUpWorker sessions.");
  const normalize = (raw) => (raw.includes("=") ? raw : `shanah_session=${raw}`);
  return {
    leader: normalize(leader),
    teacher: normalize(teacher),
  };
}

async function api(pathname, cookie, init = {}) {
  const url = new URL(pathname, BASE);
  if (BYPASS) {
    url.searchParams.set("x-vercel-protection-bypass", BYPASS);
    url.searchParams.set("x-vercel-set-bypass-cookie", "true");
  }
  const headers = {
    "content-type": "application/json",
    cookie,
    ...(BYPASS
      ? {
          "x-vercel-protection-bypass": BYPASS,
          "x-vercel-set-bypass-cookie": "true",
        }
      : {}),
    ...(init.headers ?? {}),
  };
  return fetch(url, { ...init, headers });
}

async function jsonApi(pathname, cookie, init = {}) {
  const response = await api(pathname, cookie, init);
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

async function verifyApiFlows(cookieLeader, cookieTeacher) {
  const report = { checks: [] };
  const push = (name, pass, detail) => report.checks.push({ name, pass, detail });

  const teacherAuth = await jsonApi("/api/auth", cookieTeacher);
  push("teacher-authenticated", teacherAuth.response.ok, `status=${teacherAuth.response.status}`);
  assert.equal(teacherAuth.response.status, 200);

  const leaderAuth = await jsonApi("/api/auth", cookieLeader);
  push("leader-authenticated", leaderAuth.response.ok, `status=${leaderAuth.response.status}`);
  assert.equal(leaderAuth.response.status, 200);

  const teacherQuarter = await jsonApi("/api/kids/ministry?curriculumQuarter=1", cookieTeacher);
  push("teacher-quarter-visible", teacherQuarter.response.ok, `status=${teacherQuarter.response.status}`);
  assert.equal(teacherQuarter.response.status, 200);

  const leaderQuarter = await jsonApi("/api/kids/ministry?curriculumQuarter=1", cookieLeader);
  push("leader-quarter-visible", leaderQuarter.response.ok, `status=${leaderQuarter.response.status}`);
  assert.equal(leaderQuarter.response.status, 200);

  const teacherDenied = await jsonApi("/api/kids/ministry", cookieTeacher, {
    method: "POST",
    body: JSON.stringify({
      action: "set-curriculum-status",
      week: WEEK,
      room: ROOM,
      status: "approved",
    }),
  });
  push("teacher-cannot-approve", teacherDenied.response.status === 403, `status=${teacherDenied.response.status}`);
  assert.equal(teacherDenied.response.status, 403);

  const leaderFeedback = await jsonApi("/api/kids/ministry", cookieLeader, {
    method: "POST",
    body: JSON.stringify({
      action: "save-curriculum-feedback",
      week: WEEK,
      room: ROOM,
      category: "script",
      message: "Staging QA: script clarity and pacing reviewed for volunteer readability.",
    }),
  });
  push("leader-can-save-feedback", leaderFeedback.response.ok, `status=${leaderFeedback.response.status}`);
  assert.equal(leaderFeedback.response.status, 200);

  const approve = await jsonApi("/api/kids/ministry", cookieLeader, {
    method: "POST",
    body: JSON.stringify({
      action: "set-curriculum-status",
      week: WEEK,
      room: ROOM,
      status: "approved",
    }),
  });
  push("leader-can-approve", approve.response.ok, `status=${approve.response.status}`);
  assert.equal(approve.response.status, 200);

  const publish = await jsonApi("/api/kids/ministry", cookieLeader, {
    method: "POST",
    body: JSON.stringify({
      action: "set-curriculum-status",
      week: WEEK,
      room: ROOM,
      status: "published",
    }),
  });
  push("leader-can-publish", publish.response.ok, `status=${publish.response.status}`);
  assert.equal(publish.response.status, 200);

  const after = await jsonApi("/api/kids/ministry?curriculumQuarter=1", cookieLeader);
  const state = (after.body.reviewStates ?? []).find((row) => row.weekIndex === 0 && row.roomIndex === 0);
  const feedback = (after.body.feedback ?? []).find((row) => row.weekIndex === 0 && row.roomIndex === 0);
  push("audit-state-persisted", Boolean(state?.approvedBy && state?.publishedBy), JSON.stringify(state ?? {}));
  push("feedback-persisted", Boolean(feedback?.createdBy), JSON.stringify(feedback ?? {}));
  assert.ok(state?.approvedBy && state?.publishedBy);
  assert.ok(feedback?.createdBy);

  return report;
}

async function captureScreenshots(cookieByRole) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const widths = [375, 390, 430];
  const themes = ["light", "dark"];
  try {
    for (const [role, cookie] of Object.entries(cookieByRole)) {
      for (const theme of themes) {
        for (const width of widths) {
          const context = await browser.newContext({
            baseURL: BASE,
            viewport: { width, height: 844 },
            colorScheme: theme,
            extraHTTPHeaders: BYPASS
              ? {
                  "x-vercel-protection-bypass": BYPASS,
                  "x-vercel-set-bypass-cookie": "true",
                }
              : undefined,
          });
          await context.addCookies([
            {
              name: "shanah_session",
              value: cookie.replace("shanah_session=", ""),
              domain: new URL(BASE).hostname,
              path: "/",
              httpOnly: true,
              secure: true,
              sameSite: "Lax",
            },
          ]);
          const page = await context.newPage();
          const visit = BYPASS
            ? `/kids-ministry?x-vercel-protection-bypass=${encodeURIComponent(BYPASS)}&x-vercel-set-bypass-cookie=true`
            : "/kids-ministry";
          await page.goto(visit, { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(1200);
          const tab = page.getByRole("button", { name: /curriculum/i }).first();
          if (await tab.isVisible().catch(() => false)) {
            await tab.click();
            await page.waitForTimeout(500);
          }
          const out = path.join(OUT_DIR, `kids-${role}-${theme}-${width}.png`);
          await page.screenshot({ path: out, fullPage: false });
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}

async function main() {
  const sessions = readSessions();
  const apiReport = await verifyApiFlows(sessions.leader, sessions.teacher);
  await captureScreenshots({ leader: sessions.leader, teacher: sessions.teacher });
  const report = {
    baseUrl: BASE,
    generatedAt: new Date().toISOString(),
    apiReport,
    screenshotsDir: path.relative(process.cwd(), OUT_DIR),
  };
  const out = path.join(process.cwd(), "docs", "kids-curriculum-q1", "staging-verification-report.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`PASS: Kids staging verification complete. Report: ${path.relative(process.cwd(), out)}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});


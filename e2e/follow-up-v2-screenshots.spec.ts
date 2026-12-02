import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {
  applyStagingSessionCookie,
  loadStagingQaCookieFile,
  refreshStagingSession,
} from "./helpers/staging-session";

type LocalQaSessions = {
  leader?: { token?: string };
  worker?: { token?: string };
};

function loadLocalQaSessions(): LocalQaSessions | null {
  const file = path.join(process.cwd(), "data/follow-up-v2-qa-sessions.json");
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8")) as LocalQaSessions;
}

async function applyTokenCookie(
  context: import("@playwright/test").BrowserContext,
  baseURL: string,
  token: string,
) {
  const hostname = new URL(baseURL).hostname;
  await context.addCookies([
    {
      name: "shanah_session",
      value: token,
      domain: hostname,
      path: "/",
      httpOnly: true,
      secure: baseURL.startsWith("https"),
      sameSite: "Lax",
    },
  ]);
}

const artifactDir = path.join(process.cwd(), "docs/follow-up-v2-screenshots");
const TEST_GUEST_ID = "guest-1795454023855-zev04";

const ROUTES = {
  leaderOverview: "/follow-up",
  adminOverview: "/admin/guests",
  directory: "/follow-up/guests",
  adminDirectory: "/admin/guests/directory",
  guestProfile: `/follow-up/guests/${TEST_GUEST_ID}`,
  assignments: "/follow-up/assignments",
  callbacks: "/follow-up/callbacks",
  reports: "/follow-up/reports",
  team: "/follow-up/team",
} as const;

async function ensureAuthed(
  page: import("@playwright/test").Page,
  request: import("@playwright/test").APIRequestContext,
  baseURL: string,
  context: import("@playwright/test").BrowserContext,
  role: "leader" | "worker",
) {
  const local = loadLocalQaSessions();
  const localToken = role === "leader" ? local?.leader?.token : local?.worker?.token;
  if (localToken) {
    await applyTokenCookie(context, baseURL, localToken);
  } else {
    const sessionKey = role === "leader" ? "assignAdmin" : "seniorPastor";
    expect(await applyStagingSessionCookie(context, baseURL, sessionKey)).toBeTruthy();
    let me = await request.get(`${baseURL}/api/auth`, {
      headers: { cookie: (await context.cookies()).map((c) => `${c.name}=${c.value}`).join("; ") },
    });
    if (me.status() === 401) {
      const parsed = loadStagingQaCookieFile();
      const token = await refreshStagingSession(request, baseURL, sessionKey, parsed);
      if (token) {
        await context.clearCookies();
        await applyTokenCookie(context, baseURL, token);
      }
      me = await request.get(`${baseURL}/api/auth`);
    }
    expect(me.ok(), `session ${sessionKey} must authenticate`).toBeTruthy();
  }
  const me = await request.get(`${baseURL}/api/auth`);
  expect(me.ok(), `session ${role} must authenticate`).toBeTruthy();
  await page.goto(ROUTES.leaderOverview, { waitUntil: "domcontentloaded" });
  await expect(page).not.toHaveURL(/sign-in/);
}

async function setTheme(page: import("@playwright/test").Page, theme: "light" | "dark") {
  await page.evaluate((mode) => {
    localStorage.setItem("shanah-theme", mode);
    document.documentElement.dataset.theme = mode;
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, theme);
  await page.waitForTimeout(400);
}

async function gotoRoute(page: import("@playwright/test").Page, route: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.goto(route, { waitUntil: "domcontentloaded", timeout: 45_000 });
      await expect(page).not.toHaveURL(/sign-in/, { timeout: 10_000 });
      return;
    } catch {
      await page.waitForTimeout(800);
    }
  }
  throw new Error(`Failed to open ${route}`);
}

async function capture(
  page: import("@playwright/test").Page,
  slug: string,
  width: number,
  height: number,
  theme: "light" | "dark",
  fullPage = true,
) {
  await page.setViewportSize({ width, height });
  await setTheme(page, theme);
  await page.waitForTimeout(700);
  const file = path.join(artifactDir, `${slug}-${width}x${height}-${theme}.png`);
  await page.screenshot({ path: file, fullPage, timeout: 60_000 });
}

test.describe("Follow Up Ministry V2 screenshots", () => {
  test.beforeAll(() => {
    fs.mkdirSync(artifactDir, { recursive: true });
  });

  test("leader workspace captures", async ({ page, request, context, baseURL }) => {
    test.skip(!baseURL, "PLAYWRIGHT_BASE_URL required");
    await ensureAuthed(page, request, baseURL!, context, "leader");

    for (const theme of ["light", "dark"] as const) {
      await gotoRoute(page, ROUTES.leaderOverview);
      await capture(page, "follow-up-overview-leader", 390, 844, theme);
      await capture(page, "follow-up-overview-leader", 1280, 900, theme, false);

      await gotoRoute(page, ROUTES.directory);
      await capture(page, "follow-up-directory", 390, 844, theme);

      await gotoRoute(page, ROUTES.guestProfile);
      await capture(page, "follow-up-guest-profile", 390, 844, theme);
      await capture(page, "follow-up-guest-profile", 1280, 900, theme, false);

      await gotoRoute(page, ROUTES.assignments);
      await capture(page, "follow-up-assignments", 390, 844, theme);
      const sheetTrigger = page.getByRole("button", { name: /assign|assignment/i }).first();
      if (await sheetTrigger.isVisible().catch(() => false)) {
        await sheetTrigger.click();
        await page.waitForTimeout(600);
        await page.screenshot({
          path: path.join(artifactDir, `follow-up-assignment-sheet-390x844-${theme}.png`),
          fullPage: false,
        });
      }

      await gotoRoute(page, ROUTES.callbacks);
      await capture(page, "follow-up-callbacks", 390, 844, theme);

      await gotoRoute(page, ROUTES.reports);
      await capture(page, "follow-up-reports", 1280, 900, theme, false);
    }
  });

  test("admin mirror captures", async ({ page, request, context, baseURL }) => {
    test.skip(!baseURL, "PLAYWRIGHT_BASE_URL required");
    await ensureAuthed(page, request, baseURL!, context, "leader");
    for (const theme of ["light", "dark"] as const) {
      await gotoRoute(page, ROUTES.adminOverview);
      await capture(page, "admin-guests-overview", 390, 844, theme);
      await capture(page, "admin-guests-overview", 1280, 900, theme, false);

      await gotoRoute(page, ROUTES.adminDirectory);
      await capture(page, "admin-guests-directory", 390, 844, theme);
    }
  });

  test("worker overview (360 + 430)", async ({ page, request, context, baseURL }) => {
    test.skip(!baseURL, "PLAYWRIGHT_BASE_URL required");
    await ensureAuthed(page, request, baseURL!, context, "worker");
    for (const theme of ["light", "dark"] as const) {
      await gotoRoute(page, ROUTES.leaderOverview);
      await capture(page, "follow-up-overview-worker", 360, 800, theme);
      await capture(page, "follow-up-overview-worker", 430, 932, theme);
    }
  });
});
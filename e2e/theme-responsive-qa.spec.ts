import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { auditThemeRoute, probesFor, writeRouteAudit } from "./theme-route-audit";
import { THEME_QA_LEADER } from "../scripts/e2e-theme-qa-setup";
import { visitableThemeRoutes } from "../scripts/theme-qa/inventory";
import { outstandingVisitPaths } from "../scripts/theme-qa/fixtures";

const ARTIFACTS = path.join(process.cwd(), "test-results", "theme-qa");
const scope =
  process.env.THEME_QA_SCOPE === "critical"
    ? "critical"
    : process.env.THEME_QA_SCOPE === "outstanding"
      ? "outstanding"
      : "full";
const outstanding = scope === "outstanding" ? new Set(outstandingVisitPaths()) : null;

function uniqueVisits() {
  const map = new Map<string, ReturnType<typeof visitableThemeRoutes>[number]>();
  for (const route of visitableThemeRoutes()) {
    if (scope === "critical" && !route.critical) continue;
    if (outstanding && !outstanding.has(route.visitPath)) continue;
    if (!map.has(route.visitPath)) map.set(route.visitPath, route);
  }
  return [...map.values()];
}

const bySuite = new Map<string, ReturnType<typeof uniqueVisits>>();
for (const route of uniqueVisits()) {
  const list = bySuite.get(route.suite) ?? [];
  list.push(route);
  bySuite.set(route.suite, list);
}

for (const [suite, routes] of bySuite) {
  test.describe(suite, () => {
    for (const route of routes) {
      test(route.visitPath, async ({ browser }) => {
        test.setTimeout(Math.max(120_000, probesFor(route).length * 130_000));
        const result = await auditThemeRoute(browser, route);
        writeRouteAudit(result);
        const visual = result.status === "failed" ? result.problems : [];
        expect(visual, result.problems.join("\n")).toEqual([]);
      });
    }
  });
}

async function signIn(page: Page) {
  const response = await page.request.post("/api/auth", {
    data: { action: "signin", email: THEME_QA_LEADER.email, password: THEME_QA_LEADER.password },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

test("theme persistence, first paint, forms and the more sheet", async ({ browser, page }) => {
  test.setTimeout(90_000);
  await page.goto("/sign-in", { waitUntil: "domcontentloaded" });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.locator("input[type='email'], input[name='email']").first()).toBeVisible();
  await expect(page.locator("input[type='password']").first()).toBeVisible();
  const signInOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(signInOverflow).toBeLessThanOrEqual(16);

  await page.addInitScript(() => {
    localStorage.setItem("shanah-app-theme", "dark");
    localStorage.setItem("shanah-text-scale", "extraLarge");
  });
  await page.goto("/calendar", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--reading-scale") === "1.25");

  const anonymous = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const plain = await anonymous.newPage();
  await plain.goto("/sign-in", { waitUntil: "domcontentloaded" });
  const firstPaint = await plain.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(firstPaint).toBe("rgb(248, 247, 244)");
  await anonymous.close();

  const darkBoot = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await darkBoot.addInitScript(() => localStorage.setItem("shanah-app-theme", "dark"));
  const booted = await darkBoot.newPage();
  await booted.goto("/calendar", { waitUntil: "domcontentloaded" });
  const bootBackground = await booted.evaluate(() => document.documentElement.style.backgroundColor);
  expect(bootBackground).toBe("rgb(12, 17, 27)");
  await darkBoot.close();

  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/calendar", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Open more navigation options" }).click();
  const sheet = page.locator(".mobile-more-sheet-panel");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Dark" })).toBeVisible();
  await expect(sheet.getByText("Extra large")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "XL" })).toHaveAttribute("aria-pressed", "true");
  const sheetOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sheetOverflow).toBeLessThanOrEqual(16);

  await page.goto("/frontliners", { waitUntil: "domcontentloaded" });
  const menu = page.locator("main select:visible").first();
  if (await menu.count()) {
    const box = await menu.boundingBox();
    expect(box && box.width).toBeLessThanOrEqual(390);
  }
  mkdirSync(path.join(ARTIFACTS, "routes"), { recursive: true });
  writeFileSync(
    path.join(ARTIFACTS, "routes", "persistence.json"),
    JSON.stringify({ suite: "Member application", visitPath: "persistence", route: "persistence", status: "passed", problems: [], durationMs: 0 }),
  );
});

test("dock keeps navy, cream, and gold", async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem("shanah-app-theme", "dark"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/calendar", { waitUntil: "domcontentloaded" });
  const dock = page.locator("nav.app-mobile-bottom-nav");
  mkdirSync(ARTIFACTS, { recursive: true });
  await expect(dock).toBeVisible({ timeout: 20_000 });
  const colors = await dock.evaluate((nav) => {
    const style = getComputedStyle(nav);
    const label = nav.querySelector(".mobile-nav-label");
    const active = nav.querySelector(".mobile-nav-link.is-active .mobile-nav-label");
    return {
      background: style.backgroundColor,
      label: label ? getComputedStyle(label).color : "",
      active: active ? getComputedStyle(active).color : "",
    };
  });
  expect(colors.background).toBe("rgb(16, 38, 74)");
  expect(colors.label).toBe("rgb(244, 239, 228)");
  expect(colors.active).toBe("rgb(201, 166, 107)");
});

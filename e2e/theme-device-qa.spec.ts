import { expect, test } from "@playwright/test";
import { auditThemeRoute, probesFor, writeRouteAudit } from "./theme-route-audit";
import { visitableThemeRoutes } from "../scripts/theme-qa/inventory";

process.env.THEME_QA_DEVICE = "1";

/**
 * Emulated WebKit viewports. These are not physical iPhone, Android, or iPad checks.
 * 390×844 stands in for a phone, 360×800 for a narrower Android phone, and 768×1024 for an iPad.
 */
const DEVICE_PATHS = [
  "/",
  "/give",
  "/calendar",
  "/admin/attendance",
  "/worship/run-sheet?date=2026-12-13&time=10:00",
  "/kids-ministry",
  "/devotions/theme-qa-devotion",
  "/follow-up/guests/theme-qa-guest",
];

const routes = DEVICE_PATHS.map((visitPath) => visitableThemeRoutes().find((route) => route.visitPath === visitPath)).filter(
  (route): route is NonNullable<typeof route> => Boolean(route),
);

test.describe("WebKit device viewports", () => {
  for (const route of routes) {
    test(route.visitPath, async ({ browser }) => {
      test.setTimeout(Math.max(120_000, probesFor(route).length * 90_000));
      const result = await auditThemeRoute(browser, route);
      writeRouteAudit(result);
      const visual = result.status === "failed" ? result.problems : [];
      expect(visual, result.problems.join("\n")).toEqual([]);
    });
  }
});

import assert from "node:assert/strict";
import { THEME_SUITES, listThemeRoutes, skippedThemeRoutes, visitableThemeRoutes, type ThemeAudience } from "./theme-qa/inventory";

const routes = listThemeRoutes();
const audiences = new Set<ThemeAudience>(["public", "member", "ministry", "finance", "leadership", "administrator"]);
for (const audience of audiences) {
  assert.ok(routes.some((route) => route.audience === audience), `inventory includes ${audience}`);
}

const sources = routes.filter((route) => route.source !== "fixture").map((route) => route.source);
assert.equal(new Set(sources).size, sources.length, "each page is listed once");
assert.ok(sources.length > 80, "route inventory covers the app pages");

const required = [
  "/fasting-prayer-2027",
  "/fasting-prayer-2027/day/1",
  "/fasting-prayer-2027/day/2",
  "/covenant",
  "/admin/communications",
  "/follow-up",
  "/marriage",
  "/marriage/homework",
  "/marriage/counselor",
  "/leadership/vision",
  "/admin",
  "/admin/people",
  "/admin/guests",
  "/admin/sermons",
  "/admin/attendance",
  "/admin/reports",
  "/admin/certificates",
  "/admin/prayer-schedule",
  "/kids-ministry",
  "/worship",
  "/worship/run-sheet?date=2026-12-13&time=10:00",
  "/worship/service?date=2026-12-13&time=10:00",
  "/worship/shepherding",
  "/frontliners",
  "/training",
  "/training/handout/member-quick-reference",
  "/finance?sample=1",
  "/profile",
];
const visits = new Set(visitableThemeRoutes().map((route) => route.visitPath));
for (const path of required) {
  assert.ok(visits.has(path), `PR 313 route is visitable: ${path}`);
}

for (const suite of THEME_SUITES) {
  assert.ok(routes.some((route) => route.suite === suite), `inventory includes ${suite}`);
}

assert.ok(visits.has("/worship/service?date=2026-12-13&time=10:00"), "worship service uses a synthetic date");
assert.ok(visits.has("/calendar?view=announcements"), "weekly announcements manager is visitable");
assert.ok(visits.has("/give"), "giving page is visitable");

assert.equal(skippedThemeRoutes().length, 0, "every dynamic route has a synthetic visit");
for (const skipped of skippedThemeRoutes()) {
  assert.ok(skipped.reason, skipped.route);
  assert.match(skipped.route, /\[/);
}

console.log(
  `theme-qa-inventory.test.ts OK routes=${routes.length} visited=${visits.size} skipped=${skippedThemeRoutes().length}`,
);

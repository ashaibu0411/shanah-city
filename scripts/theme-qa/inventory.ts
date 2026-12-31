import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { THEME_FIXTURE_VISITS } from "./fixtures";

export type ThemeAudience =
  | "public"
  | "member"
  | "ministry"
  | "finance"
  | "leadership"
  | "administrator";

export const THEME_SUITES = [
  "Public website",
  "Member application",
  "Bible and Devotions",
  "Calendar and Announcements",
  "Finance and Giving",
  "Shanah Kids",
  "Follow-Up Ministry",
  "Marriage Counseling",
  "Worship Ministry",
  "FrontLiners",
  "Leadership",
  "Administration",
  "Communications Center",
] as const;

export type ThemeSuite = (typeof THEME_SUITES)[number];

export type ThemeRoute = {
  source: string;
  route: string;
  /** URL the browser check opens. Query strings stay off `route`. */
  visitPath: string;
  audience: ThemeAudience;
  suite: ThemeSuite;
  auth: "anonymous" | "leader";
  /** Dynamic pages without a synthetic fixture are inventoried and not opened. */
  visit: boolean;
  reason?: string;
  pr313?: boolean;
  /** Fast pull-request scan. The scheduled scan opens every visitable route. */
  critical?: boolean;
  /** Extra widths, landscape, and reading sizes. */
  representative?: boolean;
};

const APP_DIR = path.join(process.cwd(), "src", "app");

const PUBLIC_EXACT = new Set([
  "/",
  "/featured",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/reset-password",
  "/privacy",
  "/terms",
  "/sms-consent",
  "/guest",
  "/guest/qr",
  "/kids-guest",
  "/kids-guest/qr",
  "/bible/copyright",
  "/give",
  "/give/cancel",
  "/give/return",
  "/give/success",
  "/miracle-wall",
  "/miracle-wall/join",
  "/miracle-wall/submit",
  "/sermons",
  "/live",
  "/shop",
  "/shop/success",
]);

/** Safe, synthetic targets for dynamic routes. No production ids. */
const FIXTURE_VISITS = THEME_FIXTURE_VISITS;

const PR313_VISITS = new Set([
  "/fasting-prayer-2027",
  "/fasting-prayer-2027/day/1",
  "/fasting-prayer-2027/day/2",
  "/covenant",
  "/admin/communications",
  "/follow-up",
  "/follow-up/guests",
  "/follow-up/team",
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
  "/worship/run-sheet",
  "/worship/service",
  "/worship/shepherding",
  "/frontliners",
  "/training",
  "/training/handout/member-quick-reference",
  "/finance?sample=1",
  "/profile",
]);

export const THEME_VIEWPORTS = [
  { name: "320", width: 320, height: 568 },
  { name: "375", width: 375, height: 812 },
  { name: "390", width: 390, height: 844 },
  { name: "430", width: 430, height: 932 },
  { name: "768", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

function walkPages(dir: string, found: string[] = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "api") continue;
      walkPages(full, found);
      continue;
    }
    if (entry === "page.tsx") found.push(full);
  }
  return found;
}

export function routeFromPage(file: string) {
  const rel = path.relative(APP_DIR, path.dirname(file)).split(path.sep).join("/");
  const segments = rel.split("/").filter((segment) => segment && !segment.startsWith("(") && !segment.endsWith(")"));
  const route = `/${segments.filter(Boolean).join("/")}`.replace(/\/$/, "") || "/";
  return route === "" ? "/" : route;
}

export function suiteFor(route: string): ThemeSuite {
  const pathName = route.split("?")[0];
  if (pathName.startsWith("/admin/communications") || pathName.startsWith("/communications")) return "Communications Center";
  if (
    pathName === "/finance" ||
    pathName.startsWith("/finance/") ||
    pathName.startsWith("/give") ||
    pathName.startsWith("/covenant") ||
    pathName.startsWith("/admin/finance") ||
    pathName.startsWith("/admin/giving")
  ) {
    return "Finance and Giving";
  }
  if (pathName.startsWith("/kids")) return "Shanah Kids";
  if (pathName.startsWith("/follow-up")) return "Follow-Up Ministry";
  if (pathName.startsWith("/marriage") || pathName.startsWith("/couples")) return "Marriage Counseling";
  if (pathName.startsWith("/worship")) return "Worship Ministry";
  if (pathName.startsWith("/frontliners")) return "FrontLiners";
  if (pathName.startsWith("/leadership")) return "Leadership";
  if (pathName.startsWith("/admin")) return "Administration";
  if (pathName.startsWith("/bible") || pathName.startsWith("/devotions")) return "Bible and Devotions";
  if (pathName === "/calendar" || pathName.startsWith("/calendar/") || pathName.startsWith("/weekly") || pathName.includes("announcement")) {
    return "Calendar and Announcements";
  }
  if (
    pathName.startsWith("/church-site") ||
    PUBLIC_EXACT.has(pathName) ||
    pathName === "/about" ||
    pathName === "/connect" ||
    pathName === "/campuses" ||
    pathName.startsWith("/sign-") ||
    pathName.startsWith("/forgot") ||
    pathName.startsWith("/reset") ||
    pathName.startsWith("/guest") ||
    pathName.startsWith("/sermons") ||
    pathName.startsWith("/live") ||
    pathName.startsWith("/shop") ||
    pathName.startsWith("/miracle-wall")
  ) {
    return "Public website";
  }
  return "Member application";
}

const CRITICAL_PATHS = new Set([
  "/",
  "/featured",
  "/sign-in",
  "/give",
  "/calendar",
  "/calendar?view=announcements",
  "/admin",
  "/admin/communications",
  "/finance?sample=1",
  "/kids-ministry",
  "/worship",
  "/worship/service?date=2026-12-13&time=10:00",
  "/frontliners",
  "/profile",
  "/follow-up",
  "/marriage",
  "/leadership/vision",
  "/leadership/vision/performance",
  "/bible",
  "/devotions",
]);

export function audienceFor(route: string): ThemeAudience {
  if (route === "/finance" || route.startsWith("/finance/") || route.startsWith("/admin/finance") || route.startsWith("/admin/giving")) {
    return route.startsWith("/admin/") ? "administrator" : "finance";
  }
  if (route === "/admin" || route.startsWith("/admin/")) return "administrator";
  if (route === "/leadership" || route.startsWith("/leadership/")) return "leadership";
  if (
    route.startsWith("/kids") ||
    route.startsWith("/worship") ||
    route.startsWith("/follow-up") ||
    route.startsWith("/marriage") ||
    route.startsWith("/frontliners") ||
    route.startsWith("/training") ||
    route.startsWith("/fasting") ||
    route.startsWith("/groups") ||
    route.startsWith("/ministry")
  ) {
    return "ministry";
  }
  if (route.startsWith("/church-site") || PUBLIC_EXACT.has(route)) return "public";
  return "member";
}

export function listThemeRoutes(): ThemeRoute[] {
  const files = walkPages(APP_DIR);
  const routes = files.map((file) => {
    const route = routeFromPage(file);
    const dynamic = route.includes("[");
    const fixture = FIXTURE_VISITS[route];
    const visitPath =
      route === "/worship/service"
        ? "/worship/service?date=2026-12-13&time=10:00"
        : route === "/worship/run-sheet"
          ? "/worship/run-sheet?date=2026-12-13&time=10:00"
          : fixture ?? route;
    const visit = !dynamic || Boolean(fixture) || route === "/worship/service";
    const auth: ThemeRoute["auth"] =
      audienceFor(route) === "public" && !visitPath.startsWith("/finance") ? "anonymous" : "leader";
    return {
      source: path.relative(process.cwd(), file).split(path.sep).join("/"),
      route,
      visitPath,
      audience: audienceFor(route),
      suite: suiteFor(visitPath),
      auth,
      visit,
      reason: visit ? undefined : "Dynamic route. No synthetic fixture, so it is not opened.",
      pr313: PR313_VISITS.has(visitPath) || PR313_VISITS.has(route),
      critical: CRITICAL_PATHS.has(visitPath),
      representative: CRITICAL_PATHS.has(visitPath),
    } satisfies ThemeRoute;
  });
  routes.push({
    source: "fixture",
    route: "/fasting-prayer-2027/day/[day]",
    visitPath: "/fasting-prayer-2027/day/2",
    audience: "ministry",
    suite: "Member application",
    auth: "leader",
    visit: true,
    pr313: true,
  });
  routes.push({
    source: "fixture",
    route: "/calendar",
    visitPath: "/calendar?view=announcements",
    audience: "member",
    suite: "Calendar and Announcements",
    auth: "leader",
    visit: true,
    critical: true,
    representative: true,
    reason: "Weekly announcements manager on the calendar.",
  });
  const seen = new Set<string>();
  return routes
    .filter((item) => {
      const key = `${item.visitPath}|${item.route}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.visitPath.localeCompare(b.visitPath) || a.route.localeCompare(b.route));
}

export function visitableThemeRoutes() {
  return listThemeRoutes().filter((route) => route.visit);
}

export function skippedThemeRoutes() {
  return listThemeRoutes().filter((route) => !route.visit);
}

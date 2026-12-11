import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { skippedThemeRoutes, visitableThemeRoutes } from "./theme-qa/inventory";

type Row = {
  suite: string;
  visitPath: string;
  route: string;
  status: "passed" | "failed" | "timed_out";
  problems: string[];
  durationMs: number;
};

export default async function themeQaReport() {
  const dir = path.join(process.cwd(), "test-results", "theme-qa", "routes");
  const rows: Row[] = [];
  if (statExists(dir)) {
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".json") || file === "persistence.json") continue;
      try {
        rows.push(JSON.parse(readFileSync(path.join(dir, file), "utf8")) as Row);
      } catch {
        rows.push({ suite: "unknown", visitPath: file, route: file, status: "failed", problems: ["unreadable result"], durationMs: 0 });
      }
    }
  }
  const tested = new Set(rows.map((row) => row.visitPath));
  const scope =
    process.env.THEME_QA_SCOPE === "critical"
      ? "critical"
      : process.env.THEME_QA_SCOPE === "outstanding"
        ? "outstanding"
        : "full";
  const visitable = visitableThemeRoutes().filter((route, index, all) => all.findIndex((item) => item.visitPath === route.visitPath) === index);
  const skipped = skippedThemeRoutes();
  const passed = rows.filter((row) => row.status === "passed");
  const failed = rows.filter((row) => row.status === "failed");
  const timedOut = rows.filter((row) => row.status === "timed_out");
  const notRun = visitable.filter((route) => !tested.has(route.visitPath));
  const stampPath = path.join(process.cwd(), "test-results", "theme-qa", "started-at.txt");
  const started = statExists(stampPath) ? Number(readFileSync(stampPath, "utf8")) : Date.now();
  const report = {
    scope,
    discovered: visitable.length + skipped.length,
    visitable: visitable.length,
    tested: rows.length,
    passed: passed.length,
    failed: failed.map((row) => ({ path: row.visitPath, problems: row.problems })),
    timedOut: timedOut.map((row) => ({ path: row.visitPath, problems: row.problems })),
    skipped: skipped.map((route) => ({ path: route.route, reason: route.reason })),
    notRun: notRun.map((route) => route.visitPath),
    durationMs: Date.now() - started,
    worshipServiceNote:
      "The earlier 90-minute failure closed the browser while the single test was on /worship/service. That page redirects to /worship unless a service date is present. This run opens /worship/service?date=2026-12-13&time=10:00 with the synthetic leader.",
  };
  mkdirSync(path.join(process.cwd(), "test-results", "theme-qa"), { recursive: true });
  writeFileSync(path.join(process.cwd(), "test-results", "theme-qa", "report.json"), JSON.stringify(report, null, 2));
  console.log(
    `theme-qa report scope=${scope} discovered=${report.discovered} tested=${report.tested} passed=${report.passed} failed=${failed.length} timedOut=${timedOut.length} skipped=${skipped.length} notRun=${notRun.length} durationMs=${report.durationMs}`,
  );
}

function statExists(target: string) {
  try {
    statSync(target);
    return true;
  } catch {
    return false;
  }
}

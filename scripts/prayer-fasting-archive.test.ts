import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  EMPTY_PRAYER_FASTING_CONTROL,
  FASTING_PRAYING_2027_PROGRAM_ID,
  PRAYER_FASTING_PROGRAMS,
  applyPrayerFastingProgramAction,
  prayerFastingProgramAllowsNotifications,
  prayerFastingProgramAllowsPromos,
  prayerFastingProgramById,
  resolvePrayerFastingProgramStatus,
} from "../src/lib/prayer-fasting-programs";

const program = prayerFastingProgramById(FASTING_PRAYING_2027_PROGRAM_ID)!;

test("catalog includes the completed 14-day program", () => {
  assert.equal(PRAYER_FASTING_PROGRAMS.length >= 1, true);
  assert.equal(program.startDate, "2026-11-30");
  assert.equal(program.endDate, "2026-12-13");
  assert.equal(program.dayCount, 14);
  assert.equal(program.href, "/fasting-prayer-2027");
});

test("auto-archives after scheduled conclusion", () => {
  const during = new Date("2026-12-05T18:00:00Z");
  const after = new Date("2026-12-15T18:00:00Z");
  assert.equal(resolvePrayerFastingProgramStatus(program, EMPTY_PRAYER_FASTING_CONTROL, during), "active");
  assert.equal(resolvePrayerFastingProgramStatus(program, EMPTY_PRAYER_FASTING_CONTROL, after), "archived");
  assert.equal(prayerFastingProgramAllowsPromos(program, EMPTY_PRAYER_FASTING_CONTROL, after), false);
  assert.equal(prayerFastingProgramAllowsNotifications(program, EMPTY_PRAYER_FASTING_CONTROL, after), false);
});

test("admin can archive early, restore, and extend", () => {
  const mid = new Date("2026-12-05T18:00:00Z");
  const archived = applyPrayerFastingProgramAction(mid, EMPTY_PRAYER_FASTING_CONTROL, { type: "archive" }, "admin");
  assert.equal(resolvePrayerFastingProgramStatus(program, archived, mid), "archived");
  assert.equal(prayerFastingProgramAllowsPromos(program, archived, mid), false);

  const restored = applyPrayerFastingProgramAction(mid, archived, { type: "restore" }, "admin");
  assert.equal(resolvePrayerFastingProgramStatus(program, restored, mid), "active");
  assert.equal(prayerFastingProgramAllowsNotifications(program, restored, mid), true);

  const extended = applyPrayerFastingProgramAction(
    new Date("2026-12-14T18:00:00Z"),
    restored,
    { type: "extend", endDate: "2026-12-20" },
    "admin",
  );
  assert.equal(
    resolvePrayerFastingProgramStatus(program, extended, new Date("2026-12-18T18:00:00Z")),
    "active",
  );
  assert.equal(
    resolvePrayerFastingProgramStatus(program, extended, new Date("2026-12-21T18:00:00Z")),
    "archived",
  );
});

test("homepage no longer hardcodes the fasting promo", () => {
  const mobile = readFileSync(new URL("../src/components/home/premium/PremiumHomeMobile.tsx", import.meta.url), "utf8");
  const desktop = readFileSync(new URL("../src/components/home/premium/PremiumHomeDesktop.tsx", import.meta.url), "utf8");
  assert.match(mobile, /PrayerFastingHomePromos/);
  assert.match(desktop, /PrayerFastingHomePromos/);
  assert.equal(mobile.includes("/fasting-prayer-2027"), false);
  assert.equal(desktop.includes("/fasting-prayer-2027"), false);
});

test("fasting cron refuses archived program notifications", () => {
  const cron = readFileSync(new URL("../src/app/api/cron/fasting-guide/route.ts", import.meta.url), "utf8");
  assert.match(cron, /programNotificationsAllowed/);
  assert.match(cron, /program_archived/);
});

test("spiritual resources page archives past programs", () => {
  const page = readFileSync(new URL("../src/app/spiritual-resources/page.tsx", import.meta.url), "utf8");
  assert.match(page, /Past Prayer &amp; Fasting Programs/);
  assert.match(page, /listArchivedPrayerFastingPrograms/);
});

test("ongoing morning prayer and devotion crons remain configured", () => {
  const cron = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
    crons: { path: string; schedule: string }[];
  };
  assert.ok(cron.crons.some((item) => item.path === "/api/cron/morning-prayer"));
  assert.ok(cron.crons.some((item) => item.path === "/api/cron/publish-devotions"));
});

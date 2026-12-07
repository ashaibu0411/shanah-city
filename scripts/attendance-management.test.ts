import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canManageAttendance, canReadAttendanceReports } from "../src/lib/attendance-access-server";
import {
  attendanceRange,
  attendanceWindowState,
  DEFAULT_ATTENDANCE_SERVICES,
  denverInstant,
  selectAttendanceWindow,
} from "../src/lib/attendance-windows";
import { serviceAttendanceRecordId } from "../src/lib/service-attendance";

const sunday = DEFAULT_ATTENDANCE_SERVICES[0];
const friday = DEFAULT_ATTENDANCE_SERVICES[1];
assert.equal(sunday.label, "Sunday Celebration Service");
assert.equal(sunday.weekday, 0);
assert.equal(sunday.startMinutes, 9 * 60);
assert.equal(sunday.endMinutes, 12 * 60 + 30);
assert.equal(friday.label, "Friday Glory Encounter Service");
assert.equal(friday.weekday, 5);
assert.equal(friday.startMinutes, 18 * 60 + 30);
assert.equal(friday.endMinutes, 21 * 60 + 30);

assert.equal(denverInstant("2026-12-06", 9 * 60).toISOString(), "2026-12-06T16:00:00.000Z");
assert.equal(denverInstant("2026-07-05", 9 * 60).toISOString(), "2026-07-05T15:00:00.000Z");
assert.equal(denverInstant("2026-12-04", 18 * 60 + 30).toISOString(), "2026-12-05T01:30:00.000Z");

const duringSunday = new Date("2026-12-06T17:00:00.000Z");
const openSunday = attendanceWindowState({ now: duringSunday, services: [], sessions: [], events: [] });
assert.equal(openSunday.status, "open");
assert.equal(openSunday.open.length, 1);
assert.equal(openSunday.open[0]?.label, "Sunday Celebration Service");

const closed = attendanceWindowState({
  now: duringSunday,
  services: [],
  sessions: [{
    id: "closed",
    serviceKey: "sunday",
    label: "Sunday Celebration Service",
    dateKey: "2026-12-06",
    opensAt: new Date("2026-12-06T16:00:00.000Z"),
    closesAt: new Date("2026-12-07T06:59:00.000Z"),
    status: "closed",
  }],
  events: [],
});
assert.equal(closed.open.length, 0);
assert.equal(closed.status, "closed");

const overlap = attendanceWindowState({
  now: duringSunday,
  services: [],
  sessions: [],
  events: [{
    id: "christmas",
    title: "Christmas Service",
    dateKey: "2026-12-06",
    openMinutes: 9 * 60,
    closeMinutes: 12 * 60 + 30,
    enabled: true,
  }],
});
assert.equal(overlap.open.length, 2);
assert.equal(selectAttendanceWindow(overlap.open), null);
assert.equal(selectAttendanceWindow(overlap.open, "event:christmas")?.label, "Christmas Service");
assert.equal(selectAttendanceWindow(overlap.open, "missing"), null);

const scheduled = attendanceWindowState({
  now: new Date("2026-12-08T02:00:00.000Z"),
  services: [],
  sessions: [{
    id: "prayer",
    serviceKey: "scheduled",
    label: "Special prayer meeting",
    dateKey: "2026-12-07",
    opensAt: new Date("2026-12-08T01:00:00.000Z"),
    closesAt: new Date("2026-12-08T03:00:00.000Z"),
    status: "scheduled",
  }],
  events: [],
});
assert.equal(scheduled.open[0]?.label, "Special prayer meeting");

assert.equal(attendanceRange("week", "2026-12-06").start, "2026-12-06");
assert.equal(attendanceRange("year", "2026-12-06").end, "2026-12-31");
assert.deepEqual(attendanceRange("custom", "2026-12-06", { start: "2026-11-01", end: "2026-11-30" }), {
  start: "2026-11-01",
  end: "2026-11-30",
});

assert.equal(
  serviceAttendanceRecordId("member", "2026-12-06", "sunday"),
  "member:2026-12-06:sunday",
);

const ministry = { user: { id: "leader", name: "Leader" }, level: "ministry" as const, isSeniorPastor: false };
const manager = { user: { id: "admin", name: "Admin" }, level: "manage" as const, isSeniorPastor: false };
const member = { user: { id: "member", name: "Member" }, level: "none" as const, isSeniorPastor: false };
assert.equal(canManageAttendance(ministry), false);
assert.equal(canReadAttendanceReports(ministry), true);
assert.equal(canManageAttendance(manager), true);
assert.equal(canManageAttendance(member), false);
assert.equal(canReadAttendanceReports(member), false);

const root = process.cwd();
const route = readFileSync(join(root, "src/app/api/attendance/service/route.ts"), "utf8");
const post = route.slice(route.indexOf("export async function POST"));
assert.ok(post.indexOf("serviceAttendanceEligibility") < post.indexOf("recordServiceAttendance"));
assert.match(post, /choose_service/);
const admin = readFileSync(join(root, "src/app/api/admin/attendance/route.ts"), "utf8");
assert.match(admin, /Attendance permission required/);
assert.doesNotMatch(admin, /canManageAsAdmin/);
const manual = readFileSync(join(root, "src/lib/attendance-admin-server.ts"), "utf8");
assert.match(manual, /already checked in/);
assert.match(manual, /source: "manual"/);
assert.doesNotMatch(manual, /latitude|longitude/);

console.log("attendance-management.test.ts OK");

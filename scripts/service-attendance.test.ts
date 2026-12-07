import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  attendancePhaseForLocationFailure,
  serviceAttendanceEligibility,
  serviceAttendanceRecordId,
  serviceAttendanceView,
  serviceAttendanceWindow,
  shouldShowServiceAttendanceCard,
} from "../src/lib/service-attendance";

function atDenver(isoUtc: string) {
  return new Date(isoUtc);
}

assert.equal(serviceAttendanceWindow(atDenver("2026-12-06T15:59:00.000Z")), null);
const sundayOpen = serviceAttendanceWindow(atDenver("2026-12-06T16:00:00.000Z"));
assert.equal(sundayOpen?.key, "sunday");
assert.equal(sundayOpen?.dateKey, "2026-12-06");
assert.equal(serviceAttendanceWindow(atDenver("2026-12-06T19:30:00.000Z"))?.key, "sunday");
assert.equal(serviceAttendanceWindow(atDenver("2026-12-06T19:31:00.000Z")), null);

const fridayOpen = serviceAttendanceWindow(atDenver("2026-12-05T01:30:00.000Z"));
assert.equal(fridayOpen?.key, "friday");
assert.equal(fridayOpen?.dateKey, "2026-12-04");
assert.equal(serviceAttendanceWindow(atDenver("2026-12-05T04:30:00.000Z"))?.key, "friday");
assert.equal(serviceAttendanceWindow(atDenver("2026-12-05T04:31:00.000Z")), null);
assert.equal(serviceAttendanceWindow(atDenver("2026-12-07T17:00:00.000Z")), null);

assert.equal(serviceAttendanceEligibility(null), "signed_out");
assert.equal(serviceAttendanceEligibility({ participationType: "member" }), "eligible");
assert.equal(attendancePhaseForLocationFailure("permission_denied"), "permission");
assert.equal(attendancePhaseForLocationFailure("timeout"), "unavailable");
assert.equal(attendancePhaseForLocationFailure("unsupported"), "unavailable");
assert.equal(attendancePhaseForLocationFailure("unavailable"), "unavailable");
assert.equal(serviceAttendanceEligibility({ participationType: "visitor" }), "not_member");
assert.equal(serviceAttendanceEligibility({ participationType: "guest" }), "not_member");
assert.equal(serviceAttendanceEligibility({}), "eligible");
assert.equal(
  serviceAttendanceRecordId("user-1", "2026-12-06", "sunday"),
  serviceAttendanceRecordId("user-1", "2026-12-06", "sunday"),
);
assert.notEqual(
  serviceAttendanceRecordId("user-1", "2026-12-06", "sunday"),
  serviceAttendanceRecordId("user-2", "2026-12-06", "sunday"),
);

assert.equal(shouldShowServiceAttendanceCard({ localWindowOpen: true, serverWindowOpen: null }), true);
assert.equal(shouldShowServiceAttendanceCard({ localWindowOpen: false, serverWindowOpen: true }), true);
assert.equal(shouldShowServiceAttendanceCard({ localWindowOpen: true, serverWindowOpen: false }), false);

for (const phase of ["permission", "unavailable", "outside", "already", "error"] as const) {
  const view = serviceAttendanceView({ phase, serviceLabel: "Sunday worship" });
  assert.ok(view.title.length > 0);
  assert.ok(view.body.length > 0);
  if (phase === "already") {
    assert.equal(view.actionEnabled, false);
  } else {
    assert.equal(view.action, "Try again");
    assert.equal(view.actionEnabled, true);
  }
}

const root = process.cwd();
const card = readFileSync(join(root, "src/components/home/ServiceAttendanceHomeCard.tsx"), "utf8");
assert.match(card, /cache: "no-store"/);
const effect = card.slice(card.indexOf("useEffect("), card.indexOf("async function reportClient"));
assert.doesNotMatch(effect, /getVolunteerLocation/);
assert.match(card.slice(card.indexOf("async function checkIn")), /getVolunteerLocation/);

const route = readFileSync(join(root, "src/app/api/attendance/service/route.ts"), "utf8");
const server = readFileSync(join(root, "src/lib/service-attendance-server.ts"), "utf8");
const geofence = server.indexOf("isAtChurch(");
const create = server.indexOf("serviceAttendance.create");
assert.ok(geofence > 0 && create > geofence);
assert.match(server, /P2002/);
const post = route.slice(route.indexOf("export async function POST"));
assert.ok(post.indexOf("serviceAttendanceEligibility") < post.indexOf("recordServiceAttendance"));
assert.doesNotMatch(route, /skipLocation|bypass/);
const logged = server.slice(server.indexOf("function logServiceAttendance"), server.indexOf("export async function remember"));
assert.match(logged, /userId/);
assert.doesNotMatch(logged, /lat|lng|email|name/);

const home = readFileSync(join(root, "src/components/home/DailyEngagementBanners.tsx"), "utf8");
assert.match(home, /ServiceAttendanceHomeCard/);
assert.match(home, /CheckInHomeBanner/);

console.log("service-attendance.test.ts OK");

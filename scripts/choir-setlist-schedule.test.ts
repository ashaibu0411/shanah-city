import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { categoryFilterToParam, parseCalendarCategoryFilter, filterChoirCalendarEvents, choirEventsForMonth, partitionChoirScheduleRecipients } from "../src/lib/choir-calendar-url";
import type { ChoirCalendarEvent } from "../src/lib/choir-calendar-types";
const event = (id: string, dateKey: string, category: ChoirCalendarEvent["category"], sourceType: ChoirCalendarEvent["sourceType"], mine = false): ChoirCalendarEvent => ({
  id, sourceId: id, dateKey, category, sourceType, title: id, timeLabel: "10 AM", location: "Church", detailHref: "/", startsAtMs: Date.parse(dateKey), personalRoleLabel: mine ? "Vocals" : null, personalStatus: mine ? "assigned" : null,
});
const records = [event("future", "2027-02-07", "service", "worship-plan"), event("away", "2027-01-03", "time-away", "group-event"), event("second", "2027-01-10", "service", "worship-plan"), event("first", "2027-01-03", "service", "worship-plan", true), event("manual", "2027-01-03", "service", "group-event"), event("old", "2026-11-01", "service", "worship-plan")];
assert.equal(parseCalendarCategoryFilter(null, null), "setlists");
assert.equal(categoryFilterToParam("setlists"), null);
for (const filter of ["all", "mine", "time-away", "service", "rehearsal", "event", "other"] as const) {
  assert.equal(parseCalendarCategoryFilter(categoryFilterToParam(filter), null), filter);
}
assert.deepEqual(choirEventsForMonth(filterChoirCalendarEvents(records,"setlists"),2027,0).map(e=>e.id),["first","second"]);
assert.deepEqual(choirEventsForMonth(filterChoirCalendarEvents(records,"setlists"),2027,1).map(e=>e.id),["future"]);
assert.deepEqual(choirEventsForMonth(filterChoirCalendarEvents(records,"setlists"),2026,10).map(e=>e.id),["old"]);
assert.deepEqual(filterChoirCalendarEvents(records,"time-away").map(e=>e.id),["away"]);
assert.deepEqual(filterChoirCalendarEvents(records,"mine").map(e=>e.id),["first"]);
assert.deepEqual(partitionChoirScheduleRecipients(["a","b","a","c"],["a","a","outsider","c"]),{assigned:["a","c"],others:["b"]});
assert.match(readFileSync("src/lib/choir-calendar-server.ts","utf8"), /if \(plan\.status !== "published"\) return null/);
assert.match(readFileSync("src/lib/choir-setlist-server.ts","utf8"), /canViewWorshipServicePlan\(canManage, plan\)/);
assert.match(readFileSync("src/components/groups/choir/calendar/ChoirWorshipCalendarPage.tsx","utf8"), /choirEventsForMonth\(filteredEvents/);
assert.match(readFileSync("src/lib/choir-notify-server.ts","utf8"), /sendPushToUsersWithPushEnabled\(recipients\.assigned/);
console.log("Choir set-list month, assignment and recipient regressions passed");

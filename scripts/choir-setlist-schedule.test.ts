import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { categoryFilterToParam, parseCalendarCategoryFilter, filterChoirCalendarEvents, choirEventsForMonth, choirScheduleSetlistMonths, upcomingChoirSetlists, partitionChoirScheduleRecipients } from "../src/lib/choir-calendar-url";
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

const scheduleMonths = choirScheduleSetlistMonths(records, "2027-01");
assert.equal(scheduleMonths.defaultMonth, "2027-01");
assert.deepEqual(scheduleMonths.months.map(({month,events})=>[month,events.map(e=>e.id)]), [
  ["2026-11",["old"]], ["2027-01",["first","second"]], ["2027-02",["future"]],
]);
assert.equal(choirScheduleSetlistMonths(records, "2026-12").defaultMonth, "2027-01");
assert.equal(choirScheduleSetlistMonths(records, "2027-03").defaultMonth, "2027-02");
assert.deepEqual(choirScheduleSetlistMonths([], "2027-01"), {defaultMonth:"2027-01",months:[]});
const scheduleSource = readFileSync("src/components/groups/choir/schedule/ChoirMySchedulePage.tsx","utf8");
assert.ok(scheduleSource.indexOf("<ChoirScheduleSetlists") < scheduleSource.indexOf("{loading ?"));
assert.match(scheduleSource, /id="my-worship-assignments"/);
const setlistsSource = readFileSync("src/components/groups/choir/schedule/ChoirScheduleSetlists.tsx","utf8");
assert.match(setlistsSource, /worshipMemberServicePath\(\{ serviceDate: event.serviceDate, serviceTime: event.serviceTime \}\)/);
assert.match(setlistsSource, /event.songTitles.map/);
assert.match(setlistsSource, /All months/);
console.log("Schedule page published set lists and month selection regressions passed");

assert.deepEqual(upcomingChoirSetlists(records, "2027-01-04").map(e=>e.id), ["future","second"]);
assert.ok(upcomingChoirSetlists(records, "2027-01-03").some(e=>e.id==="first"));
assert.deepEqual(upcomingChoirSetlists(records, "2027-03-01"), []);
assert.match(readFileSync("src/components/groups/choir/calendar/ChoirWorshipCalendarPage.tsx","utf8"), /upcomingChoirSetlists\(events, denverToday.dateKey\)/);

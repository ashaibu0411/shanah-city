import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { categoryFilterToParam, parseCalendarCategoryFilter, filterChoirCalendarEvents, choirEventsForMonth, choirScheduleSetlistMonths, choirScheduleServiceEvents, upcomingChoirSetlists, partitionChoirScheduleRecipients } from "../src/lib/choir-calendar-url";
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

 
// The planner also displays future synced service slots before songs are published.
// No manual calendar items, time away, stale slots or duplicate published slots.
const scheduled = (id: string, date: string, timeLabel: string): ChoirCalendarEvent => ({
  ...event(id, date, "service", "group-event"), sourceId: "group-schedule-group-choir-" + id, timeLabel,
});
const january = scheduled("jan", "2027-01-17", "10:00 AM");
const duplicate = scheduled("same-slot", "2027-01-03", "10 AM");
const secondSlot = scheduled("different-slot", "2027-01-03", "7:00 PM");
const expired = scheduled("expired", "2026-12-20", "10:00 AM");
const calendarRecords = [...records, january, duplicate, secondSlot, expired, {...january,id:"duplicate-legacy",sourceId:"choir-schedule-jan"}];
const serviceEvents = choirScheduleServiceEvents(calendarRecords, "2026-12-22");
assert.deepEqual(serviceEvents.filter(e=>e.sourceType==="group-event").map(e=>e.id),["jan","different-slot"]);
assert.ok(serviceEvents.every(e=>e.category==="service"));
const includedMonths = choirScheduleSetlistMonths(calendarRecords,"2026-12","2026-12-22");
assert.ok(includedMonths.months.find(m=>m.month==="2027-01")?.events.some(e=>e.id==="jan"));
assert.ok(!includedMonths.months.some(m=>m.events.some(e=>e.id==="expired")));
assert.match(setlistsSource,/Set list not yet published/);
assert.match(setlistsSource,/View scheduled service/);
console.log("Upcoming choir service slots, unpublished status, history and deduplication passed");

assert.match(setlistsSource, /<details className="group">/);
assert.match(setlistsSource, /<summary className=/);
assert.match(setlistsSource, /event\.serviceLeaders\.map/);
assert.match(setlistsSource, /event\.songLeaderNames\?\.\[index\]/);
assert.match(setlistsSource, /isPublished && event\.songTitles\?\.length/);
console.log("Inline service disclosure preserves publication gate and practice action");

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  getGroupServiceScheduleConfig,
  parseProgramForGroup,
  programLabel,
} from "../src/lib/group-service-schedule-config";
import {
  CHOIR_SERVICE_PROGRAMS,
  formatChoirSchedulePreview,
  formatGroupSchedulePreview,
  formatGroupScheduleCalendarPreview,
} from "../src/lib/choir-service-schedule-types";

const choirPanel = readFileSync(
  path.join(process.cwd(), "src/components/calendar/ChoirServiceSchedulePanel.tsx"),
  "utf8",
);
assert.match(choirPanel, /layout\?: GroupServiceScheduleLayout/);
assert.match(choirPanel, /worshipPlannerHrefForService/);
assert.match(choirPanel, /Open worship plan/);

const groupPanel = readFileSync(
  path.join(process.cwd(), "src/components/calendar/GroupCalendarPanel.tsx"),
  "utf8",
);

const worshipPlannerIndex = groupPanel.indexOf("Worship planner");
const upcomingIndex = groupPanel.indexOf('layout="upcoming"');
const calendarIndex = groupPanel.indexOf("<GroupEventsSection");
assert.ok(worshipPlannerIndex > -1 && upcomingIndex > worshipPlannerIndex, "upcoming after planner");
assert.ok(calendarIndex > worshipPlannerIndex && upcomingIndex > calendarIndex, "calendar before upcoming");

// Server GET supplies this configuration to the dropdown and POST validates it.
const choirConfig = getGroupServiceScheduleConfig("group-choir")!;
const expectedPrograms = [
  ["glory-encounter", "Glory Encounter"],
  ["sunday-service", "Sunday Service"],
  ["special-program", "Special Program"],
  ["prayer-meeting", "Prayer Meeting"],
  ["meeting", "Meeting"],
  ["choir-rehearsal", "Choir Rehearsal"],
  ["worship-night", "Worship Night"],
  ["conference", "Conference"],
  ["training-workshop", "Training / Workshop"],
  ["outreach", "Outreach"],
];
assert.deepEqual(choirConfig.programs.map(({ value, label }) => [value, label]), expectedPrograms);
assert.deepEqual(CHOIR_SERVICE_PROGRAMS, choirConfig.programs);
const otherConfig = getGroupServiceScheduleConfig("group-young-adults")!;
assert.deepEqual(otherConfig.programs.map((item) => item.value), [
  "sunday-service", "special-program", "ministry-event",
]);
assert.equal(parseProgramForGroup(otherConfig, "prayer-meeting"), null);
assert.equal(parseProgramForGroup(choirConfig, "unrecognized-program"), null);
assert.equal(parseProgramForGroup(choirConfig, ""), null);
for (const [value, label] of expectedPrograms) {
  assert.equal(parseProgramForGroup(choirConfig, value), value);
  assert.equal(programLabel(choirConfig, value), label);
  const entry = {
    id: "synthetic-schedule",
    groupId: "group-choir",
    serviceDate: "2027-01-10",
    serviceTime: "10:00",
    program: value,
    assignments: [{ role: "worship", personName: "Synthetic Singer" }],
    notes: "Black attire",
    createdAt: "2026-12-21T00:00:00Z",
    updatedAt: "2026-12-21T00:00:00Z",
  };
  assert.ok(formatGroupSchedulePreview(entry, choirConfig).startsWith(label + " · "));
  assert.ok(formatChoirSchedulePreview(entry).startsWith(label + " · "));
  assert.match(formatGroupScheduleCalendarPreview(entry, choirConfig), /Synthetic Singer — Worship/);
  assert.match(formatGroupScheduleCalendarPreview(entry, choirConfig), /Uniform \/ attire: Black attire/);
}
const handlers = readFileSync("src/lib/group-service-schedule-handlers.ts", "utf8");
assert.match(handlers, /programs: config\.programs/);
assert.match(handlers, /parseProgramForGroup\(config, body\.program\)/);
const server = readFileSync("src/lib/choir-service-schedule-server.ts", "utf8");
assert.match(server, /title: programLabel\(config, entry\.program\)/);
const notify = readFileSync("src/lib/choir-notify-server.ts", "utf8");
assert.match(notify, /programLabel\(config, input\.entry\.program\)/);
console.log("choir-events-calendar-planner.test.ts OK");

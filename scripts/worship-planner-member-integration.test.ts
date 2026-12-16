import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createGuestWorshipTeamMember,
  createLinkedWorshipTeamMember,
  importTeamFromScheduleAssignments,
  isLinkedWorshipTeamMember,
  linkedWorshipTeamUserIds,
  suggestRosterMatchesForName,
  worshipTeamPublishSummary,
} from "../src/lib/worship-team-link";
import {
  normalizeTeam,
  teamMembersFromScheduleAssignments,
} from "../src/lib/worship-types";

const roster = [
  { id: "u-tina", name: "Tina", photoUrl: "/a.jpg", partRole: "soprano", roleLabel: "Singer" },
  { id: "u-joy", name: "Joy", photoUrl: null, partRole: "alto", roleLabel: "Singer" },
  { id: "u-peace", name: "Peace Ukoh", photoUrl: null, partRole: null, roleLabel: "Leader" },
  { id: "u-felix", name: "Felix Ofori Danso", photoUrl: null, partRole: "tenor", roleLabel: "Singer" },
];

// Linked vs guest
const linked = createLinkedWorshipTeamMember({
  userId: "u-tina",
  name: "Tina",
  role: "singer",
  partRole: "soprano",
});
const guest = createGuestWorshipTeamMember({ name: "Visiting Guitarist" });
assert.equal(isLinkedWorshipTeamMember(linked), true);
assert.equal(isLinkedWorshipTeamMember(guest), false);
assert.ok(guest.userId.startsWith("guest:"));

const summary = worshipTeamPublishSummary([linked, guest]);
assert.equal(summary.totalAssigned, 2);
assert.equal(summary.linkedCount, 1);
assert.equal(summary.unlinkedCount, 1);
assert.equal(summary.eligibleForReminders, 1);
assert.deepEqual(linkedWorshipTeamUserIds([linked, guest]), ["u-tina"]);

// Exact unique name auto-links; ambiguous does not
const importResult = importTeamFromScheduleAssignments(
  [
    { role: "worship", personName: "Tina", userId: null },
    { role: "praise", personName: "Unknown Singer", userId: null },
    { role: "praise", personName: "Joy", userId: "u-joy" },
  ],
  roster,
);
assert.equal(importResult.matched.length, 2);
assert.ok(importResult.matched.some((m) => m.userId === "u-tina"));
assert.ok(importResult.matched.some((m) => m.userId === "u-joy"));
assert.equal(importResult.unmatched.length, 1);
assert.equal(importResult.unmatched[0].personName, "Unknown Singer");

// Legacy helper only returns exact matches
const legacy = teamMembersFromScheduleAssignments(
  [
    { role: "worship", personName: "Tina" },
    { role: "praise", personName: "Not A Member" },
  ],
  roster,
);
assert.equal(legacy.length, 1);
assert.equal(legacy[0].userId, "u-tina");
assert.equal(legacy[0].linked, true);

// Suggestions never invent a link
const suggestions = suggestRosterMatchesForName("Ti", roster);
assert.ok(suggestions.some((m) => m.id === "u-tina"));
assert.ok(!suggestions.some((m) => m.id === "u-felix"));

// normalizeTeam preserves guests
const normalized = normalizeTeam([guest, linked]);
assert.equal(normalized[0].linked, false);
assert.equal(normalized[1].linked, true);

// Source guards
const planner = readFileSync("src/components/worship/WorshipPlannerPanel.tsx", "utf8");
assert.match(planner, /WorshipPlannerTeamEditor/);
assert.match(planner, /WorshipPublishSafeguard/);
assert.match(planner, /linkedCount === 0/);

const editor = readFileSync("src/components/worship/WorshipPlannerTeamEditor.tsx", "utf8");
assert.match(editor, /Search Worship Team/);
assert.match(editor, /Keep as guest/);
assert.match(editor, /Confirm schedule names/);
assert.match(editor, /eligible for preparation reminders/);

const schedulePanel = readFileSync("src/components/calendar/ChoirServiceSchedulePanel.tsx", "utf8");
assert.match(schedulePanel, /userId: member\.id/);
assert.match(schedulePanel, /Unlinked guest name/);

const persist = readFileSync("src/lib/choir-service-schedule-server.ts", "utf8");
assert.match(persist, /userId: item\.userId/);

const sync = readFileSync("src/lib/worship-schedule-sync-server.ts", "utf8");
assert.match(sync, /syncServiceScheduleFromWorshipTeam/);
assert.match(sync, /scheduleAssignmentsFromWorshipTeam/);

const notify = readFileSync("src/lib/choir-preparation-notify-server.ts", "utf8");
assert.match(notify, /isLinkedWorshipTeamMember/);
assert.match(notify, /linkedWorshipTeamUserIds/);
assert.ok(!/whatsapp|twilio|sms/i.test(notify));

const readiness = readFileSync("src/lib/choir-team-readiness-server.ts", "utf8");
assert.match(readiness, /isLinkedWorshipTeamMember/);
assert.match(readiness, /Unlinked guest/);

console.log("worship-planner-member-integration.test.ts OK");

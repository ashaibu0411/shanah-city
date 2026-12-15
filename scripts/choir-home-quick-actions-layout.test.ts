import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const component = readFileSync("src/components/groups/choir/ChoirQuickActions.tsx", "utf8");
const dashboard = readFileSync("src/components/groups/choir/ChoirGroupDashboard.tsx", "utf8");
const css = readFileSync("src/components/groups/choir/choir-premium.css", "utf8");

for (const title of ["Setlists", "Recordings", "Rehearsal room"]) {
  assert.ok(component.includes(`title: "${title}"`), `Missing music shortcut: ${title}`);
}

for (const removed of ["My schedule", "Worship team", "Worship academy", "Team connect"]) {
  assert.ok(!component.includes(`title: "${removed}"`), `Duplicate shortcut must be removed: ${removed}`);
}

assert.match(component, /Music resources/);
assert.match(component, /className="choir-quick-actions-grid"/);
assert.match(css, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
assert.match(css, /\.choir-group-home \.choir-tile:focus-visible/);

assert.ok(!dashboard.includes("ChoirExploreNav"), "Explore nav duplicates music/schedule shortcuts");
assert.match(dashboard, /WorshipStudioShell/);

const renderBody = dashboard.slice(dashboard.lastIndexOf("return ("));
const orderMarkers = [
  "<ChoirNextWorshipAssignmentCard",
  "<ChoirPreparationChecklist",
  "<ChoirUpcomingRehearsal",
  "<ChoirQuickActions",
  "<ChoirHomeTeamConversation",
  "<ChoirAnnouncements",
];
let lastIndex = -1;
for (const marker of orderMarkers) {
  const index = renderBody.indexOf(marker);
  assert.ok(index > lastIndex, `Home order broken near ${marker}`);
  lastIndex = index;
}

console.log("choir-home-quick-actions-layout.test.ts OK");

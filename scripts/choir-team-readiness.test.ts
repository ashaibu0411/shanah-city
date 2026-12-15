import assert from "node:assert/strict";
import {
  CHOIR_PREPARATION_ITEMS,
  CHOIR_PREPARATION_TASK_IDS,
  CHOIR_PREPARATION_TASK_ITEMS,
} from "../src/lib/choir-group-constants";
import {
  deriveChoirPreparationStatus,
  emptyChoirPreparationState,
  preparationTaskProgress,
} from "../src/lib/choir-preparation-status";
import { readFileSync } from "node:fs";

assert.deepEqual(CHOIR_PREPARATION_ITEMS.map((item) => item.id), [
  "listen",
  "practice",
  "notes",
  "availability",
]);
assert.deepEqual([...CHOIR_PREPARATION_TASK_IDS], ["listen", "practice", "notes"]);
assert.ok(CHOIR_PREPARATION_TASK_ITEMS.every((item) => item.label.startsWith("I have")));

assert.equal(deriveChoirPreparationStatus(emptyChoirPreparationState()), "not_responded");
assert.equal(
  deriveChoirPreparationStatus({ checked: ["availability"], needsAssistance: false, updatedAt: null }),
  "not_started",
);
assert.equal(
  deriveChoirPreparationStatus({ checked: ["listen"], needsAssistance: false, updatedAt: "x" }),
  "in_progress",
);
assert.equal(
  deriveChoirPreparationStatus({
    checked: ["listen", "practice", "notes"],
    needsAssistance: false,
    updatedAt: "x",
  }),
  "fully_prepared",
);
assert.equal(
  deriveChoirPreparationStatus({
    checked: ["listen", "practice", "notes"],
    needsAssistance: true,
    updatedAt: "x",
  }),
  "needs_assistance",
);

const progress = preparationTaskProgress(["listen", "availability"]);
assert.equal(progress.doneCount, 1);
assert.equal(progress.complete, false);

const migration = readFileSync("prisma/migrations/20261216010000_choir_team_readiness/migration.sql", "utf8");
assert.match(migration, /needsAssistance/);
assert.match(migration, /ChoirPreparationReminderDelivery/);

const cron = readFileSync("src/app/api/cron/worship-reminders/route.ts", "utf8");
assert.match(cron, /processChoirPreparationReminders/);

const notify = readFileSync("src/lib/choir-preparation-notify-server.ts", "utf8");
assert.match(notify, /America\/Denver|DENVER/);
assert.ok(!/whatsapp|twilio|sms/i.test(notify), "preparation reminders must not expand SMS/WhatsApp");

const remindersDb = readFileSync("src/lib/stores/choir-preparation-reminders-db.ts", "utf8");
assert.match(remindersDb, /enabled: row\?\.enabled \?\? false/);
assert.match(remindersDb, /onPublish: row\?\.onPublish \?\? false/);

const migrationOff = readFileSync(
  "prisma/migrations/20261216020000_choir_readiness_automation_off/migration.sql",
  "utf8",
);
assert.match(migrationOff, /enabled.*false|SET DEFAULT false/i);

const panel = readFileSync(
  "src/components/groups/choir/studio/ChoirTeamReadinessPanel.tsx",
  "utf8",
);
assert.match(panel, /Team Readiness Overview/);
assert.match(panel, /Remind pending members/);
assert.match(panel, /Notification settings/);
assert.match(panel, /vocal sections/i);

const page = readFileSync("src/app/groups/[id]/team-readiness/page.tsx", "utf8");
assert.match(page, /assertCanViewTeamReadiness/);
assert.match(page, /WorshipStudioRouteFrame/);

console.log("choir-team-readiness.test.ts OK");

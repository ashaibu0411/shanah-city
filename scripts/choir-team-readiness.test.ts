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
import { activeMemberReminderHours } from "../src/lib/choir-preparation-reminder-hours";
import { choirTeamReadinessHref } from "../src/lib/choir-team-readiness-links";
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

assert.deepEqual(
  activeMemberReminderHours({
    remindAt48h: true,
    remindAt24h: false,
    remindAt3h: true,
    hoursBeforeRehearsal: [48, 24, 3],
  }),
  [48, 3],
);

const remindersDefaults = readFileSync("src/lib/stores/choir-preparation-reminders-db.ts", "utf8");
assert.match(remindersDefaults, /enabled:\s*false/);
assert.match(remindersDefaults, /onPublish:\s*false/);

const deepLink = choirTeamReadinessHref("group-choir", "2026-12-20|10:00");
assert.match(deepLink, /\/groups\/group-choir\/team-readiness/);
assert.match(deepLink, /planKey=/);
assert.ok(!/assistance|name=/.test(deepLink), "leadership deep link must not include member PII");

const migration = readFileSync("prisma/migrations/20261216010000_choir_team_readiness/migration.sql", "utf8");
assert.match(migration, /needsAssistance/);
assert.match(migration, /ChoirPreparationReminderDelivery/);

const migrationOff = readFileSync(
  "prisma/migrations/20261216020000_choir_readiness_automation_off/migration.sql",
  "utf8",
);
assert.match(migrationOff, /enabled.*false|SET DEFAULT false/i);

const migrationF = readFileSync(
  "prisma/migrations/20261216030000_choir_readiness_sprint_f/migration.sql",
  "utf8",
);
assert.match(migrationF, /remindAt48h/);
assert.match(migrationF, /ChoirPreparationSchedulerLease/);
assert.match(migrationF, /enabled.*= false/i);

const cron = readFileSync("src/app/api/cron/worship-reminders/route.ts", "utf8");
assert.match(cron, /processChoirPreparationReminders/);
assert.match(cron, /tryAcquireChoirPreparationSchedulerLease/);
assert.match(cron, /overlap_lease/);

const vercel = readFileSync("vercel.json", "utf8");
assert.match(vercel, /worship-reminders[\s\S]*\*\/15 \* \* \* \*/);

const notify = readFileSync("src/lib/choir-preparation-notify-server.ts", "utf8");
assert.match(notify, /America\/Denver|DENVER/);
assert.match(notify, /inQuietHours/);
assert.match(notify, /sendPushToUsers/);
assert.match(notify, /"worship"/);
assert.match(notify, /unavailable/);
assert.match(notify, /choirTeamReadinessHref/);
assert.match(notify, /prepared · .* outstanding/);
assert.ok(!/whatsapp|twilio|sms/i.test(notify), "preparation reminders must not expand SMS/WhatsApp");
assert.ok(!/assistanceNote/.test(notify), "lock-screen payloads must not include assistance notes");
assert.ok(!/\$\{.*\.name/.test(notify), "lock-screen payloads must not interpolate member names");

const remindersDb = readFileSync("src/lib/stores/choir-preparation-reminders-db.ts", "utf8");
assert.match(remindersDb, /enabled: row\?\.enabled \?\? false/);
assert.match(remindersDb, /onPublish: row\?\.onPublish \?\? false/);
assert.match(remindersDb, /tryAcquireChoirPreparationSchedulerLease/);
assert.match(remindersDb, /recordChoirPreparationSchedulerRun/);

const panel = readFileSync(
  "src/components/groups/choir/studio/ChoirTeamReadinessPanel.tsx",
  "utf8",
);
assert.match(panel, /Team Readiness Overview/);
assert.match(panel, /Remind pending members/);
assert.match(panel, /Preparation Reminders/);
assert.match(panel, /Master automation switch/);
assert.match(panel, /Restore recommended defaults/);
assert.match(panel, /Recipient preview/);
assert.match(panel, /Delivery history/);
assert.match(panel, /Last successful run/);
assert.match(panel, /vocal sections/i);

const api = readFileSync("src/app/api/groups/choir-team-readiness/route.ts", "utf8");
assert.match(api, /restore_defaults/);
assert.match(api, /remindAt48h/);
assert.match(api, /leadershipSummaryEnabled/);

const page = readFileSync("src/app/groups/[id]/team-readiness/page.tsx", "utf8");
assert.match(page, /assertCanViewTeamReadiness/);
assert.match(page, /WorshipStudioRouteFrame/);

console.log("choir-team-readiness.test.ts OK");

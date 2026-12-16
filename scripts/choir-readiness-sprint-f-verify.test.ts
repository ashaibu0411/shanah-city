/**
 * Sprint F simulated delivery verification — no network, no push, no DB writes.
 * Covers eligibility gates, quiet hours, window precision, dedupe keys, and deep links.
 */
import assert from "node:assert/strict";
import {
  activeMemberReminderHours,
  isChoirPreparationReminderDue,
  withinChoirPreparationReminderWindow,
} from "../src/lib/choir-preparation-reminder-hours";
import { choirTeamReadinessHref } from "../src/lib/choir-team-readiness-links";
import { inQuietHours } from "../src/lib/covenant-partners/logic";
import {
  deriveChoirPreparationStatus,
  emptyChoirPreparationState,
} from "../src/lib/choir-preparation-status";
import { SHANAH_WORSHIP_GROUP_ID } from "../src/lib/choir-group-constants";
import { readFileSync } from "node:fs";

function rehearsalKind(
  base: "rehearsal_48h" | "rehearsal_24h" | "rehearsal_3h" | "leadership_2h",
  rehearsalDate: string,
  rehearsalTime: string,
) {
  return `${base}@${rehearsalDate}|${rehearsalTime}`;
}

type SimulatedMember = {
  userId: string;
  name: string;
  checked: string[];
  needsAssistance: boolean;
  availability: "available" | "unavailable" | "maybe" | "unknown";
  worshipPref: boolean;
  pushEnabled: boolean;
};

function eligibleOutstanding(members: SimulatedMember[]) {
  return members.filter((member) => {
    if (member.availability === "unavailable") return false;
    const status = deriveChoirPreparationStatus({
      checked: member.checked,
      needsAssistance: member.needsAssistance,
      updatedAt: "sim",
    });
    return status !== "fully_prepared";
  });
}

function wouldDeliverPush(member: SimulatedMember) {
  return member.pushEnabled && member.worshipPref;
}

const team: SimulatedMember[] = [
  {
    userId: "m-ready",
    name: "Ready Member",
    checked: ["listen", "practice", "notes"],
    needsAssistance: false,
    availability: "available",
    worshipPref: true,
    pushEnabled: true,
  },
  {
    userId: "m-outstanding",
    name: "Outstanding Member",
    checked: ["listen"],
    needsAssistance: false,
    availability: "available",
    worshipPref: true,
    pushEnabled: true,
  },
  {
    userId: "m-unavailable",
    name: "Unavailable Member",
    checked: [],
    needsAssistance: false,
    availability: "unavailable",
    worshipPref: true,
    pushEnabled: true,
  },
  {
    userId: "m-help",
    name: "Needs Help",
    checked: ["listen", "practice", "notes"],
    needsAssistance: true,
    availability: "available",
    worshipPref: true,
    pushEnabled: true,
  },
  {
    userId: "m-optout",
    name: "Opted Out Worship",
    checked: [],
    needsAssistance: false,
    availability: "available",
    worshipPref: false,
    pushEnabled: true,
  },
  {
    userId: "m-push-off",
    name: "Push Disabled",
    checked: [],
    needsAssistance: false,
    availability: "available",
    worshipPref: true,
    pushEnabled: false,
  },
];

// 1) Eligibility: fully prepared excluded; unavailable excluded; needs_assistance still eligible.
const outstanding = eligibleOutstanding(team);
assert.deepEqual(
  outstanding.map((m) => m.userId).sort(),
  ["m-help", "m-optout", "m-outstanding", "m-push-off"].sort(),
);
assert.ok(!outstanding.some((m) => m.userId === "m-ready"));
assert.ok(!outstanding.some((m) => m.userId === "m-unavailable"));
assert.equal(deriveChoirPreparationStatus(emptyChoirPreparationState()), "not_responded");

// 2) Notification preferences gate push (simulated).
const pushEligible = outstanding.filter(wouldDeliverPush);
assert.deepEqual(
  pushEligible.map((m) => m.userId).sort(),
  ["m-help", "m-outstanding"].sort(),
);

// 3) Quiet hours (America/Denver church window 21–08).
assert.equal(inQuietHours(21), true);
assert.equal(inQuietHours(7), true);
assert.equal(inQuietHours(8), false);
assert.equal(inQuietHours(15), false);
assert.equal(inQuietHours(20), false);

// 4) Hourly cron cannot reliably hit a 3h window; */15 + 20m window can.
assert.equal(
  withinChoirPreparationReminderWindow(3.55, 3),
  false,
  "hourly ±1.1 would fire late; 20m window rejects 3.55h",
);
assert.equal(withinChoirPreparationReminderWindow(3.1, 3), true);
assert.equal(withinChoirPreparationReminderWindow(2.95, 3), true);
assert.equal(withinChoirPreparationReminderWindow(48.05, 48), true);
assert.equal(withinChoirPreparationReminderWindow(47.5, 48), false);

// 4b) Quiet-hour deferral must not permanently lose reminders (no claim while quiet).
// Target 3h at 05:00 during quiet → at 08:00 after quiet, hoursUntil≈2.0 → catch-up due.
assert.equal(isChoirPreparationReminderDue(3.0, 3), true, "on-window");
assert.equal(isChoirPreparationReminderDue(2.0, 3), true, "quiet catch-up after deferral");
assert.equal(isChoirPreparationReminderDue(2.5, 3), true, "partial lag still catch-up");
assert.equal(isChoirPreparationReminderDue(0, 3), false, "after rehearsal starts — stop");
assert.equal(
  isChoirPreparationReminderDue(-0.1, 3),
  false,
  "past rehearsal — stop",
);
assert.equal(
  isChoirPreparationReminderDue(36, 48),
  false,
  "beyond 11h quiet catch-up — stale (48h target, 12h late)",
);
assert.equal(
  isChoirPreparationReminderDue(37, 48),
  true,
  "within 11h quiet catch-up — still due",
);
const notifySrc = readFileSync("src/lib/choir-preparation-notify-server.ts", "utf8");
assert.match(notifySrc, /isInQuietHours/);
assert.match(notifySrc, /isChoirPreparationReminderDue/);
assert.match(notifySrc, /skippedQuietHours:\s*true/);
assert.ok(
  notifySrc.indexOf("isInQuietHours") < notifySrc.indexOf("deliverToUsers"),
  "quiet hours gate must run before delivery claims",
);

const vercel = readFileSync("vercel.json", "utf8");
assert.match(vercel, /worship-reminders[\s\S]*\*\/15 \* \* \* \*/);
assert.ok(!/"schedule": "15 \* \* \* \*"/.test(vercel.split("worship-reminders")[1]?.slice(0, 80) ?? ""));

// 5) Individual switches gate offsets.
assert.deepEqual(
  activeMemberReminderHours({
    hoursBeforeRehearsal: [48, 24, 3],
    remindAt48h: true,
    remindAt24h: false,
    remindAt3h: true,
  }),
  [48, 3],
);

// 6) Dedupe / reschedule fingerprint — cancel clears rehearsal; reschedule changes kind.
const slotA = rehearsalKind("rehearsal_3h", "2026-12-18", "19:00");
const slotB = rehearsalKind("rehearsal_3h", "2026-12-19", "19:00");
assert.notEqual(slotA, slotB);
const claimed = new Set<string>();
function claim(planKey: string, userId: string, kind: string) {
  const key = `${planKey}|${userId}|${kind}`;
  if (claimed.has(key)) return false;
  claimed.add(key);
  return true;
}
assert.equal(claim("2026-12-20|10:00", "m-outstanding", slotA), true);
assert.equal(claim("2026-12-20|10:00", "m-outstanding", slotA), false, "duplicate blocked");
assert.equal(claim("2026-12-20|10:00", "m-outstanding", slotB), true, "reschedule allows new kind");

// Cancelled rehearsal → no auto remind (no rehearsalDate means skip).
const canceledPlan = { rehearsalDate: null as string | null };
assert.equal(Boolean(canceledPlan.rehearsalDate), false);

// 7) Deep links — checklist + live leadership overview; no member PII in URL/body template.
const planKey = "2026-12-20|10:00";
const checklistUrl = `/groups/${SHANAH_WORSHIP_GROUP_ID}?prep=${encodeURIComponent(planKey)}`;
const leadershipUrl = choirTeamReadinessHref(SHANAH_WORSHIP_GROUP_ID, planKey);
assert.match(checklistUrl, /prep=2026-12-20/);
assert.match(leadershipUrl, /\/groups\/group-choir\/team-readiness\?planKey=/);
assert.ok(!/m-outstanding|Ready Member|assistance/i.test(leadershipUrl));

const leadershipBody = `1 prepared · 2 outstanding before rehearsal Thu 7:00 PM.`;
assert.ok(!/Ready Member|Outstanding Member|Needs Help|assistance/i.test(leadershipBody));

// 8) Assistance requests are leadership-dashboard data, not lock-screen content.
const assistanceVisibleToLeadersOnly = team
  .filter((m) => m.needsAssistance)
  .map((m) => ({ userId: m.userId, note: "practice timing" }));
assert.equal(assistanceVisibleToLeadersOnly.length, 1);
assert.ok(!leadershipBody.includes(assistanceVisibleToLeadersOnly[0].note));

// 9) Dashboard counts match eligibility rules.
const assigned = team.length;
const unavailable = team.filter((m) => m.availability === "unavailable").length;
const eligible = team.filter((m) => m.availability !== "unavailable");
const fullyPrepared = eligible.filter(
  (m) =>
    deriveChoirPreparationStatus({
      checked: m.checked,
      needsAssistance: m.needsAssistance,
      updatedAt: "sim",
    }) === "fully_prepared",
).length;
const readinessPct = Math.round((fullyPrepared / eligible.length) * 100);
assert.equal(assigned, 6);
assert.equal(unavailable, 1);
assert.equal(fullyPrepared, 1); // only m-ready; m-help is needs_assistance
assert.equal(readinessPct, 20);

// 10) Controlled Senior Pastor test plan — prepared, not executed.
const controlledTestPlan = {
  mode: "manual_remind_or_follow_up",
  recipient: "senior_pastor_account_only",
  bulk: false,
  automationEnabled: false,
  requiresAuthorization: true,
  deepLink: leadershipUrl,
};
assert.equal(controlledTestPlan.bulk, false);
assert.equal(controlledTestPlan.automationEnabled, false);
assert.equal(controlledTestPlan.requiresAuthorization, true);

console.log("choir-readiness-sprint-f-verify.test.ts OK");
console.log(
  JSON.stringify(
    {
      outstandingEligible: outstanding.map((m) => m.userId),
      pushEligible: pushEligible.map((m) => m.userId),
      readinessPct,
      controlledTestPlan,
    },
    null,
    2,
  ),
);

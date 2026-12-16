import {
  CHOIR_PREPARATION_TASK_IDS,
  SHANAH_WORSHIP_GROUP_ID,
  choirPlanKey,
} from "@/lib/choir-group-constants";
import {
  clearChoirPreparationTasksForPlan,
  listChoirPreparationStatesForPlan,
} from "@/lib/choir-preparation-server";
import {
  deriveChoirPreparationStatus,
  emptyChoirPreparationState,
} from "@/lib/choir-preparation-status";
import { choirTeamReadinessHref } from "@/lib/choir-team-readiness-links";
import { denverParts } from "@/lib/communications/schedule";
import { inQuietHours } from "@/lib/covenant-partners/logic";
import { activeMemberReminderHours } from "@/lib/choir-preparation-reminder-hours";
import {
  claimChoirPreparationReminder,
  getChoirPreparationReminderSettings,
  recordChoirPreparationSchedulerRun,
  type ChoirPreparationReminderKind,
  CHOIR_PREPARATION_REMINDER_DEFAULTS,
} from "@/lib/stores/choir-preparation-reminders-db";
import { listChoirAvailabilityResponsesForGroupJson } from "@/lib/stores/choir-availability-json";
import { sendPushToUsers } from "@/lib/push-server";
import { combinePlanDateTime, rehearsalDateTimeLabel, type WorshipServicePlan } from "@/lib/worship-types";
import { listWorshipPlans } from "@/lib/worship-server";
import { canManageWorshipPlan } from "@/lib/worship-access-server";
import { getGroups } from "@/lib/group-server";
import { getUserById } from "@/lib/auth-server";
import type { PublicMember } from "@/lib/auth-types";

export { activeMemberReminderHours } from "@/lib/choir-preparation-reminder-hours";

const DENVER = "America/Denver";
/** Church quiet window (America/Denver) for automated preparation pushes. */
const QUIET_START = 21;
const QUIET_END = 8;
/**
 * Cron runs every 15 minutes. Accept reminders within ~20 minutes of the target
 * offset so a 3h window is reachable without hourly drift.
 */
const REMINDER_WINDOW_HOURS = 20 / 60;

function checklistUrl(plan: Pick<WorshipServicePlan, "serviceDate" | "serviceTime">) {
  const key = choirPlanKey(plan.serviceDate, plan.serviceTime);
  return `/groups/${SHANAH_WORSHIP_GROUP_ID}?prep=${encodeURIComponent(key)}`;
}

function leadershipOverviewUrl(planKey: string) {
  return choirTeamReadinessHref(SHANAH_WORSHIP_GROUP_ID, planKey);
}

function rehearsalKind(
  base: "rehearsal_48h" | "rehearsal_24h" | "rehearsal_3h" | "leadership_2h",
  plan: Pick<WorshipServicePlan, "rehearsalDate" | "rehearsalTime">,
): ChoirPreparationReminderKind {
  // Include rehearsal slot so reschedules can notify again; canceled rehearsals skip entirely.
  return `${base}@${plan.rehearsalDate ?? ""}|${plan.rehearsalTime ?? ""}` as ChoirPreparationReminderKind;
}

function kindForHours(
  hours: number,
  plan: Pick<WorshipServicePlan, "rehearsalDate" | "rehearsalTime">,
): ChoirPreparationReminderKind | null {
  if (hours === 48) return rehearsalKind("rehearsal_48h", plan);
  if (hours === 24) return rehearsalKind("rehearsal_24h", plan);
  if (hours === 3) return rehearsalKind("rehearsal_3h", plan);
  if (hours === 2) return rehearsalKind("leadership_2h", plan);
  return null;
}

function hoursUntilInDenver(target: Date, reference: Date) {
  return (target.getTime() - reference.getTime()) / (1000 * 60 * 60);
}

function withinReminderWindow(hoursUntil: number, targetHours: number) {
  return Math.abs(hoursUntil - targetHours) <= REMINDER_WINDOW_HOURS;
}

function isInQuietHours(reference: Date) {
  return inQuietHours(Number(denverParts(reference).hour), QUIET_START, QUIET_END);
}

async function unavailableMemberIds(plan: WorshipServicePlan) {
  const planKey = choirPlanKey(plan.serviceDate, plan.serviceTime);
  const rows = await listChoirAvailabilityResponsesForGroupJson(SHANAH_WORSHIP_GROUP_ID);
  const unavailable = new Set<string>();
  for (const row of rows) {
    const eventId = String(row.eventId ?? "");
    if (
      eventId !== planKey &&
      !eventId.includes(plan.serviceDate) &&
      !eventId.includes(plan.serviceDate.replace(/-/g, ""))
    ) {
      continue;
    }
    if (row.response === "unavailable") unavailable.add(row.memberId);
  }
  return unavailable;
}

async function outstandingMemberIds(plan: WorshipServicePlan) {
  const states = await listChoirPreparationStatesForPlan(
    choirPlanKey(plan.serviceDate, plan.serviceTime),
  );
  const byUser = new Map(states.map((row) => [row.userId, row.state]));
  const unavailable = await unavailableMemberIds(plan);
  return plan.team
    .filter((member) => {
      if (unavailable.has(member.userId)) return false;
      const state = byUser.get(member.userId) ?? emptyChoirPreparationState();
      const status = deriveChoirPreparationStatus(state);
      return status !== "fully_prepared";
    })
    .map((member) => member.userId);
}

async function deliverToUsers(input: {
  planKey: string;
  kind: ChoirPreparationReminderKind;
  userIds: string[];
  title: string;
  body: string;
  url: string;
}) {
  let claimed = 0;
  let duplicates = 0;
  const recipients: string[] = [];
  for (const userId of input.userIds) {
    const ok = await claimChoirPreparationReminder({
      planKey: input.planKey,
      userId,
      kind: input.kind,
    });
    if (!ok) {
      duplicates += 1;
      continue;
    }
    claimed += 1;
    recipients.push(userId);
  }
  if (recipients.length === 0) {
    return { claimed: 0, sent: 0, duplicates, skippedPref: 0, failed: 0, skippedNoDevice: 0 };
  }

  const push = await sendPushToUsers(
    recipients,
    {
      title: input.title,
      body: input.body,
      url: input.url,
    },
    "worship",
  );
  return {
    claimed,
    sent: push.sent,
    duplicates,
    skippedPref: push.skippedPrefUsers,
    failed: push.failedUsers,
    skippedNoDevice: push.skippedNoDeviceUsers,
  };
}

export async function notifyPreparationOnPublish(
  plan: WorshipServicePlan,
  _actor: { id: string; name: string },
) {
  const settings = await getChoirPreparationReminderSettings(SHANAH_WORSHIP_GROUP_ID);
  if (!settings.enabled || !settings.onPublish) {
    return { skipped: true as const, reason: "disabled" };
  }
  if (isInQuietHours(new Date())) {
    return { skipped: true as const, reason: "quiet_hours" };
  }
  const planKey = choirPlanKey(plan.serviceDate, plan.serviceTime);
  const unavailable = await unavailableMemberIds(plan);
  const userIds = plan.team
    .map((member) => member.userId)
    .filter((userId) => !unavailable.has(userId));
  return deliverToUsers({
    planKey,
    kind: "publish",
    userIds,
    title: "Worship preparation checklist",
    body: `A setlist was published for ${plan.serviceDate}. Open your preparation checklist.`,
    url: checklistUrl(plan),
  });
}

export async function notifyPreparationAfterSetlistChange(plan: WorshipServicePlan) {
  const planKey = choirPlanKey(plan.serviceDate, plan.serviceTime);
  await clearChoirPreparationTasksForPlan(planKey, [...CHOIR_PREPARATION_TASK_IDS]);
  const settings = await getChoirPreparationReminderSettings(SHANAH_WORSHIP_GROUP_ID);
  if (!settings.enabled) {
    return { skipped: true as const, reason: "disabled", clearedTasks: true };
  }
  if (isInQuietHours(new Date())) {
    return { skipped: true as const, reason: "quiet_hours", clearedTasks: true };
  }
  const unavailable = await unavailableMemberIds(plan);
  const userIds = plan.team
    .map((member) => member.userId)
    .filter((userId) => !unavailable.has(userId));
  return deliverToUsers({
    planKey,
    kind: "setlist_change",
    userIds,
    title: "Setlist updated — reconfirm preparation",
    body: "Assigned songs changed. Please reconfirm listening, practice, and notes.",
    url: checklistUrl(plan),
  });
}

export async function processChoirPreparationReminders(reference = new Date()) {
  const settings = await getChoirPreparationReminderSettings(SHANAH_WORSHIP_GROUP_ID);
  if (!settings.enabled) {
    const result = {
      enabled: false,
      remindersSent: 0,
      leadershipSummaries: 0,
      skippedQuietHours: false,
      duplicates: 0,
      failed: 0,
      skippedPref: 0,
      skippedNoDevice: 0,
      checkedPlans: 0,
    };
    await recordChoirPreparationSchedulerRun(SHANAH_WORSHIP_GROUP_ID, result);
    return result;
  }

  if (isInQuietHours(reference)) {
    const result = {
      enabled: true,
      remindersSent: 0,
      leadershipSummaries: 0,
      skippedQuietHours: true,
      duplicates: 0,
      failed: 0,
      skippedPref: 0,
      skippedNoDevice: 0,
      checkedPlans: 0,
      timezone: DENVER,
    };
    await recordChoirPreparationSchedulerRun(SHANAH_WORSHIP_GROUP_ID, result);
    return result;
  }

  const plans = (await listWorshipPlans({ status: "published" })).filter(
    (plan) => plan.rehearsalDate,
  );

  let remindersSent = 0;
  let leadershipSummaries = 0;
  let duplicates = 0;
  let failed = 0;
  let skippedPref = 0;
  let skippedNoDevice = 0;

  const memberHours = activeMemberReminderHours(settings);

  for (const plan of plans) {
    if (!plan.rehearsalDate) continue;
    const rehearsalAt = combinePlanDateTime(plan.rehearsalDate, plan.rehearsalTime || "19:00");
    const hoursUntil = hoursUntilInDenver(rehearsalAt, reference);
    if (hoursUntil <= 0) continue;

    const planKey = choirPlanKey(plan.serviceDate, plan.serviceTime);
    const outstanding = await outstandingMemberIds(plan);
    const whenLabel = rehearsalDateTimeLabel(plan.rehearsalDate, plan.rehearsalTime);

    for (const hours of memberHours) {
      const kind = kindForHours(hours, plan);
      if (!kind || String(kind).startsWith("leadership_")) continue;
      if (!withinReminderWindow(hoursUntil, hours)) continue;
      if (outstanding.length === 0) continue;
      const result = await deliverToUsers({
        planKey,
        kind,
        userIds: outstanding,
        title: "Preparation reminder",
        body: `Rehearsal ${whenLabel} is in about ${hours} hours. Complete outstanding preparation tasks.`,
        url: checklistUrl(plan),
      });
      remindersSent += result.sent;
      duplicates += result.duplicates;
      failed += result.failed;
      skippedPref += result.skippedPref;
      skippedNoDevice += result.skippedNoDevice;
    }

    const leadHours = settings.leadershipSummaryHoursBefore;
    if (
      settings.leadershipSummaryEnabled &&
      withinReminderWindow(hoursUntil, leadHours)
    ) {
      const groups = await getGroups();
      const group = groups.find((entry) => entry.id === SHANAH_WORSHIP_GROUP_ID);
      const leaderIds = [
        ...(group?.adminIds ?? []),
        ...(group?.assistantAdminIds ?? []),
      ];
      const uniqueLeaders = [...new Set(leaderIds)];
      if (uniqueLeaders.length > 0) {
        const readyCount = Math.max(0, plan.team.length - outstanding.length);
        const result = await deliverToUsers({
          planKey,
          kind: rehearsalKind("leadership_2h", plan),
          userIds: uniqueLeaders,
          title: "Team readiness summary",
          body: `${readyCount} prepared · ${outstanding.length} outstanding before rehearsal ${whenLabel}.`,
          url: leadershipOverviewUrl(planKey),
        });
        leadershipSummaries += result.sent;
        duplicates += result.duplicates;
        failed += result.failed;
        skippedPref += result.skippedPref;
        skippedNoDevice += result.skippedNoDevice;
      }
    }
  }

  const result = {
    enabled: true,
    timezone: DENVER,
    remindersSent,
    leadershipSummaries,
    skippedQuietHours: false,
    duplicates,
    failed,
    skippedPref,
    skippedNoDevice,
    checkedPlans: plans.length,
    windowHours: REMINDER_WINDOW_HOURS,
  };
  await recordChoirPreparationSchedulerRun(SHANAH_WORSHIP_GROUP_ID, result);
  return result;
}

export async function remindPendingPreparationMembers(input: {
  actor: PublicMember;
  plan: WorshipServicePlan;
  userIds?: string[];
}) {
  if (!(await canManageWorshipPlan(input.actor))) {
    throw new Error("Not authorized.");
  }
  const planKey = choirPlanKey(input.plan.serviceDate, input.plan.serviceTime);
  const outstanding = input.userIds?.length
    ? input.userIds
    : await outstandingMemberIds(input.plan);

  const day = new Date().toISOString().slice(0, 10);
  const dayKind = `manual_remind_${day}` as ChoirPreparationReminderKind;
  const result = await deliverToUsers({
    planKey,
    kind: dayKind,
    userIds: outstanding,
    title: "Preparation follow-up",
    body: "Your worship leader asked you to finish preparation for the upcoming service.",
    url: checklistUrl(input.plan),
  });

  return { ...result, recipients: outstanding.length };
}

export async function previewPreparationReminderCopy(plan: WorshipServicePlan) {
  const planKey = choirPlanKey(plan.serviceDate, plan.serviceTime);
  const outstanding = await outstandingMemberIds(plan);
  const settings = await getChoirPreparationReminderSettings(SHANAH_WORSHIP_GROUP_ID);
  const whenLabel = plan.rehearsalDate
    ? rehearsalDateTimeLabel(plan.rehearsalDate, plan.rehearsalTime)
    : null;
  return {
    publish: {
      title: "Worship preparation checklist",
      body: `A setlist was published for ${plan.serviceDate}. Open your preparation checklist.`,
      url: checklistUrl(plan),
    },
    rehearsal: whenLabel
      ? {
          title: "Preparation reminder",
          body: `Rehearsal ${whenLabel} — complete outstanding preparation tasks.`,
          url: checklistUrl(plan),
        }
      : null,
    leadership: whenLabel
      ? {
          title: "Team readiness summary",
          body: `${Math.max(0, plan.team.length - outstanding.length)} prepared · ${outstanding.length} outstanding before rehearsal ${whenLabel}.`,
          url: leadershipOverviewUrl(planKey),
        }
      : null,
    eligibleOutstandingCount: outstanding.length,
    assignedCount: plan.team.length,
    reminderOffsets: activeMemberReminderHours(settings),
    leadershipSummaryHoursBefore: settings.leadershipSummaryHoursBefore,
    defaults: CHOIR_PREPARATION_REMINDER_DEFAULTS,
  };
}

/** Resolve a PublicMember for optional follow-up personalization (unused in push body today). */
export async function loadMemberName(userId: string) {
  const user = await getUserById(userId);
  return user?.name?.trim() || "Team member";
}

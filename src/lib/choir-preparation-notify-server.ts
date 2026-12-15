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
import {
  claimChoirPreparationReminder,
  getChoirPreparationReminderSettings,
  type ChoirPreparationReminderKind,
} from "@/lib/stores/choir-preparation-reminders-db";
import { sendPushToUsersWithPushEnabled } from "@/lib/push-server";
import { combinePlanDateTime, rehearsalDateTimeLabel, type WorshipServicePlan } from "@/lib/worship-types";
import { worshipMemberServicePath } from "@/lib/worship-plan-links";
import { listWorshipPlans } from "@/lib/worship-server";
import { canManageWorshipPlan } from "@/lib/worship-access-server";
import { getGroups } from "@/lib/group-server";
import { getUserById } from "@/lib/auth-server";
import type { PublicMember } from "@/lib/auth-types";

const DENVER = "America/Denver";

function checklistUrl(plan: Pick<WorshipServicePlan, "serviceDate" | "serviceTime">) {
  const key = choirPlanKey(plan.serviceDate, plan.serviceTime);
  return `/groups/${SHANAH_WORSHIP_GROUP_ID}?prep=${encodeURIComponent(key)}`;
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
  // Absolute hours; rehearsal timestamps are stored as local civil date/time in America/Denver.
  return (target.getTime() - reference.getTime()) / (1000 * 60 * 60);
}

async function outstandingMemberIds(plan: WorshipServicePlan) {
  const states = await listChoirPreparationStatesForPlan(
    choirPlanKey(plan.serviceDate, plan.serviceTime),
  );
  const byUser = new Map(states.map((row) => [row.userId, row.state]));
  return plan.team
    .filter((member) => {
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
  const recipients: string[] = [];
  for (const userId of input.userIds) {
    const ok = await claimChoirPreparationReminder({
      planKey: input.planKey,
      userId,
      kind: input.kind,
    });
    if (!ok) continue;
    claimed += 1;
    recipients.push(userId);
  }
  if (recipients.length === 0) return { claimed: 0, sent: 0 };

  const push = await sendPushToUsersWithPushEnabled(recipients, {
    title: input.title,
    body: input.body,
    url: input.url,
  });
  return { claimed, sent: push.sent };
}

export async function notifyPreparationOnPublish(
  plan: WorshipServicePlan,
  _actor: { id: string; name: string },
) {
  const settings = await getChoirPreparationReminderSettings(SHANAH_WORSHIP_GROUP_ID);
  if (!settings.enabled || !settings.onPublish) {
    return { skipped: true as const, reason: "disabled" };
  }
  const planKey = choirPlanKey(plan.serviceDate, plan.serviceTime);
  const userIds = plan.team.map((member) => member.userId);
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
  const userIds = plan.team.map((member) => member.userId);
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
    return { enabled: false, remindersSent: 0, leadershipSummaries: 0 };
  }

  const plans = (await listWorshipPlans({ status: "published" })).filter(
    (plan) => plan.rehearsalDate,
  );

  let remindersSent = 0;
  let leadershipSummaries = 0;

  for (const plan of plans) {
    if (!plan.rehearsalDate) continue;
    const rehearsalAt = combinePlanDateTime(plan.rehearsalDate, plan.rehearsalTime || "19:00");
    const hoursUntil = hoursUntilInDenver(rehearsalAt, reference);
    if (hoursUntil <= 0) continue;

    const planKey = choirPlanKey(plan.serviceDate, plan.serviceTime);
    const outstanding = await outstandingMemberIds(plan);
    const whenLabel = rehearsalDateTimeLabel(plan.rehearsalDate, plan.rehearsalTime);

    for (const hours of settings.hoursBeforeRehearsal) {
      const kind = kindForHours(hours, plan);
      if (!kind || String(kind).startsWith("leadership_2h")) continue;
      // Window: within ~1 hour of the target offset (hourly cron).
      if (Math.abs(hoursUntil - hours) > 1.1) continue;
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
    }

    const leadHours = settings.leadershipSummaryHoursBefore;
    if (Math.abs(hoursUntil - leadHours) <= 1.1) {
      const groups = await getGroups();
      const group = groups.find((entry) => entry.id === SHANAH_WORSHIP_GROUP_ID);
      const leaderIds = [
        ...(group?.adminIds ?? []),
        ...(group?.assistantAdminIds ?? []),
      ];
      const uniqueLeaders = [...new Set(leaderIds)];
      if (uniqueLeaders.length > 0) {
        const readyPct =
          plan.team.length > 0
            ? Math.round(((plan.team.length - outstanding.length) / plan.team.length) * 100)
            : 0;
        const result = await deliverToUsers({
          planKey,
          kind: rehearsalKind("leadership_2h", plan),
          userIds: uniqueLeaders,
          title: "Team readiness summary",
          body: `${readyPct}% fully prepared · ${outstanding.length} still outstanding before rehearsal ${whenLabel}.`,
          url: `/groups/${SHANAH_WORSHIP_GROUP_ID}/team-readiness?planKey=${encodeURIComponent(planKey)}`,
        });
        leadershipSummaries += result.sent;
      }
    }
  }

  return {
    enabled: true,
    timezone: DENVER,
    remindersSent,
    leadershipSummaries,
    checkedPlans: plans.length,
  };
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
  return {
    publish: {
      title: "Worship preparation checklist",
      body: `A setlist was published for ${plan.serviceDate}. Open your preparation checklist.`,
      url: checklistUrl(plan),
    },
    rehearsal: plan.rehearsalDate
      ? {
          title: "Preparation reminder",
          body: `Rehearsal ${rehearsalDateTimeLabel(plan.rehearsalDate, plan.rehearsalTime)} — complete outstanding preparation tasks.`,
          url: checklistUrl(plan),
        }
      : null,
  };
}

/** Resolve a PublicMember for optional follow-up personalization (unused in push body today). */
export async function loadMemberName(userId: string) {
  const user = await getUserById(userId);
  return user?.name?.trim() || "Team member";
}

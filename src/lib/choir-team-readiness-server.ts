import type { PublicMember } from "@/lib/auth-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserById } from "@/lib/auth-server";
import {
  CHOIR_PREPARATION_TASK_ITEMS,
  SHANAH_WORSHIP_GROUP_ID,
  choirPlanKey,
} from "@/lib/choir-group-constants";
import {
  getChoirPreparationState,
  listChoirPreparationStatesForPlan,
} from "@/lib/choir-preparation-server";
import {
  deriveChoirPreparationStatus,
  emptyChoirPreparationState,
  choirPreparationStatusLabel,
  preparationTaskProgress,
} from "@/lib/choir-preparation-status";
import { choirTeamReadinessHref } from "@/lib/choir-team-readiness-links";
import {
  getChoirPreparationReminderSettings,
  listChoirPreparationReminderDeliveries,
} from "@/lib/stores/choir-preparation-reminders-db";
import { listChoirAvailabilityResponsesForGroupJson } from "@/lib/stores/choir-availability-json";
import { getPastoralRoleAssignments } from "@/lib/pastoral-roles-server";
import { canManageWorshipPlan } from "@/lib/worship-access-server";
import { worshipServiceDisplayTitle } from "@/lib/worship-display-title";
import { listWorshipPlans } from "@/lib/worship-server";
import type { WorshipServicePlan } from "@/lib/worship-types";
import type {
  ChoirTeamReadinessMemberRow,
  ChoirTeamReadinessOverview,
} from "@/lib/choir-team-readiness-types";
import { isLinkedWorshipTeamMember } from "@/lib/worship-team-link";

function comparePlan(a: WorshipServicePlan, b: WorshipServicePlan) {
  return `${a.serviceDate}T${a.serviceTime}`.localeCompare(`${b.serviceDate}T${b.serviceTime}`);
}

function memberChecklistHref(plan: WorshipServicePlan) {
  return `/groups/${SHANAH_WORSHIP_GROUP_ID}?prep=${encodeURIComponent(choirPlanKey(plan.serviceDate, plan.serviceTime))}#weekly-preparation`;
}

const VOCAL_HINTS = ["soprano", "alto", "tenor", "bass", "vocal", "choir", "worship"];
const INSTRUMENT_HINTS = [
  "guitar",
  "piano",
  "keys",
  "drums",
  "bass",
  "violin",
  "sax",
  "trumpet",
  "flute",
  "percussion",
  "instrument",
];

function classifyPart(partRole: string | null | undefined, role: string) {
  const raw = (partRole || role || "").trim();
  const lower = raw.toLowerCase();
  const vocal = VOCAL_HINTS.some((hint) => lower.includes(hint)) ? raw : null;
  const instrument =
    !vocal && INSTRUMENT_HINTS.some((hint) => lower.includes(hint)) ? raw : role === "musician" ? raw || "Musician" : null;
  return {
    vocalSection: vocal,
    instrument: instrument && instrument !== vocal ? instrument : role === "musician" ? instrument : null,
  };
}

export async function assertCanViewTeamReadiness(user: PublicMember | null) {
  if (!user) return false;
  if (await canManageWorshipPlan(user)) return true;
  if (await canManageAsAdmin(user)) return true;
  const pastoral = await getPastoralRoleAssignments();
  return pastoral.seniorPastorUserId === user.id;
}

export async function buildChoirTeamReadinessOverview(
  user: PublicMember,
  groupId: string,
  planKey?: string | null,
): Promise<ChoirTeamReadinessOverview | null> {
  if (groupId !== SHANAH_WORSHIP_GROUP_ID) return null;
  if (!(await assertCanViewTeamReadiness(user))) return null;

  const since = new Date();
  since.setDate(since.getDate() - 14);
  const sinceIso = since.toISOString().slice(0, 10);

  const plans = (await listWorshipPlans({ since: sinceIso }))
    .filter((plan) => plan.status === "published")
    .sort(comparePlan);

  if (plans.length === 0) return null;

  let plan = plans[0];
  if (planKey) {
    const match = plans.find((entry) => choirPlanKey(entry.serviceDate, entry.serviceTime) === planKey);
    if (match) plan = match;
  }

  const activeKey = choirPlanKey(plan.serviceDate, plan.serviceTime);
  const states = await listChoirPreparationStatesForPlan(activeKey);
  const stateByUser = new Map(states.map((row) => [row.userId, row.state]));

  const availabilityRows = await listChoirAvailabilityResponsesForGroupJson(groupId);
  const availabilityByUser = new Map<string, "available" | "unavailable" | "maybe" | "not_responded">();
  for (const row of availabilityRows) {
    const eventId = String(row.eventId ?? "");
    if (
      eventId !== activeKey &&
      !eventId.includes(plan.serviceDate) &&
      !eventId.includes(plan.serviceDate.replace(/-/g, ""))
    ) {
      continue;
    }
    const status = row.response;
    if (status === "available" || status === "unavailable" || status === "maybe") {
      availabilityByUser.set(row.memberId, status);
    }
  }

  const taskBreakdown = CHOIR_PREPARATION_TASK_ITEMS.map((item) => ({
    id: item.id,
    label: item.label,
    completedCount: 0,
  }));

  const photoEntries = await Promise.all(
    plan.team.map(async (member) => {
      try {
        const account = await getUserById(member.userId);
        return [member.userId, account?.avatarUrl?.trim() || null] as const;
      } catch {
        return [member.userId, null] as const;
      }
    }),
  );
  const photoByUser = new Map(photoEntries);

  const members: ChoirTeamReadinessMemberRow[] = plan.team.map((member) => {
    const state = stateByUser.get(member.userId) ?? emptyChoirPreparationState();
    const status = deriveChoirPreparationStatus(state);
    const progress = preparationTaskProgress(state.checked);
    for (const task of CHOIR_PREPARATION_TASK_ITEMS) {
      if (state.checked.includes(task.id)) {
        const bucket = taskBreakdown.find((entry) => entry.id === task.id);
        if (bucket) bucket.completedCount += 1;
      }
    }
    const availabilityStatus: ChoirTeamReadinessMemberRow["availabilityStatus"] =
      availabilityByUser.get(member.userId) ?? "unknown";
    const unavailable = availabilityStatus === "unavailable";
    const linked = isLinkedWorshipTeamMember(member);
    const parts = classifyPart(member.partRole, member.role);
    return {
      userId: member.userId,
      name: member.name,
      role: member.role,
      partRole: member.partRole ?? null,
      photoUrl: linked
        ? photoByUser.get(member.userId) ?? member.photoUrl ?? null
        : member.photoUrl ?? null,
      vocalSection: parts.vocalSection,
      instrument: parts.instrument,
      status: linked ? status : ("not_responded" as const),
      statusLabel: linked
        ? choirPreparationStatusLabel(status)
        : "Unlinked guest — not eligible for reminders",
      taskDoneCount: linked ? progress.doneCount : 0,
      taskTotalCount: progress.totalCount,
      availabilityConfirmed: linked && state.checked.includes("availability"),
      availabilityStatus: linked ? availabilityStatus : "unknown",
      needsAssistance: linked ? state.needsAssistance : false,
      assistanceNote: linked ? state.assistanceNote : null,
      assistanceFocus: linked ? state.assistanceFocus : null,
      updatedAt: linked ? state.updatedAt : null,
      eligibleForReadinessPct: linked && !unavailable,
    };
  });

  const eligible = members.filter((row) => row.eligibleForReadinessPct);
  const fullyPrepared = eligible.filter((row) => row.status === "fully_prepared").length;
  const needsAssistance = members.filter((row) => row.status === "needs_assistance").length;
  const notResponded = eligible.filter((row) => row.status === "not_responded").length;
  const stillPreparing = eligible.filter(
    (row) => row.status === "in_progress" || row.status === "not_started",
  ).length;
  const unavailableSeparated = members.filter((row) => !row.eligibleForReadinessPct).length;
  const overallReadinessPct =
    eligible.length > 0 ? Math.round((fullyPrepared / eligible.length) * 100) : 0;

  const lastUpdatedAt =
    members
      .map((row) => row.updatedAt)
      .filter(Boolean)
      .sort()
      .at(-1) ?? null;

  const reminderSettings = await getChoirPreparationReminderSettings(groupId);
  const deliveries = await listChoirPreparationReminderDeliveries(activeKey);

  const history = await Promise.all(
    plans.slice(0, 8).map(async (entry) => {
      const key = choirPlanKey(entry.serviceDate, entry.serviceTime);
      const entryStates = await listChoirPreparationStatesForPlan(key);
      const byUser = new Map(entryStates.map((row) => [row.userId, row.state]));
      let ready = 0;
      let eligibleCount = 0;
      for (const member of entry.team) {
        eligibleCount += 1;
        const state = byUser.get(member.userId) ?? emptyChoirPreparationState();
        if (deriveChoirPreparationStatus(state) === "fully_prepared") ready += 1;
      }
      return {
        planKey: key,
        serviceDate: entry.serviceDate,
        serviceTime: entry.serviceTime,
        title: worshipServiceDisplayTitle(entry),
        overallReadinessPct: eligibleCount > 0 ? Math.round((ready / eligibleCount) * 100) : 0,
        href: choirTeamReadinessHref(groupId, key),
      };
    }),
  );

  const vocalSections = [...new Set(members.map((m) => m.vocalSection).filter(Boolean))] as string[];
  const instruments = [...new Set(members.map((m) => m.instrument).filter(Boolean))] as string[];
  const roles = [...new Set(members.map((m) => m.role).filter(Boolean))];

  return {
    groupId,
    planKey: activeKey,
    serviceDate: plan.serviceDate,
    serviceTime: plan.serviceTime,
    serviceTitle: worshipServiceDisplayTitle(plan),
    rehearsalDate: plan.rehearsalDate ?? null,
    rehearsalTime: plan.rehearsalTime ?? null,
    checklistHref: memberChecklistHref(plan),
    totalAssigned: members.length,
    fullyPrepared,
    stillPreparing,
    notResponded,
    needsAssistance,
    unavailableSeparated,
    overallReadinessPct,
    taskBreakdown,
    members,
    filterOptions: { vocalSections, instruments, roles },
    lastUpdatedAt,
    reminderSettings: {
      enabled: reminderSettings.enabled,
      onPublish: reminderSettings.onPublish,
      remindAt48h: reminderSettings.remindAt48h,
      remindAt24h: reminderSettings.remindAt24h,
      remindAt3h: reminderSettings.remindAt3h,
      leadershipSummaryEnabled: reminderSettings.leadershipSummaryEnabled,
      hoursBeforeRehearsal: reminderSettings.hoursBeforeRehearsal,
      leadershipSummaryHoursBefore: reminderSettings.leadershipSummaryHoursBefore,
      lastSchedulerAt: reminderSettings.lastSchedulerAt,
      lastSchedulerResult: reminderSettings.lastSchedulerResult,
    },
    recipientPreview: {
      assignedCount: members.length,
      eligibleOutstandingCount: eligible.filter((row) => row.status !== "fully_prepared").length,
      unavailableCount: unavailableSeparated,
      fullyPreparedCount: fullyPrepared,
    },
    deliveryHistory: deliveries.map((row) => ({
      id: row.id,
      planKey: row.planKey,
      userId: row.userId,
      kind: row.kind,
      sentAt: row.sentAt.toISOString(),
    })),
    history,
    automationApproved: reminderSettings.enabled,
  };
}

export async function getMemberPreparationForPlan(userId: string, planKey: string) {
  return getChoirPreparationState(userId, planKey);
}

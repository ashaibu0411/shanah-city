import type { PublicMember } from "@/lib/auth-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getGroupDetail } from "@/lib/group-server";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";
import { listChoirAnnouncementFeed, listStoredChoirAnnouncementFeed } from "@/lib/choir-announcements-server";
import { choirConnectHref } from "@/lib/choir-connect-links";
import { getGroupChatInboxForUser } from "@/lib/group-chat-server";
import { memberHasFullGroupAccess } from "@/lib/ministry-readiness-server";
import { canManageGroupEvents } from "@/lib/group-permissions-server";
import { choirCalendarRehearsalsHref } from "@/lib/choir-calendar-links";
import {
  SHANAH_WORSHIP_GROUP_ID,
  choirPlanKey,
} from "@/lib/choir-group-constants";
import type {
  ChoirAnnouncementView,
  ChoirAssignmentView,
  ChoirHomeDashboard,
  ChoirRehearsalView,
} from "@/lib/choir-dashboard-types";
import {
  getChoirPreparationState,
  setChoirPreparationChecked,
} from "@/lib/choir-preparation-server";
import {
  deriveChoirPreparationStatus,
  emptyChoirPreparationState,
} from "@/lib/choir-preparation-status";
import { userHasAvailabilityResponseForPlan } from "@/lib/choir-preparation-availability-sync";
import { churchEventOccurrenceDate } from "@/lib/home-upcoming-events";
import { publicEventVisible } from "@/lib/event-presentation";
import { eventClock, studioAgenda, studioEventView } from "@/lib/worship-studio-calendar";
import type { ChurchEvent } from "@/lib/types";
import { getEvents } from "@/lib/event-server";
import { site } from "@/lib/site";
import { listWorshipPlans } from "@/lib/worship-server";
import { canManageWorshipPlan } from "@/lib/worship-access-server";
import { worshipServiceDisplayTitle } from "@/lib/worship-display-title";
import {
  serviceDateTimeLabel,
  worshipPartLabel,
  worshipRoleLabel,
  worshipTimeLabel,
  type WorshipServicePlan,
  type WorshipTeamMember,
} from "@/lib/worship-types";

import { getZonedDateParts, wallClockInTimeZoneToInstant } from "@/lib/denver-time";

function combinePlanDateTime(date: string, time: string) {
  return wallClockInTimeZoneToInstant(date, time || "19:00") ?? new Date(NaN);
}

function worshipHref(plan: Pick<WorshipServicePlan, "serviceDate" | "serviceTime">) {
  return `/worship?date=${encodeURIComponent(plan.serviceDate)}&time=${encodeURIComponent(plan.serviceTime)}`;
}

function memberRoleLabel(member: WorshipTeamMember) {
  const base = worshipRoleLabel(member.role);
  if (member.partRole?.trim()) {
    const part = worshipPartLabel(member.partRole);
    if (member.role === "singer") {
      return `Vocals (${part})`;
    }
    return `${base} (${part})`;
  }
  return base;
}

function planToAssignmentView(
  plan: WorshipServicePlan,
  userId: string,
  isPersonal: boolean,
): ChoirAssignmentView {
  const mine = plan.team.find((member) => member.userId === userId);
  return {
    planKey: choirPlanKey(plan.serviceDate, plan.serviceTime),
    serviceDate: plan.serviceDate,
    serviceTime: plan.serviceTime,
    title: worshipServiceDisplayTitle(plan),
    dateTimeLabel: serviceDateTimeLabel(plan.serviceDate, plan.serviceTime),
    location: site.heroChurchName,
    roleLabel: isPersonal && mine ? memberRoleLabel(mine) : null,
    songCount: plan.songs.length,
    worshipHref: worshipHref(plan),
    isPersonal,
  };
}

function isLeaderRehearsalEvent(title: string) {
  return title.toLowerCase().includes("rehearsal");
}

function pickLeaderScheduledRehearsals(events: ChurchEvent[], now: Date) {
  const results: Array<{ when: number; view: ChoirRehearsalView }> = [];

  for (const event of events) {
    if (!publicEventVisible(event)) continue;
    const dateKey = churchEventOccurrenceDate(event, getZonedDateParts(now).dateKey);
    if (!dateKey || !isLeaderRehearsalEvent(event.title ?? "")) continue;

    const planTime = eventClock(event.time ?? "");
    if (!planTime || /cancelled|canceled/i.test(event.title)) continue;
    const when = combinePlanDateTime(dateKey, planTime).getTime();
    if (!Number.isFinite(when) || when < now.getTime()) continue;

    const date = new Date(`${dateKey}T12:00:00`);
    results.push({
      when,
      view: {
        id: `group-event-rehearsal-${event.id}`,
        title: event.title.trim() || "Worship rehearsal",
        dateLabel: date.toLocaleDateString(undefined, {
          weekday: "long",
          month: "short",
          day: "numeric",
        }),
        timeLabel: event.time?.trim() || "Time TBD",
        location: event.location?.trim() || site.heroChurchName,
        notes: event.rsvpInstructions?.trim() || undefined,
        source: "group-event",
        calendarHref: choirCalendarRehearsalsHref(SHANAH_WORSHIP_GROUP_ID),
      },
    });
  }

  return results;
}

function pickPlanScheduledRehearsals(
  plans: WorshipServicePlan[],
  now: Date,
): Array<{ when: number; view: ChoirRehearsalView }> {
  return plans
    .filter((plan) => plan.rehearsalDate && plan.status === "published")
    .map((plan) => ({
      plan,
      when: combinePlanDateTime(plan.rehearsalDate!, plan.rehearsalTime || "19:00").getTime(),
    }))
    .filter((entry) => entry.when >= now.getTime())
    .map(({ plan, when }) => {
      const date = new Date(`${plan.rehearsalDate!}T12:00:00`);
      return {
        when,
        view: {
          id: `plan-rehearsal-${plan.serviceDate}-${plan.serviceTime}`,
          title: `Rehearsal for ${worshipServiceDisplayTitle(plan)}`,
          dateLabel: date.toLocaleDateString(undefined, {
            weekday: "long",
            month: "short",
            day: "numeric",
          }),
          timeLabel: plan.rehearsalTime ? worshipTimeLabel(plan.rehearsalTime) : "Time TBD",
          location: site.heroChurchName,
          notes: plan.rehearsalNotes?.trim() || undefined,
          source: "worship-plan" as const,
          calendarHref: choirCalendarRehearsalsHref(SHANAH_WORSHIP_GROUP_ID),
        },
      };
    });
}

export async function buildChoirHomeDashboard(
  user: PublicMember,
  groupId: string,
): Promise<ChoirHomeDashboard | null> {
  if (groupId !== SHANAH_WORSHIP_GROUP_ID) {
    return null;
  }

  const group = await getGroupDetail(groupId, user.id);
  const isSiteAdmin = await canManageAsAdmin(user);
  if (!group?.isMember && !isSiteAdmin) {
    return null;
  }

  if (group?.isMember && (await isMemberTrainingRequired(user.id, group))) {
    return null;
  }

  const canManage = await canManageWorshipPlan(user);
  const canManageSchedule = await canManageGroupEvents(user, groupId);
  const now = new Date();

  const [churchEvents, choirEvents, plans] = await Promise.all([
    getEvents({ groupId: null }), getEvents({ groupId }), listWorshipPlans({ status: "published" }),
  ]);
  const agenda = studioAgenda([...churchEvents, ...choirEvents], plans, now);
  const nextPublished = agenda.next?.plan;
  const nextPersonal = agenda.activePlans.find(plan => plan.team.some(member => member.userId === user.id));
  const assignment = nextPersonal ? planToAssignmentView(nextPersonal, user.id, true) : null;
  const upcomingServicePreview = nextPublished && nextPublished !== nextPersonal
    ? planToAssignmentView(nextPublished, user.id, false) : null;
  const nextService = nextPublished === nextPersonal ? assignment : upcomingServicePreview;
  const candidates = [
    ...pickLeaderScheduledRehearsals(choirEvents, now),
    ...pickPlanScheduledRehearsals(agenda.activePlans, now),
  ].filter(entry => !agenda.replacesRehearsal(entry.when) && (!agenda.next || entry.when < agenda.next.when))
    .sort((a, b) => a.when - b.when);
  const rehearsal = candidates[0]?.view ?? null;

  const feed = await listChoirAnnouncementFeed(groupId, 3);
  const announcements: ChoirAnnouncementView[] = feed.map((item) => ({
    id: item.id,
    title: item.title,
    authorName: item.authorName,
    excerpt: item.excerpt,
    createdAt: item.createdAt,
    detailHref: item.detailHref,
    isSample: item.isSample,
  }));

  const preparationPlanKey =
    nextService?.planKey ?? assignment?.planKey ?? null;
  let preparationState = emptyChoirPreparationState();
  if (preparationPlanKey) {
    try {
      preparationState = await getChoirPreparationState(user.id, preparationPlanKey);
      if (
        !preparationState.checked.includes("availability") &&
        (await userHasAvailabilityResponseForPlan(user, groupId, preparationPlanKey))
      ) {
        const checked = await setChoirPreparationChecked(
          user.id,
          preparationPlanKey,
          "availability",
          true,
        );
        preparationState = { ...preparationState, checked };
      }
    } catch (error) {
      console.error("[choir-home] preparation load failed", error);
      preparationState = emptyChoirPreparationState();
    }
  }
  const preparationChecked = preparationState.checked;

  const rehearsalRoomHref = (() => {
    const target = nextService ?? assignment;
    if (target) {
      const params = new URLSearchParams({
        date: target.serviceDate,
        time: String(target.serviceTime),
      });
      return `/groups/${SHANAH_WORSHIP_GROUP_ID}/rehearsal?${params.toString()}`;
    }
    return `/groups/${SHANAH_WORSHIP_GROUP_ID}/rehearsal`;
  })();

  const chatAccess = group ? await memberHasFullGroupAccess(user.id, groupId) : { allowed: false as const };
  const canAccessTeamChat = chatAccess.allowed;

  const teamConnectChatHref = choirConnectHref(groupId, "chat");

  let chatUnreadCount = 0;
  if (canAccessTeamChat) {
    const inbox = await getGroupChatInboxForUser(user.id);
    chatUnreadCount = inbox.find((row) => row.groupId === groupId)?.unreadCount ?? 0;
  }

  const storedAnnouncements = await listStoredChoirAnnouncementFeed(groupId);
  const pinnedRow = storedAnnouncements.find((row) => row.pinned && !row.isSample);
  const pinnedLeadershipAnnouncement = pinnedRow
    ? {
        id: pinnedRow.id,
        title: pinnedRow.title,
        excerpt: pinnedRow.excerpt,
        authorName: pinnedRow.authorName,
        createdAt: pinnedRow.createdAt,
        detailHref: `${choirConnectHref(groupId, "announcements")}#announcement-${encodeURIComponent(pinnedRow.id)}`,
      }
    : null;

  const chatContext =
    group && canAccessTeamChat
      ? {
          groupId: group.id,
          groupName: group.name,
          groupCategory: group.category,
          groupIconUrl: group.iconUrl,
          groupUpdatedAt: group.updatedAt,
          userId: user.id,
          memberCount: group.members.length,
          participants: group.members.map((member) => ({
            id: member.id,
            name: member.name,
            isLeader: member.isAdmin || member.isAssistantLeader,
            subtitle: member.isAdmin
              ? "Leader"
              : member.isAssistantLeader
                ? "Assistant leader"
                : undefined,
          })),
        }
      : null;

  const announcementsWithoutPinnedDuplicate = pinnedLeadershipAnnouncement
    ? announcements.filter((item) => item.id !== pinnedLeadershipAnnouncement.id)
    : announcements;

  return {
    assignment,
    nextService,
    nextEvent: agenda.next ? studioEventView(agenda.next) : null,
    upcomingServicePreview,
    rehearsal,
    announcements: announcementsWithoutPinnedDuplicate,
    pinnedLeadershipAnnouncement,
    chatContext,
    teamConnectChatHref,
    chatUnreadCount,
    canAccessTeamChat,
    preparationPlanKey,
    preparationChecked,
    preparationNeedsAssistance: preparationState.needsAssistance,
    preparationAssistanceNote: preparationState.assistanceNote,
    preparationAssistanceFocus: preparationState.assistanceFocus,
    preparationStatus: deriveChoirPreparationStatus(preparationState),
    canManageSchedule,
    canManageWorship: canManage,
    rehearsalRoomHref,
  };
}

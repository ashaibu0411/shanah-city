import { randomUUID } from "crypto";
import type { PublicMember } from "@/lib/auth-types";
import { daysUntilAnniversary, marriageDuration } from "@/lib/couple-anniversary-utils";
import { listAcademyForMember } from "@/lib/couple-academy-server";
import { getCoupleCalendarForUser } from "@/lib/couple-calendar-server";
import { getDailyChallenge } from "@/lib/couple-daily-server";
import { getDateNightHubForUser } from "@/lib/couple-date-night-server";
import { getCoupleGamesHome } from "@/lib/couple-game-engine-server";
import { peekKnowSpouseForDashboard } from "@/lib/couple-game-state-server";
import { getCoupleLoveNotesForUser } from "@/lib/couple-love-note-server";
import { getCoupleMarriageGoalsForUser } from "@/lib/couple-marriage-goal-server";
import { listMarriageLibrary } from "@/lib/couple-marriage-library-server";
import { getCouplesHubOverview } from "@/lib/couples-hub-server";
import { useDatabase } from "@/lib/use-database";
import * as academyDb from "@/lib/stores/couple-academy-db";
import * as academyJson from "@/lib/stores/couple-academy-json";
import * as layoutDb from "@/lib/stores/couple-dashboard-db";
import * as layoutJson from "@/lib/stores/couple-dashboard-json";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { DASHBOARD_SECTIONS, type DashboardSectionId } from "@/lib/couple-dashboard-sections";

const layoutStore = () => (useDatabase() ? layoutDb : layoutJson);
const academyStore = () => (useDatabase() ? academyDb : academyJson);

export { DASHBOARD_SECTIONS };
export type { DashboardSectionId };

const SECTION_IDS = new Set<string>(DASHBOARD_SECTIONS.map((item) => item.id));

export type DashboardActivity = {
  id: string;
  label: string;
  href: string;
};

async function quiet<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await work();
  } catch {
    return fallback;
  }
}

function cleanOrder(value: unknown) {
  const incoming = Array.isArray(value) ? value.map((item) => String(item)) : [];
  const next = incoming.filter((id, index) => SECTION_IDS.has(id) && incoming.indexOf(id) === index);
  for (const section of DASHBOARD_SECTIONS) {
    if (!next.includes(section.id)) next.push(section.id);
  }
  return next as DashboardSectionId[];
}

function cleanHidden(value: unknown) {
  const incoming = Array.isArray(value) ? value.map((item) => String(item)) : [];
  return incoming.filter((id, index) => SECTION_IDS.has(id) && incoming.indexOf(id) === index) as DashboardSectionId[];
}

async function layoutFor(userId: string) {
  const row = await layoutStore().getDashboardLayout(userId);
  return {
    order: cleanOrder(row ? JSON.parse(row.orderJson) : []),
    hidden: cleanHidden(row ? JSON.parse(row.hiddenJson) : []),
  };
}

export async function saveDashboardLayout(user: PublicMember, input: { order?: unknown; hidden?: unknown; restore?: boolean }) {
  await assertActiveCoupleWorkspace(user);
  const order = input.restore ? cleanOrder([]) : cleanOrder(input.order);
  const hidden = input.restore ? [] : cleanHidden(input.hidden);
  await layoutStore().saveDashboardLayout({
    id: randomUUID(),
    userId: user.id,
    orderJson: JSON.stringify(order),
    hiddenJson: JSON.stringify(hidden),
    updatedAt: new Date().toISOString(),
  });
  return layoutFor(user.id);
}

function durationLabel(date: string | undefined) {
  if (!date) return null;
  const span = marriageDuration(date);
  if (!span) return null;
  const parts = [
    span.years ? `${span.years} ${span.years === 1 ? "year" : "years"}` : "",
    span.months ? `${span.months} ${span.months === 1 ? "month" : "months"}` : "",
    `${span.days} ${span.days === 1 ? "day" : "days"}`,
  ].filter(Boolean);
  return parts.join(", ");
}

export async function getMarriageDashboard(user: PublicMember) {
  const overview = await getCouplesHubOverview(user);
  const layout = await layoutFor(user.id);
  if (!overview.hasActiveLink) {
    return {
      linked: false,
      pendingIncoming: Boolean(overview.pendingIncomingInvite),
      partnerName: "",
      anniversaryDate: null,
      marriedLabel: null,
      countdownDays: null,
      activities: [] as DashboardActivity[],
      loveSpace: { notes: 0, studio: 0, games: "", calendar: "" },
      challenge: null,
      nextPlan: null,
      devotion: null,
      academy: { preparing: true, message: "Marriage Academy courses are being prepared. Nothing is available to begin yet.", continueHref: "", continueTitle: "" },
      layout,
      isPowerCouplesMember: overview.isPowerCouplesMember,
    };
  }

  const [notes, games, calendar, dates, goals, daily, academy, devotion, know, sharedAssignments, link] = await Promise.all([
    quiet(() => getCoupleLoveNotesForUser(user), { coupleLinkId: "", notes: [], unreadCount: 0 }),
    quiet(() => getCoupleGamesHome(user), null),
    quiet(() => getCoupleCalendarForUser(user), null),
    quiet(() => getDateNightHubForUser(user), null),
    quiet(() => getCoupleMarriageGoalsForUser(user), null),
    quiet(() => getDailyChallenge(user), null),
    quiet(() => listAcademyForMember(user), null),
    quiet(() => listMarriageLibrary(user), null),
    quiet(() => peekKnowSpouseForDashboard(user), null),
    quiet(async () => {
      const workspace = await assertActiveCoupleWorkspace(user);
      return academyStore().listSharedAssignmentsForCouple(workspace.id);
    }, []),
    quiet(() => assertActiveCoupleWorkspace(user), null),
  ]);

  const unreadStudio = notes.notes.filter((note) => note.isUnread && note.studio).length;
  const now = Date.now();
  const upcoming = (calendar?.items ?? [])
    .map((item) => ({ item, time: new Date(item.startAt).getTime() }))
    .filter((entry) => !Number.isNaN(entry.time) && entry.time >= now - 60_000)
    .sort((a, b) => a.time - b.time);
  const nextEvent = upcoming[0]?.item ?? null;
  const dateInvite = dates?.upcoming.find((plan) => plan.canAcceptSurprise) ?? null;
  const nextDate = dates?.upcoming
    .filter((plan) => plan.scheduledAt && new Date(plan.scheduledAt).getTime() >= now - 60_000)
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))[0] ?? dates?.upcoming[0] ?? null;
  const goalInvite = goals?.goals.find((goal) => goal.visibility === "pending" && goal.createdBy !== user.id) ?? null;
  const assignmentWaiting = sharedAssignments.some((row) => row.userId !== user.id);
  const unreadDevotion = devotion?.items.find((item) => !item.mineRead) ?? null;

  const activities: DashboardActivity[] = [];
  if (notes.unreadCount > 0) {
    activities.push({
      id: "notes",
      label: notes.unreadCount === 1 ? "1 unread love note" : `${notes.unreadCount} unread love notes`,
      href: "/couples/marriage/love-notes",
    });
  }
  if (unreadStudio > 0) {
    activities.push({
      id: "studio",
      label: unreadStudio === 1 ? "A new Love Studio card" : `${unreadStudio} new Love Studio cards`,
      href: "/couples/marriage/love-notes",
    });
  }
  for (const invitation of games?.invitations ?? []) {
    activities.push({ id: `game-${invitation.id}`, label: `Game invitation: ${invitation.title}`, href: `/couples/marriage/games?session=${invitation.id}` });
  }
  if (know?.phase === "answer" || know?.phase === "consent") {
    activities.push({ id: "know-spouse", label: "Your turn in Know Your Spouse", href: "/couples/marriage/games" });
  }
  if (games?.continueSession) {
    activities.push({
      id: `continue-${games.continueSession.id}`,
      label: `Continue ${games.continueSession.title}`,
      href: `/couples/marriage/games?session=${games.continueSession.id}`,
    });
  }
  if (nextEvent) {
    activities.push({ id: `event-${nextEvent.id}`, label: nextEvent.title || "Upcoming plan", href: "/couples/marriage/calendar" });
  }
  if (dateInvite) {
    activities.push({ id: `date-${dateInvite.id}`, label: "A date night invitation is waiting", href: "/couples/marriage/date-night" });
  }
  if (goalInvite) {
    activities.push({ id: `goal-${goalInvite.id}`, label: "A shared goal invitation is waiting", href: "/couples/marriage/goals" });
  }
  if (assignmentWaiting && academy && !academy.preparing) {
    activities.push({ id: "assignment", label: "A shared Academy assignment is ready", href: "/couples/marriage/academy" });
  }
  if (academy?.continueLesson) {
    activities.push({
      id: "academy",
      label: `Continue ${academy.continueLesson.title}`,
      href: `/couples/marriage/academy/${academy.continueLesson.courseSlug}/${academy.continueLesson.lessonSlug}`,
    });
  }

  const anniversaryDate = link?.anniversaryDate && /^\d{4}-\d{2}-\d{2}$/.test(link.anniversaryDate) ? link.anniversaryDate : null;
  const countdownDays = anniversaryDate ? daysUntilAnniversary(anniversaryDate) : null;
  const devotionItem = unreadDevotion ?? devotion?.items[0] ?? null;

  return {
    linked: true,
    pendingIncoming: false,
    partnerName: overview.partnerName ?? "",
    anniversaryDate,
    marriedLabel: anniversaryDate ? durationLabel(anniversaryDate) : null,
    countdownDays,
    activities: activities.slice(0, 8),
    loveSpace: {
      notes: notes.unreadCount,
      studio: unreadStudio,
      games: games?.invitations.length ? `${games.invitations.length} waiting` : games?.continueSession ? "In progress" : "",
      calendar: nextEvent?.title ?? "",
    },
    challenge: daily?.challenge
      ? {
          title: daily.challenge.title,
          prompt: daily.challenge.prompt,
          mineCompleted: daily.mineCompleted,
          partnerCompleted: daily.partnerCompleted,
          href: "/couples/marriage/daily",
        }
      : null,
    nextPlan: nextDate
      ? {
          title: nextDate.displayTitle,
          when: nextDate.scheduledAt ?? "",
          href: "/couples/marriage/date-night",
          canAccept: Boolean(nextDate.canAcceptSurprise),
        }
      : nextEvent
        ? { title: nextEvent.title, when: nextEvent.startAt, href: "/couples/marriage/calendar", canAccept: false }
        : null,
    devotion: devotionItem ? { title: devotionItem.title, href: "/couples/marriage/devotionals" } : null,
    academy: academy
      ? {
          preparing: academy.preparing,
          message: academy.message,
          continueHref: academy.continueLesson ? `/couples/marriage/academy/${academy.continueLesson.courseSlug}/${academy.continueLesson.lessonSlug}` : "/couples/marriage/academy",
          continueTitle: academy.continueLesson?.title ?? "",
        }
      : { preparing: true, message: "Marriage Academy courses are being prepared. Nothing is available to begin yet.", continueHref: "/couples/marriage/academy", continueTitle: "" },
    layout,
    isPowerCouplesMember: overview.isPowerCouplesMember,
  };
}

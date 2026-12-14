import type { PublicMember } from "@/lib/auth-types";
import { getUserById } from "@/lib/auth-server";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { getCoupleLinkById } from "@/lib/couple-link-server";
import { playablePool } from "@/lib/couple-content-server";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { getZonedDateParts } from "@/lib/denver-time";
import { useDatabase } from "@/lib/use-database";
import * as contentDb from "@/lib/stores/couple-hub-content-db";
import * as contentJson from "@/lib/stores/couple-hub-content-json";

const store = () => (useDatabase() ? contentDb : contentJson);

function stableIndex(seed: string, length: number) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (Math.imul(hash, 33) + seed.charCodeAt(index)) >>> 0;
  }
  return length === 0 ? 0 : hash % length;
}

export function dailyReminderCopy(userId: string, dateKey: string) {
  return {
    title: "Today's practice",
    body: "A daily practice is waiting if you still want it.",
    url: "/couples/marriage/daily",
    dedupeKey: `couple-daily-reminder:${userId}:${dateKey}`,
  };
}

async function challengeById(contentId: string) {
  const pool = await playablePool("daily");
  return pool.find((item) => item.id === contentId) ?? null;
}

export async function getDailyChallenge(user: PublicMember, options?: { replay?: boolean; now?: Date }) {
  const link = await assertActiveCoupleWorkspace(user);
  const now = options?.now ?? new Date();
  const dateKey = getZonedDateParts(now).dateKey;
  const partnerId = partnerIdFromLink(link, user.id);
  const [assignments, completions, favorites, reminder] = await Promise.all([
    store().listAssignments(link.id),
    store().listCompletions(link.id),
    store().listFavorites(link.id, user.id),
    store().getReminder(link.id, user.id),
  ]);
  let assignment = assignments.find((row) => row.dateKey === dateKey) ?? null;
  const used = new Set(assignments.map((row) => row.contentId));
  let replayAvailable = false;
  if (!assignment) {
    const pool = await playablePool("daily", now);
    const unseen = pool.filter((item) => !used.has(item.id)).sort((a, b) => a.id.localeCompare(b.id));
    const source = unseen.length > 0 ? unseen : options?.replay ? pool : [];
    replayAvailable = unseen.length === 0 && pool.length > 0;
    if (source.length === 0) {
      return {
        dateKey,
        challenge: null,
        replayAvailable,
        mineCompleted: false,
        partnerCompleted: false,
        favorite: false,
        reminderEnabled: Boolean(reminder?.enabled),
        history: historyFrom(assignments, completions, dateKey),
        href: "/couples/marriage/daily",
      };
    }
    const pick = source[stableIndex(`${link.id}:${dateKey}`, source.length)];
    assignment = await store().createAssignment({ coupleLinkId: link.id, dateKey, contentId: pick.id });
  }
  const item = await challengeById(assignment.contentId);
  const todayCompletions = completions.filter((row) => row.dateKey === dateKey);
  return {
    dateKey,
    challenge: item
      ? { id: item.id, title: item.title || "Today", prompt: item.prompt }
      : { id: assignment.contentId, title: "Today", prompt: "This practice was saved for your marriage." },
    replayAvailable,
    mineCompleted: todayCompletions.some((row) => row.userId === user.id),
    partnerCompleted: partnerId ? todayCompletions.some((row) => row.userId === partnerId) : false,
    favorite: favorites.some((row) => row.contentId === assignment!.contentId),
    reminderEnabled: Boolean(reminder?.enabled),
    history: historyFrom(assignments, completions, dateKey),
    href: "/couples/marriage/daily",
  };
}

function historyFrom(
  assignments: { dateKey: string; contentId: string }[],
  completions: { dateKey: string; userId: string }[],
  today: string,
) {
  return assignments
    .filter((row) => row.dateKey < today)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, 30)
    .map((row) => ({
      dateKey: row.dateKey,
      contentId: row.contentId,
      completions: completions.filter((entry) => entry.dateKey === row.dateKey).length,
    }));
}

export async function completeDailyChallenge(user: PublicMember, now = new Date()) {
  const view = await getDailyChallenge(user, { now });
  if (!view.challenge) throw new Error("There is no practice for today yet.");
  const link = await assertActiveCoupleWorkspace(user);
  await store().completeDaily({ coupleLinkId: link.id, dateKey: view.dateKey, userId: user.id });
  return getDailyChallenge(user, { now });
}

export async function favoriteDailyChallenge(user: PublicMember, contentId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const result = await store().toggleFavorite({ coupleLinkId: link.id, userId: user.id, contentId });
  return result;
}

export async function setDailyReminder(user: PublicMember, enabled: boolean) {
  const link = await assertActiveCoupleWorkspace(user);
  await store().setReminder({
    coupleLinkId: link.id,
    userId: user.id,
    enabled,
    updatedAt: new Date().toISOString(),
  });
  return { reminderEnabled: enabled };
}

export async function inviteDailyPartner(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const partnerId = partnerIdFromLink(link, user.id);
  if (!partnerId) throw new Error("Spouse link is incomplete.");
  const dateKey = getZonedDateParts().dateKey;
  await notifyLinkedPartner({
    partnerId,
    coupleLinkId: link.id,
    kind: "daily-invite",
    payload: {
      title: "A practice for today",
      body: "Your spouse invited you to today's practice.",
      url: "/couples/marriage/daily",
    },
    dedupeKey: `couple-daily-invite:${link.id}:${partnerId}:${dateKey}`,
  });
  return { invited: true };
}

export async function sendDueDailyReminders(now = new Date()) {
  const parts = getZonedDateParts(now);
  if (parts.hour < 17 || parts.hour >= 20) return 0;
  const reminders = await store().listEnabledReminders();
  let sent = 0;
  for (const reminder of reminders) {
    const link = await getCoupleLinkById(reminder.coupleLinkId);
    if (!link || link.status !== "active") continue;
    const assignment = await store().getAssignment(link.id, parts.dateKey);
    if (!assignment) continue;
    const completions = await store().listCompletions(link.id, parts.dateKey);
    if (completions.some((row) => row.userId === reminder.userId)) continue;
    const user = await getUserById(reminder.userId);
    if (!user) continue;
    const copy = dailyReminderCopy(reminder.userId, parts.dateKey);
    try {
      await notifyLinkedPartner({
        partnerId: reminder.userId,
        coupleLinkId: link.id,
        kind: "daily-reminder",
        payload: { title: copy.title, body: copy.body, url: copy.url },
        dedupeKey: copy.dedupeKey,
      });
      sent += 1;
    } catch (error) {
      console.error("[couples-reminders] daily", error instanceof Error ? error.message : "failed");
    }
  }
  return sent;
}

import type { PublicMember } from "@/lib/auth-types";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { getCoupleLinkById } from "@/lib/couple-link-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { getZonedDateParts } from "@/lib/denver-time";
import { useDatabase } from "@/lib/use-database";
import * as lifeDb from "@/lib/stores/couple-shared-life-db";
import * as lifeJson from "@/lib/stores/couple-shared-life-json";

const store = () => (useDatabase() ? lifeDb : lifeJson);
const KINDS = new Set(["memory", "milestone", "anniversary"]);
const MAX_MEDIA = 1_800_000;

export const MEMORY_RETENTION = {
  whileLinked: "Both partners can read, correct, export, and delete memories.",
  afterUnlink: "Memories stay stored and become inaccessible to both former partners, church administrators, and anyone else. Deletion is available only while the link is active.",
};

function pingPartner(input: Parameters<typeof notifyLinkedPartner>[0]) {
  void notifyLinkedPartner(input).catch((error) => {
    console.error("[couples-notify]", error instanceof Error ? error.message : "failed");
  });
}

function dateKeyOrNull(value: unknown) {
  const raw = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

async function decorate(coupleLinkId: string, userId: string, rows: Awaited<ReturnType<typeof lifeJson.listMemories>>) {
  const favorites = new Set((await store().listFavorites(coupleLinkId, userId)).map((row) => row.memoryId));
  const decorated = [];
  for (const row of rows) {
    const media = await store().listMedia(row.id);
    const reminder = await store().getReminder(coupleLinkId, userId, row.id);
    decorated.push({
      ...row,
      favorite: favorites.has(row.id),
      media: media.map((item) => ({ id: item.id, contentType: item.contentType })),
      reminderEnabled: Boolean(reminder?.enabled),
    });
  }
  return decorated;
}

export async function listMemoriesForUser(user: PublicMember, filter: { kind?: string; favorite?: boolean; year?: string }) {
  const link = await assertActiveCoupleWorkspace(user);
  let rows = await store().listMemories(link.id);
  if (filter.kind && KINDS.has(filter.kind)) rows = rows.filter((row) => row.kind === filter.kind);
  if (filter.year) rows = rows.filter((row) => row.dateKey?.startsWith(filter.year!));
  rows.sort((a, b) => (b.dateKey ?? b.createdAt).localeCompare(a.dateKey ?? a.createdAt));
  let items = await decorate(link.id, user.id, rows);
  if (filter.favorite) items = items.filter((item) => item.favorite);
  return { retention: MEMORY_RETENTION, items };
}

export async function createMemoryForUser(user: PublicMember, body: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  const title = String(body.title ?? "").trim();
  const kind = String(body.kind ?? "memory");
  if (!title) throw new Error("Add a title.");
  if (!KINDS.has(kind)) throw new Error("Choose a memory, milestone, or anniversary.");
  const row = await store().createMemory({
    coupleLinkId: link.id,
    createdBy: user.id,
    kind,
    title: title.slice(0, 160),
    caption: String(body.caption ?? "").trim().slice(0, 2000),
    dateKey: dateKeyOrNull(body.dateKey),
    location: String(body.location ?? "").trim().slice(0, 160) || null,
  });
  const partnerId = partnerIdFromLink(link, user.id);
  if (partnerId && partnerId !== user.id) {
    pingPartner({
      partnerId,
      coupleLinkId: link.id,
      kind: "memory",
      payload: {
        title: "A shared memory",
        body: "Your partner added something to your memories.",
        url: "/couples/marriage/memories",
      },
      dedupeKey: `couple-memory:${row.id}:${partnerId}`,
    });
  }
  return listMemoriesForUser(user, {});
}

export async function updateMemoryForUser(user: PublicMember, memoryId: string, body: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  const current = (await store().listMemories(link.id)).find((row) => row.id === memoryId);
  if (!current) throw new Error("That memory is not in your marriage.");
  await store().updateMemory(
    memoryId,
    link.id,
    {
      title: body.title !== undefined ? String(body.title).trim().slice(0, 160) : current.title,
      caption: body.caption !== undefined ? String(body.caption).trim().slice(0, 2000) : current.caption,
      dateKey: body.dateKey !== undefined ? dateKeyOrNull(body.dateKey) : current.dateKey,
      location: body.location !== undefined ? String(body.location).trim().slice(0, 160) || null : current.location,
      kind: body.kind !== undefined && KINDS.has(String(body.kind)) ? String(body.kind) : current.kind,
    },
    user.id,
  );
  return listMemoriesForUser(user, {});
}

export async function deleteMemoryForUser(user: PublicMember, memoryId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  await store().deleteMemory(memoryId, link.id);
  return listMemoriesForUser(user, {});
}

export async function favoriteMemoryForUser(user: PublicMember, memoryId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const current = (await store().listMemories(link.id)).find((row) => row.id === memoryId);
  if (!current) throw new Error("That memory is not in your marriage.");
  await store().toggleFavorite({ coupleLinkId: link.id, userId: user.id, memoryId });
  return listMemoriesForUser(user, {});
}

export async function setAnniversaryReminderForUser(user: PublicMember, memoryId: string, enabled: boolean) {
  const link = await assertActiveCoupleWorkspace(user);
  const current = (await store().listMemories(link.id)).find((row) => row.id === memoryId);
  if (!current || current.kind !== "anniversary" || !current.dateKey) {
    throw new Error("Add a date on an anniversary before turning on a reminder.");
  }
  await store().setReminder({
    coupleLinkId: link.id,
    userId: user.id,
    memoryId,
    enabled,
    updatedAt: new Date().toISOString(),
  });
  return { reminderEnabled: enabled };
}

export async function attachMemoryMediaForUser(user: PublicMember, memoryId: string, contentType: string, dataBase64: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const current = (await store().listMemories(link.id)).find((row) => row.id === memoryId);
  if (!current) throw new Error("That memory is not in your marriage.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) throw new Error("Use a JPEG, PNG, or WebP image.");
  if (dataBase64.length > MAX_MEDIA) throw new Error("Image must be under about 1 MB.");
  const saved = await store().saveMedia({ memoryId, coupleLinkId: link.id, contentType, dataBase64 });
  return { id: saved.id, contentType: saved.contentType };
}

export async function readMemoryMediaForUser(user: PublicMember, mediaId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const media = await store().readMedia(mediaId, link.id);
  if (!media) throw new Error("That photograph is not available.");
  return media;
}

export async function exportMemoriesForUser(user: PublicMember) {
  const view = await listMemoriesForUser(user, {});
  return {
    retention: MEMORY_RETENTION,
    exportedAt: new Date().toISOString(),
    items: view.items.map((item) => ({
      title: item.title,
      caption: item.caption,
      kind: item.kind,
      dateKey: item.dateKey,
      location: item.location,
      photographCount: item.media.length,
    })),
  };
}

export function anniversaryReminderCopy(userId: string, memoryId: string, year: string) {
  return {
    title: "A date you saved",
    body: "An anniversary you chose to remember is today.",
    url: "/couples/marriage/memories",
    dedupeKey: `couple-anniversary:${userId}:${memoryId}:${year}`,
  };
}

export async function sendDueAnniversaryReminders(now = new Date()) {
  const parts = getZonedDateParts(now);
  if (parts.hour < 8 || parts.hour >= 11) return 0;
  const reminders = await store().listEnabledReminders();
  let sent = 0;
  for (const reminder of reminders) {
    const link = await getCoupleLinkById(reminder.coupleLinkId);
    if (!link || link.status !== "active") continue;
    const memory = (await store().listMemories(link.id)).find((row) => row.id === reminder.memoryId);
    if (!memory?.dateKey || memory.dateKey.slice(5) !== `${parts.month}-${parts.day}`) continue;
    const copy = anniversaryReminderCopy(reminder.userId, reminder.memoryId, parts.year);
    try {
      await notifyLinkedPartner({
        partnerId: reminder.userId,
        coupleLinkId: link.id,
        kind: "anniversary",
        payload: { title: copy.title, body: copy.body, url: copy.url },
        dedupeKey: copy.dedupeKey,
      });
      sent += 1;
    } catch (error) {
      console.error("[couples-reminders] anniversary", error instanceof Error ? error.message : "failed");
    }
  }
  return sent;
}

export async function listGratitudeForUser(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const rows = await store().listGratitude(link.id);
  return {
    items: rows
      .filter((row) => row.userId === user.id || row.privacy === "shared")
      .map((row) => ({
        id: row.id,
        body: row.body,
        dateKey: row.dateKey,
        privacy: row.privacy,
        mine: row.userId === user.id,
      })),
  };
}

export async function createGratitudeForUser(user: PublicMember, body: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  const text = String(body.body ?? "").trim();
  if (!text) throw new Error("Write what you are grateful for.");
  const privacy = body.privacy === "shared" ? "shared" : "personal";
  const row = await store().createGratitude({
    coupleLinkId: link.id,
    userId: user.id,
    body: text.slice(0, 2000),
    dateKey: dateKeyOrNull(body.dateKey) ?? getZonedDateParts().dateKey,
    privacy,
  });
  if (privacy === "shared") {
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId && partnerId !== user.id) {
      pingPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: "gratitude",
        payload: {
          title: "A shared gratitude",
          body: "Your partner shared something they are grateful for.",
          url: "/couples/marriage/gratitude",
        },
        dedupeKey: `couple-gratitude:${row.id}:${partnerId}`,
      });
    }
  }
  return listGratitudeForUser(user);
}

export async function updateGratitudeForUser(user: PublicMember, entryId: string, body: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  const text = String(body.body ?? "").trim();
  if (!text) throw new Error("Write what you are grateful for.");
  const privacy = body.privacy === "shared" ? "shared" : "personal";
  const updated = await store().updateGratitude(entryId, link.id, user.id, { body: text.slice(0, 2000), privacy });
  if (!updated) throw new Error("That entry could not be changed.");
  if (updated.becameShared) {
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId && partnerId !== user.id) {
      pingPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: "gratitude",
        payload: {
          title: "A shared gratitude",
          body: "Your partner shared something they are grateful for.",
          url: "/couples/marriage/gratitude",
        },
        dedupeKey: `couple-gratitude:${entryId}:${partnerId}`,
      });
    }
  }
  return listGratitudeForUser(user);
}

export async function deleteGratitudeForUser(user: PublicMember, entryId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  await store().deleteGratitude(entryId, link.id, user.id);
  return listGratitudeForUser(user);
}

export async function getLoveLanguageForUser(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const { partnerIdFromLink } = await import("@/lib/couple-link-utils");
  const partnerId = partnerIdFromLink(link, user.id);
  const mine = await store().getLoveLanguage(link.id, user.id);
  const partner = partnerId ? await store().getLoveLanguage(link.id, partnerId) : null;
  return {
    note: "These are words you choose to describe yourself. They are not a diagnosis.",
    mine: mine ? { words: mine.words, shareWithSpouse: mine.shareWithSpouse } : { words: "", shareWithSpouse: false },
    partner: partner?.shareWithSpouse ? { words: partner.words } : null,
  };
}

export async function saveLoveLanguageForUser(user: PublicMember, body: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  await store().saveLoveLanguage({
    coupleLinkId: link.id,
    userId: user.id,
    words: String(body.words ?? "").trim().slice(0, 1000),
    shareWithSpouse: body.shareWithSpouse === true,
    updatedAt: new Date().toISOString(),
  });
  return getLoveLanguageForUser(user);
}

export async function devotionReviewReady(contentId: string) {
  const review = await store().getDevotionReview(contentId);
  return Boolean(review?.scriptureOk && review.writingOk && review.prayerOk && review.pastoralOk);
}

export async function saveDevotionReviewForEditor(contentId: string, reviewerId: string, body: Record<string, unknown>) {
  const current = await store().getDevotionReview(contentId);
  const next = {
    contentId,
    scriptureOk: body.scriptureOk !== undefined ? body.scriptureOk === true : Boolean(current?.scriptureOk),
    writingOk: body.writingOk !== undefined ? body.writingOk === true : Boolean(current?.writingOk),
    prayerOk: body.prayerOk !== undefined ? body.prayerOk === true : Boolean(current?.prayerOk),
    pastoralOk: body.pastoralOk !== undefined ? body.pastoralOk === true : Boolean(current?.pastoralOk),
    notes: body.notes !== undefined ? String(body.notes).slice(0, 2000) : current?.notes ?? "",
    reviewerId,
    updatedAt: new Date().toISOString(),
  };
  return store().saveDevotionReview(next);
}

export async function getDateExtraForPlan(planId: string) {
  return store().getDateExtra(planId);
}

export async function saveDateExtraForPlan(planId: string, patch: Partial<{ notes: string; favorite: boolean; memoryId: string | null; contentId: string | null }>) {
  const current = (await store().getDateExtra(planId)) ?? {
    planId,
    notes: "",
    favorite: false,
    memoryId: null,
    contentId: null,
  };
  return store().saveDateExtra({
    planId,
    notes: patch.notes !== undefined ? patch.notes : current.notes,
    favorite: patch.favorite !== undefined ? patch.favorite : current.favorite,
    memoryId: patch.memoryId !== undefined ? patch.memoryId : current.memoryId,
    contentId: patch.contentId !== undefined ? patch.contentId : current.contentId,
  });
}

export async function goalShareFor(goalId: string) {
  return store().getGoalShare(goalId);
}

export async function goalSharesFor(goalIds: string[]) {
  return store().listGoalShares(goalIds);
}

export async function sendDueGoalReminders(now = new Date()) {
  const parts = getZonedDateParts(now);
  if (parts.hour < 8 || parts.hour >= 11) return 0;
  const due = await store().listReminderGoalShares();
  const goals = useDatabase()
    ? await import("@/lib/stores/couple-marriage-goal-db")
    : await import("@/lib/stores/couple-marriage-goal-json");
  let sent = 0;
  for (const share of due) {
    const goal = await goals.getMarriageGoal(share.goalId);
    if (!goal?.targetDate || goal.targetDate.slice(0, 10) !== parts.dateKey) continue;
    const link = await getCoupleLinkById(goal.coupleLinkId);
    if (!link || link.status !== "active") continue;
    for (const userId of [link.userAId, link.userBId]) {
      try {
        await notifyLinkedPartner({
          partnerId: userId,
          coupleLinkId: link.id,
          kind: "goal-reminder",
          payload: {
            title: "A date you saved",
            body: "A shared goal has a date you chose today.",
            url: "/couples/marriage/goals",
          },
          dedupeKey: `couple-goal:${userId}:${goal.id}:${parts.dateKey}`,
        });
        sent += 1;
      } catch (error) {
        console.error("[couples-reminders] goal", error instanceof Error ? error.message : "failed");
      }
    }
  }
  return sent;
}

export async function saveGoalShareFor(input: {
  goalId: string;
  visibility: string;
  requestedBy: string | null;
  consentedBy: string | null;
  notes?: string;
  reminder?: boolean;
  completedAt?: string | null;
}) {
  const current = await store().getGoalShare(input.goalId);
  return store().saveGoalShare({
    goalId: input.goalId,
    visibility: input.visibility,
    requestedBy: input.requestedBy,
    consentedBy: input.consentedBy,
    notes: input.notes ?? current?.notes ?? "",
    reminder: input.reminder ?? current?.reminder ?? false,
    completedAt: input.completedAt === undefined ? current?.completedAt ?? null : input.completedAt,
    updatedAt: new Date().toISOString(),
  });
}

import { randomUUID } from "crypto";
import type { PublicMember } from "@/lib/auth-types";
import { assertContentEditor } from "@/lib/couple-content-server";
import {
  becomingOneSeeds,
  dayRecordId,
  validateGrowingDayImport,
} from "@/lib/couple-growing-becoming-one";
import {
  GROWING_SERIES_ID,
  GROWING_SERIES_TITLE,
  SPIRITUAL_GOAL_TEMPLATES,
  TESTIMONY_CATEGORIES,
  type CoupleSpiritualTestimonyCategory,
  type GrowingDayProgressView,
  type GrowingSeriesDayRecord,
} from "@/lib/couple-growing-types";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { fetchBiblePassage } from "@/lib/bible/passage-fetch";
import { useDatabase } from "@/lib/use-database";
import * as growingDb from "@/lib/stores/couple-growing-db";
import * as growingJson from "@/lib/stores/couple-growing-json";

type GrowingStore = typeof growingJson;

const store = (): GrowingStore => (useDatabase() ? (growingDb as GrowingStore) : growingJson);

function nowIso() {
  return new Date().toISOString();
}

export async function ensureGrowingSeriesSeeded() {
  const existing = await store().listSeriesDays(GROWING_SERIES_ID);
  const byDay = new Map(existing.map((row) => [row.day, row]));
  for (const seed of becomingOneSeeds()) {
    if (byDay.has(seed.day)) continue;
    const record: GrowingSeriesDayRecord = {
      ...seed,
      id: dayRecordId(seed.day),
      seriesId: GROWING_SERIES_ID,
      updatedAt: nowIso(),
    };
    await store().upsertSeriesDay(record);
  }
}

export async function getGrowingHome(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  await ensureGrowingSeriesSeeded();
  const days = await store().listSeriesDays(GROWING_SERIES_ID);
  const published = days.filter((day) => day.published && day.body.trim().length > 0);
  const progress = await store().listProgress(link.id);
  const mine = progress.filter((row) => row.userId === user.id);
  const continueDay =
    published.find((day) => {
      const row = mine.find((item) => item.dayId === day.id);
      return !row?.completedAt;
    }) ?? null;
  const todayFocus = published[0] ?? null;
  const prefs = await store().getAltarPrefs(link.id, user.id);
  return {
    title: "Growing Together",
    subtitle: "One marriage. One altar. One purpose.",
    series: {
      id: GROWING_SERIES_ID,
      title: GROWING_SERIES_TITLE,
      publishedCount: published.length,
      totalDays: 31,
    },
    todayDevotion: todayFocus
      ? { day: todayFocus.day, title: todayFocus.title, scriptureRef: todayFocus.scriptureRef, id: todayFocus.id }
      : null,
    continueReading: continueDay
      ? { day: continueDay.day, title: continueDay.title, id: continueDay.id }
      : null,
    weeklyFocus:
      todayFocus?.marriageApplication ??
      "Set aside one unhurried moment this week to pray together without a score or streak.",
    altarPrefs: prefs,
    spiritualGoalTemplates: SPIRITUAL_GOAL_TEMPLATES,
    links: {
      devotionLibrary: "/couples/marriage/growing/devotions",
      prayerAltar: "/couples/marriage/prayer",
      scripture: "/couples/marriage/growing/scripture",
      testimonies: "/couples/marriage/growing/testimonies",
      goals: "/couples/marriage/goals?focus=spiritual",
      devotionalsLegacy: "/couples/marriage/devotionals",
      gratitude: "/couples/marriage/gratitude",
    },
  };
}

export async function listGrowingSeriesForMember(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  await ensureGrowingSeriesSeeded();
  const days = await store().listSeriesDays(GROWING_SERIES_ID);
  const progress = await store().listProgress(link.id);
  const partnerId = partnerIdFromLink(link, user.id);
  const published = days.filter((day) => day.published && day.body.trim().length > 0);
  const views: GrowingDayProgressView[] = published.map((day) => {
    const mine = progress.find((row) => row.dayId === day.id && row.userId === user.id);
    const spouse = partnerId
      ? progress.find((row) => row.dayId === day.id && row.userId === partnerId)
      : undefined;
    return {
      ...day,
      completedByMe: Boolean(mine?.completedAt),
      completedBySpouse: Boolean(spouse?.completedAt),
      bookmarked: Boolean(mine?.bookmarked),
      favorite: Boolean(mine?.favorite),
    };
  });
  return {
    seriesId: GROWING_SERIES_ID,
    title: GROWING_SERIES_TITLE,
    days: views,
    unpublishedRemaining: days.filter((day) => !day.published || !day.body.trim()).length,
  };
}

export async function openGrowingDay(user: PublicMember, dayId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  await ensureGrowingSeriesSeeded();
  const days = await store().listSeriesDays(GROWING_SERIES_ID);
  const day = days.find((row) => row.id === dayId);
  if (!day || !day.published || !day.body.trim()) throw new Error("This day is not available yet.");
  const progress = await store().listProgress(link.id);
  const partnerId = partnerIdFromLink(link, user.id);
  const mine = progress.find((row) => row.dayId === day.id && row.userId === user.id);
  const spouse = partnerId
    ? progress.find((row) => row.dayId === day.id && row.userId === partnerId)
    : undefined;
  return {
    day,
    completedByMe: Boolean(mine?.completedAt),
    completedBySpouse: Boolean(spouse?.completedAt),
    bookmarked: Boolean(mine?.bookmarked),
    favorite: Boolean(mine?.favorite),
  };
}

async function touchProgress(
  user: PublicMember,
  dayId: string,
  patch: Partial<Pick<GrowingDayProgressView, "bookmarked" | "favorite">> & {
    complete?: boolean;
    invite?: boolean;
  },
) {
  const link = await assertActiveCoupleWorkspace(user);
  const open = await openGrowingDay(user, dayId);
  const progress = await store().listProgress(link.id);
  const existing = progress.find((row) => row.dayId === dayId && row.userId === user.id);
  const now = nowIso();
  const next = {
    coupleLinkId: link.id,
    dayId,
    userId: user.id,
    completedAt: patch.complete ? now : existing?.completedAt ?? null,
    bookmarked: patch.bookmarked ?? existing?.bookmarked ?? false,
    favorite: patch.favorite ?? existing?.favorite ?? false,
    invitedPartnerAt: patch.invite ? now : existing?.invitedPartnerAt ?? null,
    updatedAt: now,
  };
  await store().upsertProgress(next);
  if (patch.invite) {
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId) {
      void notifyLinkedPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: "devotional",
        payload: {
          title: "Growing Together",
          body: "Your spouse invited you to a marriage devotion.",
          url: `/couples/marriage/growing/devotions/${encodeURIComponent(dayId)}`,
        },
        dedupeKey: `growing-invite:${dayId}:${user.id}`,
      }).catch(() => undefined);
    }
  }
  return openGrowingDay(user, dayId);
}

export async function completeGrowingDay(user: PublicMember, dayId: string) {
  return touchProgress(user, dayId, { complete: true });
}

export async function bookmarkGrowingDay(user: PublicMember, dayId: string, bookmarked: boolean) {
  return touchProgress(user, dayId, { bookmarked });
}

export async function favoriteGrowingDay(user: PublicMember, dayId: string, favorite: boolean) {
  return touchProgress(user, dayId, { favorite });
}

export async function inviteGrowingDay(user: PublicMember, dayId: string) {
  return touchProgress(user, dayId, { invite: true });
}

export async function importGrowingDays(editor: PublicMember, rows: unknown[]) {
  await assertContentEditor(editor);
  await ensureGrowingSeriesSeeded();
  let imported = 0;
  let skipped = 0;
  for (const raw of rows) {
    try {
      const seed = validateGrowingDayImport(raw);
      const record: GrowingSeriesDayRecord = {
        ...seed,
        id: dayRecordId(seed.day),
        seriesId: GROWING_SERIES_ID,
        published: seed.published !== false,
        updatedAt: nowIso(),
      };
      await store().upsertSeriesDay(record);
      imported += 1;
    } catch {
      skipped += 1;
    }
  }
  return { imported, skipped, seriesId: GROWING_SERIES_ID };
}

export async function markPrayedForEntry(user: PublicMember, entryId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const row = {
    id: randomUUID(),
    entryId,
    coupleLinkId: link.id,
    userId: user.id,
    prayedAt: nowIso(),
  };
  await store().savePrayConfirm(row);
  return row;
}

export async function savePrayerAltarPrefs(
  user: PublicMember,
  input: { scheduledTime?: string | null; reminderEnabled?: boolean },
) {
  const link = await assertActiveCoupleWorkspace(user);
  const existing = await store().getAltarPrefs(link.id, user.id);
  const next = {
    coupleLinkId: link.id,
    userId: user.id,
    scheduledTime:
      input.scheduledTime === undefined ? existing?.scheduledTime ?? null : input.scheduledTime || null,
    reminderEnabled:
      input.reminderEnabled === undefined ? existing?.reminderEnabled ?? false : Boolean(input.reminderEnabled),
    updatedAt: nowIso(),
  };
  await store().saveAltarPrefs(next);
  return next;
}

export async function getScriptureTogether(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const favorites = await store().listScriptureFavorites(link.id);
  const reflections = await store().listScriptureReflections(link.id);
  const partnerId = partnerIdFromLink(link, user.id);
  const visibleReflections = reflections.filter(
    (row) => row.userId === user.id || (row.shared && row.userId === partnerId),
  );
  const visibleFavorites = favorites.filter(
    (row) => row.userId === user.id || (row.shared && row.userId === partnerId),
  );
  const plan = await store().getScripturePlan(link.id, "weekly-marriage", user.id);
  const ofTheDayRef = "Ephesians 5:25-33";
  let passageText: string | null = null;
  try {
    const passage = await fetchBiblePassage(ofTheDayRef, "WEB", "127.0.0.1");
    passageText = passage.kind === "inApp" ? passage.copyText : null;
  } catch {
    passageText = null;
  }
  return {
    scriptureOfTheDay: {
      reference: ofTheDayRef,
      translation: "WEB",
      text: passageText,
      unavailable: !passageText,
    },
    favorites: visibleFavorites,
    reflections: visibleReflections,
    weeklyPlan: {
      id: "weekly-marriage",
      title: "Weekly marriage meditation",
      cursor: plan?.cursor ?? 0,
      references: [
        "Genesis 2:24",
        "Ecclesiastes 4:9–12",
        "1 Corinthians 13:4–7",
        "Colossians 3:12–14",
        "1 Peter 3:7",
        "Ephesians 4:2–3",
        "Philippians 2:3–4",
      ],
    },
  };
}

export async function saveScriptureFavoriteForUser(
  user: PublicMember,
  input: { reference: string; translation?: string; note?: string; shared?: boolean },
) {
  const link = await assertActiveCoupleWorkspace(user);
  const reference = String(input.reference ?? "").trim();
  if (!reference) throw new Error("Add a Scripture reference.");
  const row = {
    id: randomUUID(),
    coupleLinkId: link.id,
    userId: user.id,
    reference,
    translation: String(input.translation ?? "ESV").trim() || "ESV",
    note: String(input.note ?? "").trim().slice(0, 500),
    shared: Boolean(input.shared),
    createdAt: nowIso(),
  };
  await store().saveScriptureFavorite(row);
  return row;
}

export async function saveScriptureReflectionForUser(
  user: PublicMember,
  input: { reference: string; translation?: string; body: string; shared?: boolean; id?: string },
) {
  const link = await assertActiveCoupleWorkspace(user);
  const reference = String(input.reference ?? "").trim();
  const body = String(input.body ?? "").trim();
  if (!reference) throw new Error("Add a Scripture reference.");
  if (!body) throw new Error("Write a short reflection.");
  const now = nowIso();
  const row = {
    id: input.id || randomUUID(),
    coupleLinkId: link.id,
    userId: user.id,
    reference,
    translation: String(input.translation ?? "ESV").trim() || "ESV",
    body: body.slice(0, 4000),
    shared: Boolean(input.shared),
    createdAt: now,
    updatedAt: now,
  };
  await store().saveScriptureReflection(row);
  return row;
}

export async function advanceScripturePlan(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const planId = "weekly-marriage";
  const existing = await store().getScripturePlan(link.id, planId, user.id);
  const next = {
    coupleLinkId: link.id,
    planId,
    userId: user.id,
    cursor: ((existing?.cursor ?? 0) + 1) % 7,
    updatedAt: nowIso(),
  };
  await store().saveScripturePlan(next);
  return next;
}

export async function listTestimoniesForUser(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const rows = await store().listTestimonies(link.id);
  return rows.filter((row) => row.privacy === "couple" || row.createdBy === user.id);
}

export async function saveTestimonyForUser(
  user: PublicMember,
  input: Record<string, unknown>,
) {
  const link = await assertActiveCoupleWorkspace(user);
  const title = String(input.title ?? "").trim();
  const body = String(input.body ?? "").trim();
  const category = String(input.category ?? "gratitude") as CoupleSpiritualTestimonyCategory;
  if (!title || !body) throw new Error("Add a title and testimony.");
  if (!TESTIMONY_CATEGORIES.some((item) => item.id === category)) {
    throw new Error("Choose a valid testimony category.");
  }
  const now = nowIso();
  const id = typeof input.id === "string" && input.id ? input.id : randomUUID();
  const existing = (await store().listTestimonies(link.id)).find((row) => row.id === id);
  if (existing && existing.createdBy !== user.id && existing.privacy === "personal") {
    throw new Error("This testimony is private.");
  }
  const row = {
    id,
    coupleLinkId: link.id,
    createdBy: existing?.createdBy ?? user.id,
    title: title.slice(0, 200),
    body: body.slice(0, 5000),
    category,
    dateKey: String(input.dateKey ?? existing?.dateKey ?? now.slice(0, 10)),
    privacy: input.privacy === "couple" ? ("couple" as const) : ("personal" as const),
    favorite: Boolean(input.favorite),
    photoKey: typeof input.photoKey === "string" ? input.photoKey : null,
    sourcePrayerId: typeof input.sourcePrayerId === "string" ? input.sourcePrayerId : null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await store().saveTestimony(row);
  return row;
}

export async function convertAnsweredPrayerToTestimony(
  user: PublicMember,
  input: { prayerId: string; title: string; body: string },
) {
  return saveTestimonyForUser(user, {
    title: input.title,
    body: input.body,
    category: "answered-prayer",
    privacy: "couple",
    sourcePrayerId: input.prayerId,
  });
}

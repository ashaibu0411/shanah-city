import { prisma } from "@/lib/db";
import type {
  CouplePrayerAltarPrefsRecord,
  CouplePrayerPrayConfirmRecord,
  CoupleScriptureFavoriteRecord,
  CoupleScriptureReflectionRecord,
  CoupleSpiritualTestimonyRecord,
  GrowingDayProgressRecord,
  GrowingSeriesDayRecord,
} from "@/lib/couple-growing-types";

function model(name: string) {
  return (prisma as unknown as Record<string, any>)[name];
}

function mapDay(row: {
  id: string;
  seriesId: string;
  day: number;
  title: string;
  scriptureRef: string;
  body: string;
  marriageApplication: string;
  prayerPointsJson: string;
  declaration: string;
  furtherStudyJson: string;
  discussionQuestion: string;
  assignment: string;
  published: boolean;
  updatedAt: Date;
}): GrowingSeriesDayRecord {
  return {
    id: row.id,
    seriesId: row.seriesId as GrowingSeriesDayRecord["seriesId"],
    day: row.day,
    title: row.title,
    scriptureRef: row.scriptureRef,
    body: row.body,
    marriageApplication: row.marriageApplication,
    prayerPoints: JSON.parse(row.prayerPointsJson) as GrowingSeriesDayRecord["prayerPoints"],
    declaration: row.declaration,
    furtherStudy: JSON.parse(row.furtherStudyJson) as GrowingSeriesDayRecord["furtherStudy"],
    discussionQuestion: row.discussionQuestion,
    assignment: row.assignment,
    published: row.published,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listSeriesDays(seriesId: string): Promise<GrowingSeriesDayRecord[]> {
  const rows = await model("coupleGrowingSeriesDay").findMany({
    where: { seriesId },
    orderBy: { day: "asc" },
  });
  return (rows as Parameters<typeof mapDay>[0][]).map(mapDay);
}

export async function upsertSeriesDay(day: GrowingSeriesDayRecord) {
  await model("coupleGrowingSeriesDay").upsert({
    where: { id: day.id },
    create: {
      id: day.id,
      seriesId: day.seriesId,
      day: day.day,
      title: day.title,
      scriptureRef: day.scriptureRef,
      body: day.body,
      marriageApplication: day.marriageApplication,
      prayerPointsJson: JSON.stringify(day.prayerPoints),
      declaration: day.declaration,
      furtherStudyJson: JSON.stringify(day.furtherStudy),
      discussionQuestion: day.discussionQuestion,
      assignment: day.assignment,
      published: Boolean(day.published),
      updatedAt: new Date(day.updatedAt),
    },
    update: {
      title: day.title,
      scriptureRef: day.scriptureRef,
      body: day.body,
      marriageApplication: day.marriageApplication,
      prayerPointsJson: JSON.stringify(day.prayerPoints),
      declaration: day.declaration,
      furtherStudyJson: JSON.stringify(day.furtherStudy),
      discussionQuestion: day.discussionQuestion,
      assignment: day.assignment,
      published: Boolean(day.published),
      updatedAt: new Date(day.updatedAt),
    },
  });
}

export async function listProgress(coupleLinkId: string) {
  const rows = await model("coupleGrowingDayProgress").findMany({ where: { coupleLinkId } });
  return rows.map(
    (row: {
      coupleLinkId: string;
      dayId: string;
      userId: string;
      completedAt: Date | null;
      bookmarked: boolean;
      favorite: boolean;
      invitedPartnerAt: Date | null;
      updatedAt: Date;
    }): GrowingDayProgressRecord => ({
      coupleLinkId: row.coupleLinkId,
      dayId: row.dayId,
      userId: row.userId,
      completedAt: row.completedAt?.toISOString() ?? null,
      bookmarked: row.bookmarked,
      favorite: row.favorite,
      invitedPartnerAt: row.invitedPartnerAt?.toISOString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
    }),
  );
}

export async function upsertProgress(row: GrowingDayProgressRecord) {
  await model("coupleGrowingDayProgress").upsert({
    where: {
      coupleLinkId_dayId_userId: {
        coupleLinkId: row.coupleLinkId,
        dayId: row.dayId,
        userId: row.userId,
      },
    },
    create: {
      coupleLinkId: row.coupleLinkId,
      dayId: row.dayId,
      userId: row.userId,
      completedAt: row.completedAt ? new Date(row.completedAt) : null,
      bookmarked: row.bookmarked,
      favorite: row.favorite,
      invitedPartnerAt: row.invitedPartnerAt ? new Date(row.invitedPartnerAt) : null,
      updatedAt: new Date(row.updatedAt),
    },
    update: {
      completedAt: row.completedAt ? new Date(row.completedAt) : null,
      bookmarked: row.bookmarked,
      favorite: row.favorite,
      invitedPartnerAt: row.invitedPartnerAt ? new Date(row.invitedPartnerAt) : null,
      updatedAt: new Date(row.updatedAt),
    },
  });
}

export async function listPrayConfirms(coupleLinkId: string) {
  const rows = await model("couplePrayerPrayConfirm").findMany({ where: { coupleLinkId } });
  return rows.map(
    (row: {
      id: string;
      entryId: string;
      coupleLinkId: string;
      userId: string;
      prayedAt: Date;
    }): CouplePrayerPrayConfirmRecord => ({
      id: row.id,
      entryId: row.entryId,
      coupleLinkId: row.coupleLinkId,
      userId: row.userId,
      prayedAt: row.prayedAt.toISOString(),
    }),
  );
}

export async function savePrayConfirm(row: CouplePrayerPrayConfirmRecord) {
  await model("couplePrayerPrayConfirm").upsert({
    where: { entryId_userId: { entryId: row.entryId, userId: row.userId } },
    create: {
      id: row.id,
      entryId: row.entryId,
      coupleLinkId: row.coupleLinkId,
      userId: row.userId,
      prayedAt: new Date(row.prayedAt),
    },
    update: { prayedAt: new Date(row.prayedAt) },
  });
}

export async function getAltarPrefs(coupleLinkId: string, userId: string) {
  const row = await model("couplePrayerAltarPrefs").findUnique({
    where: { coupleLinkId_userId: { coupleLinkId, userId } },
  });
  if (!row) return null;
  return {
    coupleLinkId: row.coupleLinkId as string,
    userId: row.userId as string,
    scheduledTime: (row.scheduledTime as string | null) ?? null,
    reminderEnabled: Boolean(row.reminderEnabled),
    updatedAt: (row.updatedAt as Date).toISOString(),
  } satisfies CouplePrayerAltarPrefsRecord;
}

export async function saveAltarPrefs(row: CouplePrayerAltarPrefsRecord) {
  await model("couplePrayerAltarPrefs").upsert({
    where: { coupleLinkId_userId: { coupleLinkId: row.coupleLinkId, userId: row.userId } },
    create: {
      coupleLinkId: row.coupleLinkId,
      userId: row.userId,
      scheduledTime: row.scheduledTime,
      reminderEnabled: row.reminderEnabled,
      updatedAt: new Date(row.updatedAt),
    },
    update: {
      scheduledTime: row.scheduledTime,
      reminderEnabled: row.reminderEnabled,
      updatedAt: new Date(row.updatedAt),
    },
  });
}

export async function listScriptureFavorites(coupleLinkId: string) {
  const rows = await model("coupleScriptureFavorite").findMany({
    where: { coupleLinkId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(
    (row: {
      id: string;
      coupleLinkId: string;
      userId: string;
      reference: string;
      translation: string;
      note: string;
      shared: boolean;
      createdAt: Date;
    }): CoupleScriptureFavoriteRecord => ({
      id: row.id,
      coupleLinkId: row.coupleLinkId,
      userId: row.userId,
      reference: row.reference,
      translation: row.translation,
      note: row.note,
      shared: row.shared,
      createdAt: row.createdAt.toISOString(),
    }),
  );
}

export async function saveScriptureFavorite(row: CoupleScriptureFavoriteRecord) {
  await model("coupleScriptureFavorite").create({
    data: {
      id: row.id,
      coupleLinkId: row.coupleLinkId,
      userId: row.userId,
      reference: row.reference,
      translation: row.translation,
      note: row.note,
      shared: row.shared,
      createdAt: new Date(row.createdAt),
    },
  });
}

export async function listScriptureReflections(coupleLinkId: string) {
  const rows = await model("coupleScriptureReflection").findMany({
    where: { coupleLinkId },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map(
    (row: {
      id: string;
      coupleLinkId: string;
      userId: string;
      reference: string;
      translation: string;
      body: string;
      shared: boolean;
      createdAt: Date;
      updatedAt: Date;
    }): CoupleScriptureReflectionRecord => ({
      id: row.id,
      coupleLinkId: row.coupleLinkId,
      userId: row.userId,
      reference: row.reference,
      translation: row.translation,
      body: row.body,
      shared: row.shared,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }),
  );
}

export async function saveScriptureReflection(row: CoupleScriptureReflectionRecord) {
  await model("coupleScriptureReflection").upsert({
    where: { id: row.id },
    create: {
      id: row.id,
      coupleLinkId: row.coupleLinkId,
      userId: row.userId,
      reference: row.reference,
      translation: row.translation,
      body: row.body,
      shared: row.shared,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    },
    update: {
      body: row.body,
      shared: row.shared,
      translation: row.translation,
      updatedAt: new Date(row.updatedAt),
    },
  });
}

export async function getScripturePlan(coupleLinkId: string, planId: string, userId: string) {
  const row = await model("coupleScripturePlanProgress").findUnique({
    where: { coupleLinkId_planId_userId: { coupleLinkId, planId, userId } },
  });
  if (!row) return null;
  return {
    coupleLinkId: row.coupleLinkId as string,
    planId: row.planId as string,
    userId: row.userId as string,
    cursor: Number(row.cursor),
    updatedAt: (row.updatedAt as Date).toISOString(),
  };
}

export async function saveScripturePlan(row: {
  coupleLinkId: string;
  planId: string;
  userId: string;
  cursor: number;
  updatedAt: string;
}) {
  await model("coupleScripturePlanProgress").upsert({
    where: {
      coupleLinkId_planId_userId: {
        coupleLinkId: row.coupleLinkId,
        planId: row.planId,
        userId: row.userId,
      },
    },
    create: {
      coupleLinkId: row.coupleLinkId,
      planId: row.planId,
      userId: row.userId,
      cursor: row.cursor,
      updatedAt: new Date(row.updatedAt),
    },
    update: { cursor: row.cursor, updatedAt: new Date(row.updatedAt) },
  });
}

export async function listTestimonies(coupleLinkId: string) {
  const rows = await model("coupleSpiritualTestimony").findMany({
    where: { coupleLinkId },
    orderBy: { dateKey: "desc" },
  });
  return rows.map(
    (row: {
      id: string;
      coupleLinkId: string;
      createdBy: string;
      title: string;
      body: string;
      category: string;
      dateKey: string;
      privacy: string;
      favorite: boolean;
      photoKey: string | null;
      sourcePrayerId: string | null;
      createdAt: Date;
      updatedAt: Date;
    }): CoupleSpiritualTestimonyRecord => ({
      id: row.id,
      coupleLinkId: row.coupleLinkId,
      createdBy: row.createdBy,
      title: row.title,
      body: row.body,
      category: row.category as CoupleSpiritualTestimonyRecord["category"],
      dateKey: row.dateKey,
      privacy: row.privacy as CoupleSpiritualTestimonyRecord["privacy"],
      favorite: row.favorite,
      photoKey: row.photoKey,
      sourcePrayerId: row.sourcePrayerId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }),
  );
}

export async function saveTestimony(row: CoupleSpiritualTestimonyRecord) {
  await model("coupleSpiritualTestimony").upsert({
    where: { id: row.id },
    create: {
      id: row.id,
      coupleLinkId: row.coupleLinkId,
      createdBy: row.createdBy,
      title: row.title,
      body: row.body,
      category: row.category,
      dateKey: row.dateKey,
      privacy: row.privacy,
      favorite: row.favorite,
      photoKey: row.photoKey,
      sourcePrayerId: row.sourcePrayerId,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    },
    update: {
      title: row.title,
      body: row.body,
      category: row.category,
      dateKey: row.dateKey,
      privacy: row.privacy,
      favorite: row.favorite,
      photoKey: row.photoKey,
      updatedAt: new Date(row.updatedAt),
    },
  });
}

export async function deleteTestimony(id: string) {
  await model("coupleSpiritualTestimony").delete({ where: { id } }).catch(() => undefined);
}

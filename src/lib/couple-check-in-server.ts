import type { PublicMember } from "@/lib/auth-types";
import { getUserById } from "@/lib/auth-server";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import {
  CHECK_IN_DIMENSIONS,
  type CheckInDimensionId,
  type CoupleCheckInAnswerRecord,
} from "@/lib/couple-check-in-types";
import { denverWeekStartKey } from "@/lib/couple-check-in-utils";
import { useDatabase } from "@/lib/use-database";
import * as coupleCheckInDb from "@/lib/stores/couple-check-in-db";
import * as coupleCheckInJson from "@/lib/stores/couple-check-in-json";

const store = () => (useDatabase() ? coupleCheckInDb : coupleCheckInJson);

function parseDimension(value: unknown): CheckInDimensionId {
  const raw = String(value ?? "");
  const allowed = new Set(CHECK_IN_DIMENSIONS.map((d) => d.id));
  return allowed.has(raw as CheckInDimensionId) ? (raw as CheckInDimensionId) : "communication";
}

function answersForUser(answers: CoupleCheckInAnswerRecord[], userId: string) {
  const map: Partial<Record<CheckInDimensionId, { reflection?: string; shareWithSpouse: boolean }>> = {};
  for (const answer of answers.filter((a) => a.userId === userId)) {
    map[answer.dimension] = {
      reflection: answer.reflection,
      shareWithSpouse: answer.shareWithSpouse,
    };
  }
  return map;
}

function sharedFromSpouse(
  answers: CoupleCheckInAnswerRecord[],
  spouseId: string | null,
) {
  if (!spouseId) return {};
  const map: Partial<Record<CheckInDimensionId, { reflection?: string }>> = {};
  for (const answer of answers.filter((a) => a.userId === spouseId && a.shareWithSpouse)) {
    map[answer.dimension] = { reflection: answer.reflection };
  }
  return map;
}

export async function getCoupleCheckInForUser(user: PublicMember, weekStartParam?: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const weekStart = weekStartParam?.trim() || denverWeekStartKey();
  const week = await store().getOrCreateCheckInWeek(link.id, weekStart);
  const answers = await store().listCheckInAnswers(week.id);
  const partnerId = partnerIdFromLink(link, user.id);
  const partner = partnerId ? await getUserById(partnerId) : null;

  return {
    coupleLinkId: link.id,
    weekStart: week.weekStart,
    weekId: week.id,
    dimensions: CHECK_IN_DIMENSIONS,
    myAnswers: answersForUser(answers, user.id),
    spouseShared: sharedFromSpouse(answers, partnerId),
    partnerName: partner?.name,
  };
}

export async function saveCoupleCheckInAnswerForUser(
  user: PublicMember,
  body: Record<string, unknown>,
) {
  const link = await assertActiveCoupleWorkspace(user);
  const weekStart = String(body.weekStart ?? denverWeekStartKey());
  const dimension = parseDimension(body.dimension);
  const reflection = String(body.reflection ?? "").trim();
  const shareWithSpouse = Boolean(body.shareWithSpouse);

  if (reflection.length > 2000) {
    throw new Error("Keep your reflection under 2,000 characters.");
  }

  const week = await store().getOrCreateCheckInWeek(link.id, weekStart);
  await store().upsertCheckInAnswer({
    weekId: week.id,
    userId: user.id,
    dimension,
    reflection: reflection || undefined,
    rating: null,
    shareWithSpouse,
  });

  if (shareWithSpouse && reflection) {
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId && partnerId !== user.id) {
      void notifyLinkedPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: "check-in",
        payload: {
          title: "A shared check-in",
          body: "Your partner shared a reflection in your marriage check-in.",
          url: "/couples/marriage/check-in",
        },
        dedupeKey: `couple-check-in:${week.id}:${user.id}:${dimension}:${partnerId}`,
      }).catch(() => undefined);
    }
  }

  return getCoupleCheckInForUser(user, weekStart);
}

export async function listCoupleCheckInHistoryForUser(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const partnerId = partnerIdFromLink(link, user.id);
  const weeks = [...(await store().listCheckInWeeks(link.id))].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  const history = [];
  for (const week of weeks) {
    const answers = await store().listCheckInAnswers(week.id);
    const myAnswers = answersForUser(answers, user.id);
    const spouseShared = sharedFromSpouse(answers, partnerId);
    const wrote = Object.values(myAnswers).some((item) => item?.reflection);
    const shared = Object.values(spouseShared).some((item) => item?.reflection);
    if (!wrote && !shared) continue;
    history.push({
      weekStart: week.weekStart,
      myAnswers,
      spouseShared,
      discussion: CHECK_IN_DIMENSIONS.map((dimension) => ({
        id: dimension.id,
        prompt: dimension.conversationStarter,
      })),
    });
  }
  return { history };
}

import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";

export type ChoirPreparationReminderKind =
  | "publish"
  | "rehearsal_48h"
  | "rehearsal_24h"
  | "rehearsal_3h"
  | "leadership_2h"
  | "setlist_change"
  | "manual_remind"
  | `manual_remind_${string}`;

export async function getChoirPreparationReminderSettings(groupId = SHANAH_WORSHIP_GROUP_ID) {
  const row = await prisma.choirPreparationReminderSettings.findUnique({ where: { groupId } });
  const hours = Array.isArray(row?.hoursBeforeRehearsal)
    ? row!.hoursBeforeRehearsal.filter((n): n is number => typeof n === "number")
    : [48, 24, 3];
  return {
    groupId,
    enabled: row?.enabled ?? true,
    onPublish: row?.onPublish ?? true,
    hoursBeforeRehearsal: hours.length > 0 ? hours : [48, 24, 3],
    leadershipSummaryHoursBefore: row?.leadershipSummaryHoursBefore ?? 2,
  };
}

export async function saveChoirPreparationReminderSettings(
  groupId: string,
  input: {
    enabled: boolean;
    onPublish: boolean;
    hoursBeforeRehearsal: number[];
    leadershipSummaryHoursBefore: number;
    updatedBy: string;
  },
) {
  return prisma.choirPreparationReminderSettings.upsert({
    where: { groupId },
    create: {
      groupId,
      enabled: input.enabled,
      onPublish: input.onPublish,
      hoursBeforeRehearsal: input.hoursBeforeRehearsal,
      leadershipSummaryHoursBefore: input.leadershipSummaryHoursBefore,
      updatedBy: input.updatedBy,
      updatedAt: new Date(),
    },
    update: {
      enabled: input.enabled,
      onPublish: input.onPublish,
      hoursBeforeRehearsal: input.hoursBeforeRehearsal,
      leadershipSummaryHoursBefore: input.leadershipSummaryHoursBefore,
      updatedBy: input.updatedBy,
      updatedAt: new Date(),
    },
  });
}

/** Returns true if this delivery was newly claimed (not previously sent). */
export async function claimChoirPreparationReminder(input: {
  planKey: string;
  userId: string;
  kind: ChoirPreparationReminderKind;
}) {
  try {
    await prisma.choirPreparationReminderDelivery.create({
      data: {
        id: randomUUID(),
        planKey: input.planKey,
        userId: input.userId,
        kind: input.kind,
        sentAt: new Date(),
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function listChoirPreparationReminderDeliveries(planKey: string) {
  return prisma.choirPreparationReminderDelivery.findMany({
    where: { planKey },
    orderBy: { sentAt: "desc" },
    take: 200,
  });
}

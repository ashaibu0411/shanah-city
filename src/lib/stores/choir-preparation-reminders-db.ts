import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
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
  | `manual_remind_${string}`
  | `rehearsal_48h@${string}`
  | `rehearsal_24h@${string}`
  | `rehearsal_3h@${string}`
  | `leadership_2h@${string}`;

export type ChoirPreparationReminderSettingsView = {
  groupId: string;
  enabled: boolean;
  onPublish: boolean;
  remindAt48h: boolean;
  remindAt24h: boolean;
  remindAt3h: boolean;
  leadershipSummaryEnabled: boolean;
  hoursBeforeRehearsal: number[];
  leadershipSummaryHoursBefore: number;
  lastSchedulerAt: string | null;
  lastSchedulerResult: Record<string, unknown> | null;
};

export const CHOIR_PREPARATION_REMINDER_DEFAULTS: Omit<
  ChoirPreparationReminderSettingsView,
  "groupId" | "lastSchedulerAt" | "lastSchedulerResult"
> = {
  enabled: false,
  onPublish: false,
  remindAt48h: true,
  remindAt24h: true,
  remindAt3h: true,
  leadershipSummaryEnabled: true,
  hoursBeforeRehearsal: [48, 24, 3],
  leadershipSummaryHoursBefore: 2,
};

function parseHours(value: unknown): number[] {
  if (!Array.isArray(value)) return [...CHOIR_PREPARATION_REMINDER_DEFAULTS.hoursBeforeRehearsal];
  const hours = value.filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n > 0);
  return hours.length > 0 ? hours : [...CHOIR_PREPARATION_REMINDER_DEFAULTS.hoursBeforeRehearsal];
}

export async function getChoirPreparationReminderSettings(
  groupId = SHANAH_WORSHIP_GROUP_ID,
): Promise<ChoirPreparationReminderSettingsView> {
  const row = await prisma.choirPreparationReminderSettings.findUnique({ where: { groupId } });
  return {
    groupId,
    enabled: row?.enabled ?? false,
    onPublish: row?.onPublish ?? false,
    remindAt48h: row?.remindAt48h ?? true,
    remindAt24h: row?.remindAt24h ?? true,
    remindAt3h: row?.remindAt3h ?? true,
    leadershipSummaryEnabled: row?.leadershipSummaryEnabled ?? true,
    hoursBeforeRehearsal: parseHours(row?.hoursBeforeRehearsal),
    leadershipSummaryHoursBefore: row?.leadershipSummaryHoursBefore ?? 2,
    lastSchedulerAt: row?.lastSchedulerAt?.toISOString() ?? null,
    lastSchedulerResult:
      row?.lastSchedulerResult && typeof row.lastSchedulerResult === "object"
        ? (row.lastSchedulerResult as Record<string, unknown>)
        : null,
  };
}

export async function saveChoirPreparationReminderSettings(
  groupId: string,
  input: {
    enabled: boolean;
    onPublish: boolean;
    remindAt48h: boolean;
    remindAt24h: boolean;
    remindAt3h: boolean;
    leadershipSummaryEnabled: boolean;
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
      remindAt48h: input.remindAt48h,
      remindAt24h: input.remindAt24h,
      remindAt3h: input.remindAt3h,
      leadershipSummaryEnabled: input.leadershipSummaryEnabled,
      hoursBeforeRehearsal: input.hoursBeforeRehearsal,
      leadershipSummaryHoursBefore: input.leadershipSummaryHoursBefore,
      updatedBy: input.updatedBy,
      updatedAt: new Date(),
    },
    update: {
      enabled: input.enabled,
      onPublish: input.onPublish,
      remindAt48h: input.remindAt48h,
      remindAt24h: input.remindAt24h,
      remindAt3h: input.remindAt3h,
      leadershipSummaryEnabled: input.leadershipSummaryEnabled,
      hoursBeforeRehearsal: input.hoursBeforeRehearsal,
      leadershipSummaryHoursBefore: input.leadershipSummaryHoursBefore,
      updatedBy: input.updatedBy,
      updatedAt: new Date(),
    },
  });
}

export async function recordChoirPreparationSchedulerRun(
  groupId: string,
  result: Record<string, unknown>,
) {
  const payload = result as Prisma.InputJsonValue;
  await prisma.choirPreparationReminderSettings.upsert({
    where: { groupId },
    create: {
      groupId,
      enabled: false,
      onPublish: false,
      lastSchedulerAt: new Date(),
      lastSchedulerResult: payload,
      updatedAt: new Date(),
      updatedBy: "scheduler",
    },
    update: {
      lastSchedulerAt: new Date(),
      lastSchedulerResult: payload,
    },
  });
}

const LEASE_ID = "choir-preparation";

/** Acquire a short lease. Returns false if another cron tick still holds it. */
export async function tryAcquireChoirPreparationSchedulerLease(
  holder: string,
  ttlMs = 55_000,
) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);
  const existing = await prisma.choirPreparationSchedulerLease.findUnique({ where: { id: LEASE_ID } });
  if (existing && existing.expiresAt.getTime() > now.getTime()) {
    return false;
  }
  await prisma.choirPreparationSchedulerLease.upsert({
    where: { id: LEASE_ID },
    create: { id: LEASE_ID, holder, expiresAt, updatedAt: now },
    update: { holder, expiresAt, updatedAt: now },
  });
  return true;
}

export async function releaseChoirPreparationSchedulerLease(holder: string) {
  const existing = await prisma.choirPreparationSchedulerLease.findUnique({ where: { id: LEASE_ID } });
  if (!existing || existing.holder !== holder) return;
  await prisma.choirPreparationSchedulerLease.update({
    where: { id: LEASE_ID },
    data: { expiresAt: new Date(0), updatedAt: new Date() },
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

export async function listRecentChoirPreparationReminderDeliveries(limit = 100) {
  return prisma.choirPreparationReminderDelivery.findMany({
    orderBy: { sentAt: "desc" },
    take: limit,
  });
}

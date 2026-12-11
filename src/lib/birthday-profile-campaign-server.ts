import { prisma } from "@/lib/db";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import type { PushDeliveryResult } from "@/lib/push-delivery-utils";
import { sendPushToUsersWithPushEnabled } from "@/lib/push-server";
import { celebrationDisplayName, type BirthdayPerson, type ParishStanding } from "@/lib/birthday-center";
import {
  BIRTHDAY_PROFILE_ACTION,
  BIRTHDAY_PROFILE_HREF,
  BIRTHDAY_PROFILE_MESSAGE,
  BIRTHDAY_PROFILE_TITLE,
  collectionEligibility,
  followUpDueAt,
  planFollowUpNotices,
  planInitialNotices,
  profileCompletionStats,
  type CollectionPerson,
  type ProfileNoticeRecord,
} from "@/lib/birthday-profile-campaign";

const NOTICE = {
  title: BIRTHDAY_PROFILE_TITLE,
  body: BIRTHDAY_PROFILE_MESSAGE,
  url: BIRTHDAY_PROFILE_HREF,
};

function standingOf(value: string | undefined): ParishStanding {
  if (value === "inactive" || value === "suspended") return value;
  return "active";
}

export function collectionPeople(people: BirthdayPerson[]): CollectionPerson[] {
  return people.map((person) => ({
    userId: person.userId,
    campusId: person.campusId,
    participationType: person.participationType,
    standing: person.standing,
    month: person.month,
    day: person.day,
    privacyException: person.privacyException,
    isMinor: person.isMinor,
    guardianConsent: person.guardianConsent,
    pushEnabled: Boolean(person.pushEnabled),
  }));
}

async function loadNotices() {
  try {
    return await prisma.birthdayProfileNotice.findMany({ orderBy: { createdAt: "desc" } });
  } catch {
    return [];
  }
}

function asRecords(rows: { userId: string; kind: string; status: string }[]): ProfileNoticeRecord[] {
  return rows
    .filter((row): row is { userId: string; kind: "initial" | "followup"; status: string } => row.kind === "initial" || row.kind === "followup")
    .map((row) => ({ userId: row.userId, kind: row.kind, status: row.status }));
}

export async function profileCampaignView(people: BirthdayPerson[]) {
  const collected = collectionPeople(people);
  const stats = profileCompletionStats(collected);
  const names = new Map(people.map((person) => [person.userId, celebrationDisplayName(person)]));
  const notices = await loadNotices();
  const settings = await prisma.birthdaySetting.findMany({
    where: { key: { in: ["profileCampaignInitialSentAt", "profileCampaignFollowUpDueAt", "profileCampaignApprovedBy"] } },
  });
  const setting = new Map(settings.map((row) => [row.key, row.value]));
  return {
    title: BIRTHDAY_PROFILE_TITLE,
    message: BIRTHDAY_PROFILE_MESSAGE,
    action: BIRTHDAY_PROFILE_ACTION,
    href: BIRTHDAY_PROFILE_HREF,
    stats,
    incomplete: collected.filter((person) => collectionEligibility(person).ok).map((person) => ({
      userId: person.userId,
      name: names.get(person.userId) ?? "Member",
      pushEnabled: person.pushEnabled,
    })),
    approvedBy: setting.get("profileCampaignApprovedBy") ?? null,
    initialSentAt: setting.get("profileCampaignInitialSentAt") ?? null,
    followUpDueAt: setting.get("profileCampaignFollowUpDueAt") ?? null,
    totals: {
      sent: notices.filter((row) => row.status === "sent").length,
      failed: notices.filter((row) => row.status === "failed").length,
      cancelled: notices.filter((row) => row.status === "cancelled").length,
      pending: notices.filter((row) => row.status === "pending").length,
    },
    notices: notices.slice(0, 40).map((row) => ({
      id: row.id,
      name: names.get(row.userId) ?? "Member",
      kind: row.kind,
      status: row.status,
      reason: row.reason,
      pushSent: row.pushSent,
      inboxRecorded: row.inboxRecorded,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function cancelPendingBirthdayProfileReminder(userId: string) {
  try {
    await prisma.birthdayProfileNotice.updateMany({
      where: { userId, kind: "followup", status: "pending" },
      data: { status: "cancelled", reason: "birthday_saved" },
    });
  } catch {
    /* Saving a birthday still succeeds if the campaign table is not ready. */
  }
}

function classifyDelivery(result: PushDeliveryResult) {
  if (!result.configured) return { pushSent: 0, reason: "push_not_configured" };
  if (result.sent > 0 && result.failedUsers > 0) return { pushSent: result.sent, reason: "partial_failure" };
  if (result.sent > 0) return { pushSent: result.sent, reason: "delivered" };
  if (result.skippedNoDeviceUsers > 0) return { pushSent: 0, reason: "no_device" };
  if (result.skippedPrefUsers > 0) return { pushSent: 0, reason: "push_disabled" };
  if (result.failedUsers > 0) return { pushSent: 0, reason: "push_failed" };
  return { pushSent: 0, reason: "push_skipped" };
}

async function deliver(userId: string, kind: "initial" | "followup") {
  const dedupeKey = `birthday-profile:${kind}:${userId}`;
  let inboxRecorded = false;
  try {
    await recordPushInboxItem(userId, NOTICE, dedupeKey);
    inboxRecorded = true;
  } catch {
    inboxRecorded = false;
  }
  let push = { pushSent: 0, reason: "push_failed" };
  try {
    push = classifyDelivery(await sendPushToUsersWithPushEnabled([userId], NOTICE, { inboxDedupeKey: dedupeKey }));
  } catch {
    push = { pushSent: 0, reason: "push_failed" };
  }
  return {
    status: inboxRecorded || push.pushSent > 0 ? "sent" : "failed",
    reason: push.reason,
    pushSent: push.pushSent,
    inboxRecorded,
  };
}

async function claim(userId: string, kind: "initial" | "followup", dueAt?: Date) {
  try {
    await prisma.birthdayProfileNotice.create({
      data: { userId, kind, status: "sending", dueAt: dueAt ?? null },
    });
    return true;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return false;
    throw error;
  }
}

async function freshPerson(userId: string): Promise<CollectionPerson | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, campusId: true, participationType: true, pushEnabled: true },
  });
  if (!user) return null;
  const [birthday, standing] = await Promise.all([
    prisma.memberBirthday.findUnique({ where: { userId } }),
    prisma.memberParishStanding.findUnique({ where: { userId } }),
  ]);
  return {
    userId: user.id,
    campusId: user.campusId,
    participationType: user.participationType,
    standing: standingOf(standing?.standing),
    month: birthday?.month ?? null,
    day: birthday?.day ?? null,
    privacyException: birthday?.privacyException ?? false,
    pushEnabled: user.pushEnabled,
  };
}

async function rememberSend(actorId: string, now: Date, due: Date, sent: number, failed: number) {
  await prisma.birthdaySetting.upsert({
    where: { key: "profileCampaignInitialSentAt" },
    create: { key: "profileCampaignInitialSentAt", value: now.toISOString(), updatedBy: actorId },
    update: { value: now.toISOString(), updatedBy: actorId },
  });
  await prisma.birthdaySetting.upsert({
    where: { key: "profileCampaignFollowUpDueAt" },
    create: { key: "profileCampaignFollowUpDueAt", value: due.toISOString(), updatedBy: actorId },
    update: { value: due.toISOString(), updatedBy: actorId },
  });
  await prisma.birthdaySetting.upsert({
    where: { key: "profileCampaignApprovedBy" },
    create: { key: "profileCampaignApprovedBy", value: actorId, updatedBy: actorId },
    update: { value: actorId, updatedBy: actorId },
  });
  await prisma.birthdayAuditEvent.create({
    data: {
      actorId,
      action: "profile_campaign_sent",
      detail: `Initial profile reminder sent to ${sent} members. ${failed} failed. No text or email was sent.`,
    },
  });
}

async function loadCollectionPeople(): Promise<CollectionPerson[]> {
  const [users, birthdays, standings] = await Promise.all([
    prisma.user.findMany({ select: { id: true, campusId: true, participationType: true, pushEnabled: true } }),
    prisma.memberBirthday.findMany({ select: { userId: true, month: true, day: true, privacyException: true } }),
    prisma.memberParishStanding.findMany({ select: { userId: true, standing: true } }),
  ]);
  const birthday = new Map(birthdays.map((row) => [row.userId, row]));
  const standing = new Map(standings.map((row) => [row.userId, row.standing]));
  return users.map((user) => {
    const saved = birthday.get(user.id);
    return {
      userId: user.id,
      campusId: user.campusId,
      participationType: user.participationType,
      standing: standingOf(standing.get(user.id)),
      month: saved?.month ?? null,
      day: saved?.day ?? null,
      privacyException: saved?.privacyException ?? false,
      pushEnabled: user.pushEnabled,
    };
  });
}

export async function sendBirthdayProfileCampaign(actorId: string, now = new Date()) {
  const people = await loadCollectionPeople();
  const existing = asRecords(await loadNotices());
  const plan = planInitialNotices(people, existing);
  const due = followUpDueAt(now);
  let sent = 0;
  let failed = 0;
  for (const userId of plan.recipients) {
    const fresh = await freshPerson(userId);
    if (!fresh || !planInitialNotices([fresh], existing).recipients.includes(userId)) continue;
    if (!(await claim(userId, "initial"))) {
      await claim(userId, "followup", due);
      continue;
    }
    const delivery = await deliver(userId, "initial");
    await prisma.birthdayProfileNotice.update({
      where: { userId_kind: { userId, kind: "initial" } },
      data: delivery,
    });
    await claim(userId, "followup", due);
    if (delivery.status === "sent") sent += 1;
    else failed += 1;
  }
  if (sent + failed > 0) await rememberSend(actorId, now, due, sent, failed);
  return { sent, failed, recipients: plan.recipients.length, followUpDueAt: due.toISOString() };
}

export async function sendDueBirthdayProfileFollowUps(now = new Date()) {
  const settings = await prisma.birthdaySetting.findMany({
    where: { key: { in: ["profileCampaignInitialSentAt", "profileCampaignFollowUpDueAt"] } },
  });
  const setting = new Map(settings.map((row) => [row.key, row.value]));
  const dueAt = setting.get("profileCampaignFollowUpDueAt");
  if (!setting.get("profileCampaignInitialSentAt") || !dueAt || now.getTime() < Date.parse(dueAt)) {
    return { sent: 0, failed: 0, cancelled: 0, waiting: true };
  }
  const people = await loadCollectionPeople();
  const plan = planFollowUpNotices({ people, existing: asRecords(await loadNotices()) });
  let cancelled = 0;
  for (const skip of plan.cancelled) {
    const updated = await prisma.birthdayProfileNotice.updateMany({
      where: { userId: skip.userId, kind: "followup", status: "pending" },
      data: { status: "cancelled", reason: skip.reason },
    });
    cancelled += updated.count;
  }
  let sent = 0;
  let failed = 0;
  for (const userId of plan.recipients) {
    const fresh = await freshPerson(userId);
    const still = fresh
      ? planFollowUpNotices({
          people: [fresh],
          existing: asRecords(await loadNotices()).filter((row) => row.userId === userId),
        })
      : { recipients: [] as string[], cancelled: [{ userId, reason: "missing_member" }] };
    if (!still.recipients.includes(userId)) {
      const updated = await prisma.birthdayProfileNotice.updateMany({
        where: { userId, kind: "followup", status: "pending" },
        data: { status: "cancelled", reason: still.cancelled[0]?.reason ?? "ineligible" },
      });
      cancelled += updated.count;
      continue;
    }
    const claimed = await prisma.birthdayProfileNotice.updateMany({
      where: { userId, kind: "followup", status: "pending" },
      data: { status: "sending" },
    });
    if (claimed.count !== 1) continue;
    const delivery = await deliver(userId, "followup");
    await prisma.birthdayProfileNotice.update({
      where: { userId_kind: { userId, kind: "followup" } },
      data: delivery,
    });
    if (delivery.status === "sent") sent += 1;
    else failed += 1;
  }
  if (sent + failed + cancelled > 0) {
    await prisma.birthdayAuditEvent.create({
      data: {
        actorId: "cron",
        action: "profile_campaign_followup",
        detail: `Follow-up sent to ${sent}. Failed ${failed}. Cancelled ${cancelled}.`,
      },
    });
  }
  return { sent, failed, cancelled, waiting: false };
}

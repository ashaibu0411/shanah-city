import { prisma } from "@/lib/db";
import { getPastoralRoleAssignments } from "@/lib/pastoral-roles-server";
import { emptyPushDeliveryResult, type PushDeliveryResult } from "@/lib/push-delivery-utils";
import { sendPushToUsersWithPushEnabled } from "@/lib/push-server";
import { useDatabase } from "@/lib/use-database";
import {
  classifyVisionPush,
  dueVisionReviewReminderSlots,
  outstandingReviewerIds,
  visionCommentHref,
  visionDeadlineInboxKey,
  visionDiscussionRecipients,
  visionFeedbackInboxKey,
  visionFeedbackNotification,
  visionFeedbackRecipients,
  visionPlanHref,
  visionPushAttemptLimitReached,
  visionSubmissionHref,
  visionSubmissionInboxKey,
  VISION_REVIEW_REMINDER_BODY,
  VISION_REVIEW_REMINDER_TITLE,
  type VisionPushOutcome,
} from "@/lib/vision-review-notifications";

const FEEDBACK_PUSH_ACTION = "vision-feedback-push";
const REMINDER_ACTION = "vision-review-reminder";
const FRESH_NOTIFICATION_MS = 2 * 60 * 1000;

type FeedbackPushRecord = {
  key: string;
  userId: string;
  title: string;
  body: string;
  href: string;
  outcome: VisionPushOutcome | string;
  terminal: boolean;
  sent?: number;
  failedUsers?: number;
  skippedNoDeviceUsers?: number;
  skippedPrefUsers?: number;
  configured?: boolean;
};

function skipped(reason: string) {
  return { skipped: true, reason };
}

async function ensureInbox(userId: string, dedupeKey: string, title: string, body: string, href: string) {
  const created = await prisma.pushInboxItem.createMany({
    data: [{ userId, dedupeKey, title, body, href }],
    skipDuplicates: true,
  });
  return created.count > 0;
}

async function removeDailyPushDuplicate(userId: string, title: string, href: string) {
  const date = new Date().toISOString().slice(0, 10);
  await prisma.pushInboxItem.deleteMany({
    where: { userId, dedupeKey: `${date}:${href}:${title}` },
  });
}

function pushRecord(delivery: PushDeliveryResult, key: string, userId: string, title: string, body: string, href: string, attempts: number): FeedbackPushRecord {
  const classified = classifyVisionPush(delivery);
  return {
    key,
    userId,
    title,
    body,
    href,
    outcome: classified.outcome,
    terminal: classified.terminal || visionPushAttemptLimitReached(attempts),
    sent: delivery.sent,
    failedUsers: delivery.failedUsers,
    skippedNoDeviceUsers: delivery.skippedNoDeviceUsers,
    skippedPrefUsers: delivery.skippedPrefUsers,
    configured: delivery.configured,
  };
}

async function latestFeedbackPush(planId: string, key: string) {
  const rows = await prisma.visionAuditEvent.findMany({
    where: { planId, action: FEEDBACK_PUSH_ACTION, detail: { contains: `"key":"${key}"` } },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { detail: true },
  });
  for (const row of rows) {
    const parsed = parseFeedbackRecord(row.detail);
    if (parsed?.key === key) return parsed;
  }
  return null;
}

function parseFeedbackRecord(detail: string | null): FeedbackPushRecord | null {
  if (!detail) return null;
  try {
    const parsed = JSON.parse(detail) as FeedbackPushRecord;
    if (!parsed || typeof parsed.key !== "string" || typeof parsed.userId !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

async function recordFeedbackPush(planId: string, actorId: string, record: FeedbackPushRecord) {
  await prisma.visionAuditEvent.create({
    data: { planId, actorId, action: FEEDBACK_PUSH_ACTION, detail: JSON.stringify(record) },
  });
}

async function seniorPastorId() {
  try {
    const roles = await getPastoralRoleAssignments();
    return roles.seniorPastorUserId || null;
  } catch (error) {
    console.warn("[vision] pastoral role lookup failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

async function deliverOwnerPush(input: {
  planId: string;
  actorId: string;
  userId: string;
  key: string;
  title: string;
  body: string;
  href: string;
}) {
  // Retry records can outlive an assignment. Never send a new comment push to a
  // reviewer whose invitation has since been removed.
  if (input.key.startsWith("vision-feedback:")) {
    const pastorId = await seniorPastorId();
    const assigned = input.userId === pastorId || Boolean(await prisma.visionAssignment.findUnique({
      where: { planId_userId: { planId: input.planId, userId: input.userId } },
      select: { id: true },
    }));
    if (!assigned) {
      await recordFeedbackPush(input.planId, input.actorId, {
        key: input.key, userId: input.userId, title: input.title, body: input.body,
        href: input.href, outcome: "access-revoked", terminal: true,
      });
      return { pushed: false, outcome: "access-revoked", duplicate: false };
    }
  }
  const prior = await latestFeedbackPush(input.planId, input.key);
  if (prior?.terminal) return { pushed: false, outcome: prior.outcome, duplicate: true };
  const attempts = prior ? 2 : 1;
  let delivery: PushDeliveryResult;
  try {
    delivery = await sendPushToUsersWithPushEnabled([input.userId], {
      title: input.title,
      body: input.body,
      url: input.href,
    }, { recentDeviceWindowDays: 30, inboxDedupeKey: input.key });
  } catch (error) {
    console.warn("[vision] feedback push failed", error instanceof Error ? error.message : "unknown");
    delivery = { ...emptyPushDeliveryResult(false), failedUsers: 1, errors: ["send failed"] };
  }
  const record = pushRecord(delivery, input.key, input.userId, input.title, input.body, input.href, attempts);
  await recordFeedbackPush(input.planId, input.actorId, record);
  return { pushed: true, outcome: record.outcome, delivery, duplicate: false };
}

export async function notifyVisionFeedbackSubmitted(input: {
  planId: string;
  authorId: string;
  authorName: string;
  commentId?: string;
  assignmentId?: string;
}) {
  if (!useDatabase()) return skipped("database-disabled");
  if (!input.commentId && !input.assignmentId) return skipped("missing-target");
  const plan = await prisma.visionPlan.findUnique({
    where: { id: input.planId },
    select: { id: true, title: true, createdById: true },
  });
  if (!plan) return skipped("missing-plan");
  const pastorId = await seniorPastorId();
  // Only new discussion comments fan out. Formal review submission remains
  // a pastoral notification, and historic comments are not broadcast.
  const recipients = input.commentId
    ? visionDiscussionRecipients({
      authorId: input.authorId,
      seniorPastorUserId: pastorId,
      assignedUserIds: (await prisma.visionAssignment.findMany({
        where: { planId: plan.id }, select: { userId: true },
      })).map(assignment => assignment.userId),
    })
    : visionFeedbackRecipients({
      authorId: input.authorId,
      ownerId: plan.createdById,
      seniorPastorUserId: pastorId,
    });
  if (!recipients.length) return skipped("author-is-recipient");
  const copy = visionFeedbackNotification(input.authorName, plan.title);
  const href = input.commentId
    ? visionCommentHref(plan.id, input.commentId)
    : visionSubmissionHref(plan.id, input.authorId);
  const targets = recipients.map(userId => ({
    userId,
    key: input.commentId
      ? visionFeedbackInboxKey(input.commentId, userId)
      : visionSubmissionInboxKey(input.assignmentId || input.authorId, userId),
  }));
  // Save everyone's inbox item before contacting any push provider, so
  // disabled devices or transport failures cannot interrupt inbox fan-out.
  await prisma.pushInboxItem.createMany({
    data: targets.map(({ userId, key }) => ({
      userId, dedupeKey: key, title: copy.title, body: copy.body, href,
    })),
    skipDuplicates: true,
  });
  const results = [];
  for (const { userId, key } of targets) {
    try {
      const push = await deliverOwnerPush({
        planId: plan.id, actorId: input.authorId, userId, key,
        title: copy.title, body: copy.body, href,
      });
      results.push({ userId, ...push });
    } catch (error) {
      // One recipient's failed delivery must not block the other reviewers.
      console.warn("[vision] discussion delivery failed", error instanceof Error ? error.message : "unknown");
      results.push({ userId, pushed: false, outcome: "inbox-only" });
    }
  }
  return { skipped: false, results };
}

async function markInboxOnly(planId: string, actorId: string, userId: string, key: string, title: string, body: string, href: string) {
  const prior = await latestFeedbackPush(planId, key);
  if (prior) return;
  await recordFeedbackPush(planId, actorId, {
    key,
    userId,
    title,
    body,
    href,
    outcome: "inbox-only",
    terminal: true,
  });
}

export async function recoverMissingVisionFeedbackNotifications(now = new Date()) {
  if (!useDatabase()) return { recoveredComments: 0, recoveredSubmissions: 0, alreadyPresent: 0, skipped: true };
  const cutoff = new Date(now.getTime() - FRESH_NOTIFICATION_MS);
  const plans = await prisma.visionPlan.findMany({
    where: { year: 2027 },
    select: {
      id: true,
      title: true,
      createdById: true,
      comments: {
        where: { createdAt: { lt: cutoff } },
        select: { id: true, authorId: true, authorName: true },
      },
      assignments: {
        select: { id: true, userId: true, submittedAt: true },
      },
    },
  });
  const pastorId = await seniorPastorId();
  const submitterIds = [...new Set(plans.flatMap(plan => plan.assignments.map(assignment => assignment.userId)))];
  const submitters = submitterIds.length
    ? await prisma.user.findMany({
      where: { id: { in: submitterIds } },
      select: { id: true, name: true, displayName: true },
    })
    : [];
  const names = new Map(submitters.map(user => [user.id, user.displayName || user.name || "A reviewer"]));
  let recoveredComments = 0;
  let recoveredSubmissions = 0;
  let alreadyPresent = 0;

  for (const plan of plans) {
    for (const comment of plan.comments) {
      const recipients = visionFeedbackRecipients({
        authorId: comment.authorId,
        ownerId: plan.assignments.some(assignment => assignment.userId === plan.createdById) ? plan.createdById : "",
        seniorPastorUserId: pastorId,
      });
      if (!recipients.length) continue;
      const copy = visionFeedbackNotification(comment.authorName, plan.title);
      const href = visionCommentHref(plan.id, comment.id);
      let recovered = false;
      for (const userId of recipients) {
        const key = visionFeedbackInboxKey(comment.id, userId);
        const created = await ensureInbox(userId, key, copy.title, copy.body, href);
        if (created) recovered = true;
        else alreadyPresent += 1;
        await markInboxOnly(plan.id, plan.createdById, userId, key, copy.title, copy.body, href);
      }
      if (recovered) recoveredComments += 1;
    }
    for (const assignment of plan.assignments) {
      if (!assignment.submittedAt || assignment.submittedAt >= cutoff) continue;
      const recipients = visionFeedbackRecipients({
        authorId: assignment.userId,
        ownerId: plan.createdById,
        seniorPastorUserId: pastorId,
      });
      if (!recipients.length) continue;
      const copy = visionFeedbackNotification(names.get(assignment.userId) || "A reviewer", plan.title);
      const href = visionSubmissionHref(plan.id, assignment.userId);
      let recovered = false;
      for (const userId of recipients) {
        const key = visionSubmissionInboxKey(assignment.id, userId);
        const created = await ensureInbox(userId, key, copy.title, copy.body, href);
        if (created) recovered = true;
        else alreadyPresent += 1;
        await markInboxOnly(plan.id, plan.createdById, userId, key, copy.title, copy.body, href);
      }
      if (recovered) recoveredSubmissions += 1;
    }
  }

  return { recoveredComments, recoveredSubmissions, alreadyPresent, skipped: false };
}

export async function retryVisionFeedbackPushes() {
  if (!useDatabase()) return { retried: 0, accepted: 0, failed: 0 };
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const rows = await prisma.visionAuditEvent.findMany({
    where: { action: FEEDBACK_PUSH_ACTION, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    take: 400,
    select: { planId: true, actorId: true, detail: true, createdAt: true },
  });
  const grouped = new Map<string, { planId: string; actorId: string; attempts: FeedbackPushRecord[] }>();
  for (const row of rows) {
    const parsed = parseFeedbackRecord(row.detail);
    if (!parsed) continue;
    const bucket = grouped.get(parsed.key) || { planId: row.planId, actorId: row.actorId, attempts: [] };
    bucket.attempts.push(parsed);
    grouped.set(parsed.key, bucket);
  }
  let retried = 0;
  let accepted = 0;
  let failed = 0;
  for (const bucket of grouped.values()) {
    const latest = bucket.attempts[0];
    if (!latest || latest.terminal || latest.outcome === "inbox-only") continue;
    if (visionPushAttemptLimitReached(bucket.attempts.length)) continue;
    if (latest.outcome !== "retry" && latest.outcome !== "unconfigured") continue;
    retried += 1;
    const result = await deliverOwnerPush({
      planId: bucket.planId,
      actorId: bucket.actorId,
      userId: latest.userId,
      key: latest.key,
      title: latest.title,
      body: latest.body,
      href: latest.href,
    });
    if (result.outcome === "accepted") accepted += 1;
    else failed += 1;
  }
  return { retried, accepted, failed };
}

async function loadChurchwidePlan(planId?: string) {
  return prisma.visionPlan.findFirst({
    where: planId
      ? { id: planId, year: 2027, ministryKey: "churchwide" }
      : { year: 2027, ministryKey: "churchwide" },
    select: {
      id: true,
      title: true,
      createdById: true,
      assignments: { select: { userId: true, submittedAt: true, status: true } },
      comments: { select: { authorId: true } },
    },
  });
}

export async function sendOutstandingVisionReviewReminder(input: {
  planId?: string;
  actorId: string;
  slot: string;
  cooldownMs?: number;
}) {
  const empty = {
    cooldown: false,
    eligible: 0,
    sentInbox: 0,
    alreadySent: 0,
    acceptedByPushProviders: 0,
    deliveredUsers: 0,
    failedUsers: 0,
    skippedNoDeviceUsers: 0,
    skippedPrefUsers: 0,
    configured: false,
    errors: [] as string[],
    slot: input.slot,
    planId: input.planId || "",
  };
  if (!useDatabase()) return { ...empty, skipped: true };
  const plan = await loadChurchwidePlan(input.planId);
  if (!plan) return { ...empty, missingPlan: true };
  if (input.cooldownMs) {
    const recent = await prisma.visionAuditEvent.findFirst({
      where: {
        planId: plan.id,
        action: REMINDER_ACTION,
        createdAt: { gte: new Date(Date.now() - input.cooldownMs) },
        detail: { contains: `"slot":"${input.slot}"` },
      },
      select: { id: true },
    });
    if (recent) return { ...empty, planId: plan.id, cooldown: true, eligible: 0 };
  }
  const outstanding = outstandingReviewerIds({
    ownerId: plan.createdById,
    assignments: plan.assignments,
    commentAuthorIds: plan.comments.map(comment => comment.authorId),
  });
  const href = visionPlanHref(plan.id);
  const fresh: string[] = [];
  let alreadySent = 0;
  for (const userId of outstanding) {
    const created = await ensureInbox(
      userId,
      visionDeadlineInboxKey(plan.id, input.slot, userId),
      VISION_REVIEW_REMINDER_TITLE,
      VISION_REVIEW_REMINDER_BODY,
      href,
    );
    if (created) fresh.push(userId);
    else alreadySent += 1;
  }
  let delivery = emptyPushDeliveryResult(false);
  if (fresh.length) {
    try {
      delivery = await sendPushToUsersWithPushEnabled(fresh, {
        title: VISION_REVIEW_REMINDER_TITLE,
        body: VISION_REVIEW_REMINDER_BODY,
        url: href,
      }, { recentDeviceWindowDays: 30 });
      for (const userId of fresh) {
        await removeDailyPushDuplicate(userId, VISION_REVIEW_REMINDER_TITLE, href);
      }
    } catch (error) {
      console.warn("[vision] reminder push failed", error instanceof Error ? error.message : "unknown");
      delivery = { ...emptyPushDeliveryResult(false), failedUsers: fresh.length, errors: ["send failed"] };
    }
    await prisma.visionAuditEvent.create({
      data: {
        planId: plan.id,
        actorId: input.actorId,
        action: REMINDER_ACTION,
        detail: JSON.stringify({
          slot: input.slot,
          eligible: outstanding.length,
          sentInbox: fresh.length,
          alreadySent,
          acceptedByPushProviders: delivery.sent,
          deliveredUsers: delivery.deliveredUsers,
          failedUsers: delivery.failedUsers,
          skippedNoDeviceUsers: delivery.skippedNoDeviceUsers,
          skippedPrefUsers: delivery.skippedPrefUsers,
          configured: delivery.configured,
        }),
      },
    });
  }
  return {
    cooldown: false,
    planId: plan.id,
    slot: input.slot,
    eligible: outstanding.length,
    sentInbox: fresh.length,
    alreadySent,
    acceptedByPushProviders: delivery.sent,
    deliveredUsers: delivery.deliveredUsers,
    failedUsers: delivery.failedUsers,
    skippedNoDeviceUsers: delivery.skippedNoDeviceUsers,
    skippedPrefUsers: delivery.skippedPrefUsers,
    configured: delivery.configured,
    errors: delivery.errors.slice(0, 3),
  };
}

export async function processVisionReviewReminders(now = new Date()) {
  const backfill = await recoverMissingVisionFeedbackNotifications(now);
  const feedbackRetries = await retryVisionFeedbackPushes();
  const slots = dueVisionReviewReminderSlots(now);
  const reminders = [];
  for (const slot of slots) {
    const plan = await loadChurchwidePlan();
    reminders.push(await sendOutstandingVisionReviewReminder({
      planId: plan?.id,
      actorId: plan?.createdById || "vision-review-cron",
      slot,
    }));
  }
  const latest = reminders[reminders.length - 1];
  return {
    now: now.toISOString(),
    backfill,
    feedbackRetries,
    reminders,
    eligible: latest?.eligible ?? 0,
    remindersSent: reminders.reduce((sum, reminder) => sum + reminder.sentInbox, 0),
    deliveryFailures: reminders.reduce((sum, reminder) => sum + reminder.failedUsers, 0) + feedbackRetries.failed,
    outstanding: latest?.eligible ?? 0,
  };
}

import { prisma } from "@/lib/db";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import {
  AUTOMATIC_STATUS_LABEL,
  decideAutomaticSettlement,
  nextReconciliationDelayMs,
  nextTenMinuteRun,
  reconciliationAlertCopy,
  reconciliationRetriesExhausted,
  type AutomaticReconciliationStatus,
} from "@/lib/finance-team/processor-auto";
import { ANEDOT_GIVING_CREDIT_CORRECTION, preserveAuthorizedGivingCredit, settlementSame, storedFromDraft, type StoredSettlement } from "@/lib/finance-team/processor-reconciliation";
import { draftForGivingRecord, storeAutomaticSettlement } from "@/lib/finance-team/processor-reconciliation-server";

const HOLD = new Set<AutomaticReconciliationStatus>(["requires_review", "test_transaction", "manually_reconciled"]);
const SETTLED = new Set<AutomaticReconciliationStatus>(["automatically_reconciled", "refunded", "reversed"]);

function jobId(givingRecordId: string) {
  return `precon-${givingRecordId}`;
}

export async function enqueueProcessorReconciliation(givingRecordId: string, options?: { reopen?: boolean }) {
  const gift = await prisma.givingRecord.findUnique({
    where: { id: givingRecordId },
    select: { id: true, source: true },
  });
  if (!gift || (gift.source !== "stripe" && gift.source !== "anedot")) return { queued: false };
  const existing = await prisma.processorReconciliationJob.findUnique({ where: { givingRecordId } });
  if (!existing) {
    await prisma.processorReconciliationJob.create({
      data: {
        id: jobId(givingRecordId),
        givingRecordId,
        source: gift.source,
        status: "awaiting_processor",
        nextAttemptAt: new Date(),
      },
    });
    return { queued: true };
  }
  if (HOLD.has(existing.status as AutomaticReconciliationStatus)) return { queued: false };
  if (SETTLED.has(existing.status as AutomaticReconciliationStatus) && !options?.reopen) return { queued: false };
  if (existing.status === "processing" && !options?.reopen) return { queued: false };
  await prisma.processorReconciliationJob.update({
    where: { id: existing.id },
    data: {
      status: "awaiting_processor",
      nextAttemptAt: new Date(),
      ...(options?.reopen ? { attempt: 0 } : {}),
    },
  });
  return { queued: true };
}

export async function reconciliationAlertRecipients() {
  const [pastor, grants] = await Promise.all([
    prisma.pastoralRoleSlot.findUnique({ where: { role: "senior_pastor" }, select: { userId: true } }),
    prisma.delegatedPermission.findMany({
      where: { active: true, permission: { in: ["finance.director", "finance.reconcile_approve"] } },
      select: { userId: true },
    }),
  ]);
  return [...new Set([pastor?.userId, ...grants.map((grant) => grant.userId)].filter((id): id is string => Boolean(id)))];
}

async function notifyReview(givingRecordId: string, reason: string | null, options?: { exhausted?: boolean }) {
  const copy = reconciliationAlertCopy({ reason, exhausted: options?.exhausted, reviewStatus: "requires_review" });
  if (!copy) return;
  const recipients = await reconciliationAlertRecipients();
  const url = `/finance/reconciliation#exception-${givingRecordId}`;
  for (const userId of recipients) {
    await recordPushInboxItem(userId, { ...copy, url }, `finance-reconcile-alert:${givingRecordId}:${copy.title}`).catch(() => undefined);
  }
}

async function readStored(givingRecordId: string): Promise<StoredSettlement | null> {
  const row = await prisma.givingProcessorSettlement.findUnique({ where: { givingRecordId } });
  if (!row) return null;
  return {
    givingRecordId: row.givingRecordId,
    source: row.source === "anedot" ? "anedot" : "stripe",
    contributionCents: row.contributionCents,
    chargedCents: row.chargedCents,
    donorCoveredFeeCents: row.donorCoveredFeeCents,
    processorFeeCents: row.processorFeeCents,
    churchAbsorbedFeeCents: row.churchAbsorbedFeeCents,
    refundCents: row.refundCents,
    adjustmentCents: row.adjustmentCents,
    netProceedsCents: row.netProceedsCents,
    balanceStatus: row.balanceStatus,
    payoutStatus: row.payoutStatus,
    balanceTransactionId: row.balanceTransactionId,
    payoutId: row.payoutId,
  };
}

async function finishJob(id: string, status: AutomaticReconciliationStatus, reason: string | null, attempt?: number, nextAttemptAt?: Date) {
  await prisma.processorReconciliationJob.update({
    where: { id },
    data: {
      status,
      lastReason: reason,
      ...(attempt != null ? { attempt } : {}),
      ...(nextAttemptAt ? { nextAttemptAt } : {}),
    },
  });
}

async function processJob(job: { id: string; givingRecordId: string; attempt: number }) {
  const draft = await draftForGivingRecord(job.givingRecordId);
  if (!draft) {
    await finishJob(job.id, "requires_review", "gift_not_found");
    return "review" as const;
  }
  const decision = decideAutomaticSettlement(draft.line);
  const stored = await readStored(job.givingRecordId);
  const draftNext = storedFromDraft(draft);
  const next = stored && await givingCreditLocked(job.givingRecordId)
    ? preserveAuthorizedGivingCredit(stored, draftNext)
    : draftNext;
  const manual = stored && (stored && await settlementMode(job.givingRecordId)) !== "automatic";
  if (stored && manual && !settlementSame(stored, next)) {
    await finishJob(job.id, "requires_review", "stored_figures_differ");
    await notifyReview(job.givingRecordId, "Stored processor figures no longer match the live processor.");
    return "review" as const;
  }
  if (stored && manual && settlementSame(stored, next)) {
    await finishJob(job.id, "manually_reconciled", null);
    return "unchanged" as const;
  }
  if (!decision.store) {
    if (decision.retry && !reconciliationRetriesExhausted(job.attempt + 1)) {
      const attempt = job.attempt + 1;
      await finishJob(job.id, "retry_scheduled", draft.line.reason, attempt, new Date(Date.now() + nextReconciliationDelayMs(attempt)));
      return "retry" as const;
    }
    const status = decision.status === "retry_scheduled" ? "requires_review" : decision.status;
    await finishJob(job.id, status, draft.line.reason);
    if (status === "requires_review" || status === "partially_verified") await notifyReview(job.givingRecordId, draft.line.reason);
    return "review" as const;
  }
  if (stored && settlementSame(stored, next)) {
    await finishJob(job.id, decision.status, null);
    return "unchanged" as const;
  }
  await storeAutomaticSettlement({ ...next, action: stored ? "update" : "create" });
  await finishJob(job.id, decision.status, null);
  return stored ? "updated" as const : "stored" as const;
}

async function givingCreditLocked(givingRecordId: string) {
  const [audit, settlement] = await Promise.all([
    prisma.financeAuditEvent.findFirst({
      where: { action: ANEDOT_GIVING_CREDIT_CORRECTION, entityId: givingRecordId },
      select: { id: true },
    }),
    prisma.givingProcessorSettlement.findUnique({ where: { givingRecordId }, select: { details: true } }),
  ]);
  const details = settlement?.details;
  const marked = Boolean(
    details && typeof details === "object" && !Array.isArray(details)
    && (details as { givingCreditCorrection?: string }).givingCreditCorrection === ANEDOT_GIVING_CREDIT_CORRECTION,
  );
  return Boolean(audit) || marked;
}

async function settlementMode(givingRecordId: string) {
  const row = await prisma.givingProcessorSettlement.findUnique({ where: { givingRecordId }, select: { details: true } });
  const details = row?.details;
  if (details && typeof details === "object" && !Array.isArray(details) && (details as { mode?: string }).mode === "automatic") return "automatic";
  return "manual";
}

export async function recoverProcessorReconciliation(limit = 25) {
  const staleBefore = new Date(Date.now() - 15 * 60_000);
  await prisma.processorReconciliationJob.updateMany({
    where: { status: "processing", updatedAt: { lt: staleBefore } },
    data: { status: "awaiting_processor", nextAttemptAt: new Date() },
  });
  const [gifts, settlements, jobs] = await Promise.all([
    prisma.givingRecord.findMany({
      where: { source: { in: ["stripe", "anedot"] } },
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.givingProcessorSettlement.findMany({ select: { givingRecordId: true } }),
    prisma.processorReconciliationJob.findMany({ select: { givingRecordId: true } }),
  ]);
  const settled = new Set(settlements.map((row) => row.givingRecordId));
  const queued = new Set(jobs.map((row) => row.givingRecordId));
  let recovered = 0;
  for (const gift of gifts) {
    if (recovered >= limit) break;
    if (settled.has(gift.id) || queued.has(gift.id)) continue;
    await enqueueProcessorReconciliation(gift.id);
    recovered += 1;
  }
  return { recovered };
}

export async function runProcessorReconciliationQueue(limit = 6) {
  await recoverProcessorReconciliation();
  const due = await prisma.processorReconciliationJob.findMany({
    where: {
      status: { in: ["awaiting_processor", "retry_scheduled"] },
      nextAttemptAt: { lte: new Date() },
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
  });
  const counts = { stored: 0, updated: 0, unchanged: 0, retry: 0, review: 0 };
  for (const job of due) {
    const claimed = await prisma.processorReconciliationJob.updateMany({
      where: { id: job.id, status: job.status },
      data: { status: "processing" },
    });
    if (claimed.count !== 1) continue;
    try {
      const result = await processJob(job);
      counts[result] += 1;
    } catch (error) {
      const attempt = job.attempt + 1;
      const exhausted = reconciliationRetriesExhausted(attempt);
      await finishJob(
        job.id,
        exhausted ? "requires_review" : "retry_scheduled",
        "processor_unavailable",
        attempt,
        exhausted ? undefined : new Date(Date.now() + nextReconciliationDelayMs(attempt)),
      );
      if (exhausted) await notifyReview(job.givingRecordId, "processor_unavailable", { exhausted: true });
      else counts.retry += 1;
      console.error("[finance-team] automatic reconciliation failed", job.givingRecordId.slice(-6));
    }
  }
  return counts;
}

export async function automaticReconciliationSummary() {
  const [jobs, settlements] = await Promise.all([
    prisma.processorReconciliationJob.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.givingProcessorSettlement.findMany({ select: { givingRecordId: true, details: true } }),
  ]);
  const counts: Record<string, number> = {};
  for (const row of jobs) counts[row.status] = row._count._all;
  const automaticIds = new Set(
    (await prisma.processorReconciliationJob.findMany({
      where: { status: { in: ["automatically_reconciled", "refunded", "reversed"] } },
      select: { givingRecordId: true },
    })).map((row) => row.givingRecordId),
  );
  const manualStored = settlements.filter((row) => !automaticIds.has(row.givingRecordId)).length;
  counts.manually_reconciled = Math.max(counts.manually_reconciled ?? 0, manualStored);
  const [recent, lastRun, failedJobs] = await Promise.all([
    prisma.processorReconciliationJob.findMany({
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: { id: true, givingRecordId: true, source: true, status: true, lastReason: true, updatedAt: true },
    }),
    prisma.financeSetting.findUnique({ where: { key: "processor_reconciliation_last_run" }, select: { value: true } }),
    prisma.processorReconciliationJob.count({
      where: {
        status: "requires_review",
        OR: [{ attempt: { gte: 8 } }, { lastReason: { in: ["processor_unavailable", "stripe_unavailable"] } }],
      },
    }),
  ]);
  const pendingJobs = (counts.awaiting_processor ?? 0) + (counts.processing ?? 0) + (counts.retry_scheduled ?? 0) + (counts.partially_verified ?? 0);
  return {
    counts,
    labels: AUTOMATIC_STATUS_LABEL,
    recent: recent.map((row) => ({
      id: row.id,
      givingRecordId: row.givingRecordId,
      source: row.source,
      status: row.status,
      label: AUTOMATIC_STATUS_LABEL[row.status as AutomaticReconciliationStatus] ?? row.status,
      reason: row.lastReason,
      updatedAt: row.updatedAt.toISOString(),
    })),
    health: {
      enabled: true,
      lastSuccessfulRun: lastRun?.value ?? null,
      nextScheduledRun: nextTenMinuteRun(),
      pendingJobs,
      failedJobs,
      reviewJobs: counts.requires_review ?? 0,
      automaticallyReconciled: counts.automatically_reconciled ?? 0,
      manuallyReconciled: counts.manually_reconciled ?? 0,
    },
  };
}

export async function recordReconciliationRun(at = new Date()) {
  await prisma.financeSetting.upsert({
    where: { key: "processor_reconciliation_last_run" },
    create: { key: "processor_reconciliation_last_run", value: at.toISOString(), updatedBy: "system:processor-reconciliation" },
    update: { value: at.toISOString(), updatedBy: "system:processor-reconciliation" },
  });
}

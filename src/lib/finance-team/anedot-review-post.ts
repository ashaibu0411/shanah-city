import { Prisma } from "@prisma/client";
import { anedotClassificationChoice } from "@/lib/anedot-settlement-queue";
import {
  txCreateAnedotGivingRecord,
  txMarkPendingAnedotSettlementApplied,
  txUpsertAnedotLedger,
} from "@/lib/anedot-tx-server";
import { prisma } from "@/lib/db";
import { assertFinanceAction, type FinanceActor } from "@/lib/finance-team/access-server";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import { FinanceInputError } from "@/lib/finance-team/workspace-server";

function denverDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function auditId() {
  return `faudit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Finance chooses the fund for a completed Anedot payment that could not be posted.
 * The provider fund on the review row stays as Anedot sent it.
 * A stored settlement is attached once, and a second approval does not create another gift.
 */
export async function classifyAnedotReview(actor: FinanceActor, donationId: string, fundInput: string) {
  assertFinanceAction(actor, "reconcile_approve");
  if (financePreviewWritesBlocked()) {
    throw new FinanceInputError("Preview deployments cannot change finance records or contact donors.");
  }
  const fund = anedotClassificationChoice(fundInput);
  if (!fund) throw new FinanceInputError("Choose offering or tithe.");
  const anedotDonationId = donationId.trim();
  if (!anedotDonationId) throw new FinanceInputError("This payment could not be found.");

  const review = await prisma.givingAnedotReviewItem.findUnique({ where: { anedotDonationId } });
  if (!review || (review.status !== "open" && review.status !== "classified")) {
    throw new FinanceInputError("This payment is not waiting for classification.");
  }
  const contribution = review.intentAmount && review.intentAmount > 0
    ? review.intentAmount
    : review.netAmount && review.netAmount > 0
      ? review.netAmount
      : review.grossAmount;
  if (contribution == null || contribution <= 0) {
    throw new FinanceInputError("This payment has no verified amount.");
  }

  const posted = await prisma.$transaction(async (tx) => {
    const existing = await tx.givingRecord.findUnique({ where: { anedotDonationId } });
    const pending = await tx.givingAnedotPendingSettlement.findUnique({ where: { anedotDonationId } });
    if (existing) {
      if (pending && !pending.appliedAt) {
        await tx.givingAnedotDonationLedger.updateMany({
          where: { anedotDonationId },
          data: { settlementAt: pending.settlementAt ?? undefined, lifecycleStatus: "settled", lifecycleRank: 30 },
        });
        await txMarkPendingAnedotSettlementApplied(tx, anedotDonationId, new Date());
      }
      if (review.status === "open") {
        await tx.givingAnedotReviewItem.update({
          where: { id: review.id },
          data: { status: "classified" },
        });
      }
      return { created: false as const, givingRecordId: existing.id, settlementAt: pending?.settlementAt ?? null };
    }

    const feeNote = review.feeAmount && review.feeAmount > 0
      ? `Donor covered processing fees: $${review.feeAmount.toFixed(2)}.`
      : "";
    const providerFund = review.providerFund || "unmapped";
    const note = [
      "Anedot hosted checkout.",
      feeNote,
      `Anedot recorded ${providerFund}. Finance classified this gift as ${fund}.`,
    ].filter(Boolean).join(" ");
    const created = await txCreateAnedotGivingRecord(tx, {
      anedotDonationId,
      grossAmount: contribution,
      effectiveAmount: contribution,
      currency: "USD",
      fund,
      donorName: review.donorName?.trim() || "Anedot donor",
      donorEmail: review.donorEmail ?? undefined,
      userId: review.userId ?? undefined,
      givenOn: denverDateKey(review.completedAt ?? review.createdAt),
      notes: note,
    });
    if (!created.created) {
      if (pending && !pending.appliedAt) {
        await tx.givingAnedotDonationLedger.updateMany({
          where: { anedotDonationId },
          data: { settlementAt: pending.settlementAt ?? undefined },
        });
        await txMarkPendingAnedotSettlementApplied(tx, anedotDonationId, new Date());
      }
      await tx.givingAnedotReviewItem.update({
        where: { id: review.id },
        data: { status: "classified" },
      });
      return { created: false as const, givingRecordId: created.record.id, settlementAt: pending?.settlementAt ?? null };
    }
    const now = new Date();
    await txUpsertAnedotLedger(tx, {
      anedotDonationId,
      intentId: review.intentId,
      userId: review.userId,
      fund,
      grossAmount: review.grossAmount,
      netAmount: review.netAmount,
      feeAmount: review.feeAmount,
      effectiveAmount: contribution,
      reversedAmount: 0,
      currency: "USD",
      paymentSource: null,
      lifecycleStatus: pending?.settlementAt ? "settled" : "completed",
      lifecycleRank: pending?.settlementAt ? 30 : 20,
      givingRecordId: created.record.id,
      commitmentUid: null,
      actionPageId: null,
      settlementAt: pending?.settlementAt ?? null,
      lastEventType: pending?.settlementAt ? "donation_settled" : review.eventType,
      lastEventAt: pending?.settlementAt ?? review.completedAt ?? now,
    });
    if (pending && !pending.appliedAt) {
      await txMarkPendingAnedotSettlementApplied(tx, anedotDonationId, now);
    }
    if (review.intentId) {
      await tx.givingAnedotIntent.updateMany({
        where: { id: review.intentId, consumedAt: null },
        data: { consumedAt: now },
      });
    }
    await tx.givingAnedotReviewItem.update({
      where: { id: review.id },
      data: { status: "classified" },
    });
    await tx.financeAuditEvent.create({
      data: {
        id: auditId(),
        actorId: actor.user.id,
        actorName: actor.user.name,
        action: "anedot_review_classified",
        entityType: "GivingAnedotReviewItem",
        entityId: review.id,
        summary: `Finance classified Anedot donation ${anedotDonationId} as ${fund}. Anedot had recorded ${review.providerFund || "an unmapped fund"}.`,
        before: {
          reason: review.reason,
          intentFund: review.intentFund,
          providerFund: review.providerFund,
          intentAmount: review.intentAmount,
          grossAmount: review.grossAmount,
          status: review.status,
        } as Prisma.InputJsonValue,
        after: {
          fund,
          givingRecordId: created.record.id,
          settlementAt: pending?.settlementAt ? pending.settlementAt.toISOString() : null,
        } as Prisma.InputJsonValue,
      },
    });
    return {
      created: created.created,
      givingRecordId: created.record.id,
      settlementAt: pending?.settlementAt ?? null,
      providerFund: review.providerFund,
      intentFund: review.intentFund,
      intentAmount: review.intentAmount,
      grossAmount: review.grossAmount,
      reason: review.reason,
    };
  });

  if (posted.created) {
    void import("@/lib/finance-team/processor-auto-server")
      .then((queue) => queue.enqueueProcessorReconciliation(posted.givingRecordId))
      .catch(() => console.error("[finance-team] reconciliation queue skipped"));
    void import("@/lib/anedot-thank-you-server")
      .then((thanks) => thanks.queueAnedotThankYou(prisma, posted.givingRecordId))
      .catch(() => undefined);
    void import("@/lib/covenant-partners/server")
      .then((covenant) => covenant.syncAnedotGivingRecord(posted.givingRecordId))
      .catch(() => console.error("[covenant] anedot sync skipped"));
  }

  return {
    created: posted.created,
    givingRecordId: posted.givingRecordId,
    fund,
    settlementAt: posted.settlementAt ? posted.settlementAt.toISOString() : null,
  };
}

import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";
import {
  anedotAccountUid,
  anedotPageAllowed,
  parseAnedotFundAllowlist,
} from "@/lib/anedot-env";
import { anedotFundForPageName, resolveAnedotFundToGivingFund, resolveIntentFundOrNull } from "@/lib/anedot-fund-map";
import { normalizeGivingEmail, recurringGiftNote } from "@/lib/giving-types";
import {
  anedotGiftMutationForEvent,
  anedotLifecycleRank,
  anedotShouldApplyLifecycleTransition,
} from "@/lib/anedot-lifecycle";
import { anedotReviewLabel, anedotReviewShouldAlert, disposeAnedotCompletedPayment } from "@/lib/anedot-intent-reconcile";
import {
  anedotAccountAccepted,
  anedotAccountUid as uidFromPayload,
  anedotActionPageIdFromPayload,
  anedotActionPageName,
  anedotCurrencyCode,
  anedotDonationFromPayload,
  anedotDonationIdFromEnvelope,
  anedotDonorEmail,
  anedotDonorName,
  anedotEventAmountDollars,
  anedotCompletedAtMs,
  anedotEventAtMs,
  anedotEventType,
  anedotFeeAmountDollars,
  anedotFrequency,
  anedotGivenOnDateKey,
  anedotGrossAmountDollars,
  anedotIntentReferenceFromPayload,
  anedotIsRecurring,
  anedotLifecycleStatusForEvent,
  anedotNetAmountDollars,
  anedotPaymentSource,
  isKnownAnedotCommitmentEvent,
  isKnownAnedotDonationEvent,
  packAnedotSchedule,
  parseAnedotWebhookJson,
  singleMemberMatch,
  unpackAnedotSchedule,
  type AnedotWebhookEnvelope,
} from "@/lib/anedot-payload";
import { queueAnedotThankYou } from "@/lib/anedot-thank-you-server";
import {
  txApplyAnedotFullReversal,
  txApplyAnedotPartialReversal,
  txCreateAnedotGivingRecord,
  txFindGivingRecordByAnedotDonationId,
  txFindIntentByReference,
  txFinalizeAnedotWebhookDelivery,
  txMarkPendingAnedotSettlementApplied,
  txReserveAnedotWebhookDelivery,
  txSavePendingAnedotSettlement,
  txUpsertAnedotLedger,
} from "@/lib/anedot-tx-server";
import {
  anedotSettlementAt,
  anedotSettlementResourceId,
  holdAnedotSettlement,
  queueHeldAnedotSettlement,
  settlementDateForLedger,
} from "@/lib/anedot-settlement-queue";
import { isAnedotWebhookTestRequest, verifyAnedotWebhookSignature } from "@/lib/anedot-webhook-signature";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { reconciliationAlertRecipients } from "@/lib/finance-team/processor-auto-server";
import { Prisma } from "@prisma/client";

export type AnedotWebhookProcessResult = {
  status: number;
  outcome: string;
  anedotDonationId?: string;
};

function bindNewDonationEvent(eventType: string): boolean {
  return eventType === "donation_completed" || eventType === "donation_settled";
}

function requiresVerifiedAmount(eventType: string, existingRecordId: string | null): boolean {
  if (eventType === "donation_completed" || eventType === "donation_settled") {
    return !existingRecordId;
  }
  return false;
}

async function rememberAnedotReview(
  tx: Prisma.TransactionClient,
  data: {
    anedotDonationId: string;
    intentId: string | null;
    userId: string | null;
    donorName: string | null;
    donorEmail?: string | null;
    reason: string;
    status: string;
    intentFund: string | null;
    providerFund: string | null;
    intentAmount: number | null;
    grossAmount: number | null;
    netAmount: number | null;
    feeAmount: number | null;
    eventType: string;
    completedAt: Date | null;
    windowState: string;
  },
) {
  const existing = await tx.givingAnedotReviewItem.findUnique({
    where: { anedotDonationId: data.anedotDonationId },
    select: { id: true, alertedAt: true, status: true, reason: true },
  });
  if (!existing) {
    try {
      await tx.givingAnedotReviewItem.create({ data: { ...data, donorEmail: data.donorEmail ?? null } });
      return true;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
      throw error;
    }
  }
  if (
    (existing.reason === "webhook_recovery_failed" || existing.reason === "settlement_waiting") &&
    data.reason !== existing.reason
  ) {
    await tx.givingAnedotReviewItem.update({
      where: { id: existing.id },
      data: {
        reason: data.reason,
        status: data.status,
        providerFund: data.providerFund,
        grossAmount: data.grossAmount,
        netAmount: data.netAmount,
        feeAmount: data.feeAmount,
        ...(existing.reason === "settlement_waiting"
          ? {
              intentId: data.intentId,
              userId: data.userId,
              donorName: data.donorName,
              donorEmail: data.donorEmail ?? null,
              intentFund: data.intentFund,
              intentAmount: data.intentAmount,
              eventType: data.eventType,
              completedAt: data.completedAt,
              windowState: data.windowState,
            }
          : {}),
      },
    });
  } else if (data.status === "recovered" || (data.status === "noted" && existing.status === "open")) {
    await tx.givingAnedotReviewItem.update({
      where: { id: existing.id },
      data: { status: data.status, reason: data.reason },
    });
  }
  return anedotReviewShouldAlert(existing);
}

async function notifyAnedotReview(donationId: string, reason: string) {
  const recipients = await reconciliationAlertRecipients();
  const payload = { title: "Anedot payment needs review", body: anedotReviewLabel(reason), url: "/finance" };
  for (const userId of recipients) {
    await recordPushInboxItem(userId, payload, `finance-anedot-review:${donationId}`).catch(() => undefined);
  }
  await prisma.givingAnedotReviewItem.update({
    where: { anedotDonationId: donationId },
    data: { alertedAt: new Date() },
  }).catch(() => undefined);
}

export async function processAnedotWebhook(input: {
  rawBody: string;
  signature: string | null;
  requestId: string | null;
  secret: string;
}): Promise<AnedotWebhookProcessResult> {
  if (!verifyAnedotWebhookSignature(input.rawBody, input.signature, input.secret)) {
    return { status: 401, outcome: "invalid_signature" };
  }

  if (isAnedotWebhookTestRequest(input.requestId)) {
    return { status: 200, outcome: "test_acknowledged" };
  }

  if (!useDatabase()) {
    return { status: 503, outcome: "database_unavailable" };
  }

  const envelope = parseAnedotWebhookJson(input.rawBody);
  if (!envelope) {
    return { status: 400, outcome: "invalid_json" };
  }

  const eventType = anedotEventType(envelope);
  if (!eventType) {
    return { status: 400, outcome: "missing_event" };
  }

  if (!input.requestId?.trim()) {
    return { status: 400, outcome: "missing_request_id" };
  }
  const requestId = input.requestId.trim();

  const configuredUid = anedotAccountUid();
  if (!configuredUid) {
    return { status: 503, outcome: "account_uid_not_configured" };
  }

  const payloadUid = uidFromPayload(envelope);
  if (!anedotAccountAccepted(eventType, payloadUid, configuredUid)) {
    return { status: 403, outcome: "account_mismatch" };
  }

  const payloadPageId = anedotActionPageIdFromPayload(envelope);
  if (!anedotPageAllowed(payloadPageId)) {
    return { status: 403, outcome: "action_page_mismatch" };
  }

  if (isKnownAnedotCommitmentEvent(eventType)) {
    return { status: 200, outcome: "commitment_acknowledged" };
  }

  if (!isKnownAnedotDonationEvent(eventType)) {
    return { status: 200, outcome: "ignored_unknown_event" };
  }

  const donationId = anedotDonationIdFromEnvelope(envelope);
  if (!donationId) {
    return { status: 422, outcome: "missing_donation_id" };
  }

  const currency = anedotCurrencyCode(envelope);
  if (currency !== "USD") {
    return { status: 422, outcome: "unsupported_currency" };
  }

  const webhookGross = anedotGrossAmountDollars(envelope);
  const priorLedger = eventType === "donation_settled" && webhookGross === null
    ? await prisma.givingAnedotDonationLedger.findUnique({
        where: { anedotDonationId: donationId },
        select: { grossAmount: true, givingRecordId: true },
      })
    : null;
  const holdSettlement = holdAnedotSettlement({
    eventType,
    webhookGross,
    ledgerGross: priorLedger?.grossAmount ?? null,
    givingRecordId: priorLedger?.givingRecordId ?? null,
  });

  let thankYouRecordId: string | null = null;
  let covenantRecordId: string | null = null;
  let reconcileRecordId: string | null = null;
  let reconcileReopen = false;
  let outcome = "ledger_updated";

  try {
    if (holdSettlement) {
      const held = await prisma.$transaction(async (tx) => {
        const queued = await queueHeldAnedotSettlement({
          reserve: () => txReserveAnedotWebhookDelivery(tx, {
            requestId,
            eventType,
            anedotDonationId: donationId,
            outcome: "processing",
          }),
          save: () => txSavePendingAnedotSettlement(tx, {
            anedotDonationId: donationId,
            settlementAt: anedotSettlementAt(envelope),
            resourceId: anedotSettlementResourceId(envelope),
            requestId,
          }).then(() => undefined),
          finalize: (outcome) => txFinalizeAnedotWebhookDelivery(tx, requestId, outcome),
        });
        if (queued.outcome !== "settlement_queued") return { ...queued, alert: false };
        const review = await tx.givingAnedotReviewItem.findUnique({
          where: { anedotDonationId: donationId },
          select: { id: true },
        });
        if (review) return { ...queued, alert: false };
        const alert = await rememberAnedotReview(tx, {
          anedotDonationId: donationId,
          intentId: null,
          userId: null,
          donorName: anedotDonorName(envelope),
          donorEmail: normalizeGivingEmail(anedotDonorEmail(envelope)),
          reason: "settlement_waiting",
          status: "open",
          intentFund: null,
          providerFund: null,
          intentAmount: null,
          grossAmount: null,
          netAmount: anedotNetAmountDollars(envelope),
          feeAmount: anedotFeeAmountDollars(anedotDonationFromPayload(envelope)),
          eventType,
          completedAt: null,
          windowState: "in_window",
        });
        return { ...queued, alert };
      });
      if (held.alert) await notifyAnedotReview(donationId, "settlement_waiting");
      return { status: held.status, outcome: held.outcome, anedotDonationId: donationId };
    }

    const result = await prisma.$transaction(async (tx) => {
      const reserved = await txReserveAnedotWebhookDelivery(tx, {
        requestId,
        eventType,
        anedotDonationId: donationId,
        outcome: "processing",
      });
      if (reserved.duplicate) {
        return { status: 200, outcome: "duplicate_request" as const };
      }

      const existingLedger = await tx.givingAnedotDonationLedger.findUnique({
        where: { anedotDonationId: donationId },
      });

      const paymentSource =
        anedotPaymentSource(envelope) ?? existingLedger?.paymentSource ?? null;
      const nextLifecycle = anedotLifecycleStatusForEvent(eventType, paymentSource);
      const nextRank = anedotLifecycleRank(nextLifecycle);
      const eventAtMs = anedotEventAtMs(envelope);

      if (existingLedger) {
        const stale = anedotShouldApplyLifecycleTransition({
          currentStatus: existingLedger.lifecycleStatus,
          currentRank: existingLedger.lifecycleRank,
          nextStatus: nextLifecycle,
          nextRank,
          eventType,
          eventAtMs,
          lastEventAtMs: existingLedger.lastEventAt.getTime(),
        });
        if (!stale.apply) {
          await txFinalizeAnedotWebhookDelivery(tx, requestId, `rejected_${stale.reason}`);
          return { status: 200, outcome: stale.reason as string };
        }
      }

      const donation = anedotDonationFromPayload(envelope);
      let gross = anedotGrossAmountDollars(envelope) ?? existingLedger?.grossAmount ?? null;
      const netAmount = anedotNetAmountDollars(envelope);
      const feeAmount = anedotFeeAmountDollars(donation);
      const fundSlug =
        resolveAnedotFundToGivingFund(donation?.fund, parseAnedotFundAllowlist()) ??
        anedotFundForPageName(anedotActionPageName(envelope)) ??
        (existingLedger?.fund ? resolveIntentFundOrNull(existingLedger.fund) : null);

      const existingRecord = existingLedger?.givingRecordId
        ? await tx.givingRecord.findUnique({ where: { id: existingLedger.givingRecordId } })
        : await txFindGivingRecordByAnedotDonationId(tx, donationId);

      const existingRecordId = existingRecord?.id ?? null;
      const bindNew = bindNewDonationEvent(eventType) && !existingRecordId;
      const verifyAmount = requiresVerifiedAmount(eventType, existingRecordId);

      const intentRef = anedotIntentReferenceFromPayload(envelope);
      const intentRow = intentRef ? await txFindIntentByReference(tx, intentRef) : null;
      const token = !intentRef ? "absent" : intentRow ? "valid" : "invalid";
      const completedAtMs = anedotCompletedAtMs(envelope);
      const completedAt = completedAtMs == null ? null : new Date(completedAtMs);
      let emailUserId: string | null = null;
      const donorEmail = normalizeGivingEmail(anedotDonorEmail(envelope));
      if (donorEmail) {
        const people = await tx.user.findMany({
          where: { email: { equals: donorEmail, mode: "insensitive" } },
          select: { id: true },
          take: 2,
        });
        emailUserId = singleMemberMatch(people.map((person) => person.id));
      }
      const disposition = disposeAnedotCompletedPayment({
        token,
        intent: intentRow
          ? {
              id: intentRow.id,
              userId: intentRow.userId,
              amount: intentRow.amount,
              fund: intentRow.fund,
              expiresAt: intentRow.expiresAt,
              consumedAt: intentRow.consumedAt,
            }
          : null,
        existingLedger: existingLedger
          ? {
              userId: existingLedger.userId,
              fund: existingLedger.fund,
              grossAmount: existingLedger.grossAmount,
              currency: existingLedger.currency,
            }
          : null,
        webhookAmount: gross,
        webhookNet: netAmount,
        webhookFee: feeAmount,
        coverFees: intentRow?.coverFees === true,
        webhookFund: fundSlug,
        bindNewDonation: bindNew,
        requireVerifiedAmount: verifyAmount,
        completedAt,
        verifiedDonor: Boolean(intentRow?.userId || emailUserId || existingLedger?.userId),
      });

      if (disposition.action === "reject") {
        await txFinalizeAnedotWebhookDelivery(tx, requestId, `rejected_${disposition.reason}`);
        return { status: 422, outcome: disposition.reason, reviewAlert: null as null };
      }
      if (disposition.action === "queue") {
        if (eventType === "donation_settled") {
          await txSavePendingAnedotSettlement(tx, {
            anedotDonationId: donationId,
            settlementAt: anedotSettlementAt(envelope),
            resourceId: anedotSettlementResourceId(envelope),
            requestId,
          });
        }
        const reviewAlert = await rememberAnedotReview(tx, {
          anedotDonationId: donationId,
          intentId: intentRow?.id ?? null,
          userId: intentRow?.userId ?? null,
          donorName: anedotDonorName(envelope),
          donorEmail,
          reason: disposition.reason,
          status: "open",
          intentFund: intentRow?.fund ?? null,
          providerFund: fundSlug,
          intentAmount: intentRow?.amount ?? null,
          grossAmount: gross,
          netAmount,
          feeAmount,
          eventType,
          completedAt,
          windowState: disposition.windowState,
        });
        await txFinalizeAnedotWebhookDelivery(tx, requestId, "queued_for_review");
        return { status: 200, outcome: "queued_for_review", reviewAlert: reviewAlert ? { donationId, reason: disposition.reason } : null };
      }

      const reconciled = disposition.reconciled;
      let ownerUserId = reconciled.userId ?? existingLedger?.userId ?? intentRow?.userId ?? emailUserId ?? null;
      const confirmedFund = resolveIntentFundOrNull(reconciled.fund);
      if (bindNew && !confirmedFund) {
        await txFinalizeAnedotWebhookDelivery(tx, requestId, "rejected_invalid_fund");
        return { status: 422, outcome: "invalid_fund" };
      }

      if (verifyAmount && (gross === null || gross <= 0)) {
        await txFinalizeAnedotWebhookDelivery(tx, requestId, "rejected_missing_amount");
        return { status: 422, outcome: "missing_amount" };
      }

      const existingEffective =
        existingRecord?.effectiveAmount ?? existingRecord?.amount ?? gross ?? 0;

      const mutation = anedotGiftMutationForEvent({
        eventType,
        paymentSource,
        grossAmount: gross,
        netAmount,
        eventAmount: anedotEventAmountDollars(envelope),
        contributionAmount: reconciled.amount,
        existingGivingRecordId: existingRecordId,
        existingEffectiveAmount: existingEffective,
      });

      let givingRecordId = existingRecordId;
      let ledgerEffective = existingLedger?.effectiveAmount ?? (existingRecord ? existingEffective : null);
      let ledgerReversed = existingLedger?.reversedAmount ?? 0;

      const storedSchedule = unpackAnedotSchedule(existingLedger?.commitmentUid ?? null);
      const frequency = anedotFrequency(envelope) ?? storedSchedule.frequency;
      const reversalNote = (detail: string) =>
        `${existingRecord?.notes ?? "Anedot hosted checkout."} ${detail}`.trim();
      const donorCoveredFee =
        feeAmount != null &&
        feeAmount > 0 &&
        gross != null &&
        reconciled.amount + 0.02 < gross &&
        Math.abs(gross - (reconciled.amount + feeAmount)) <= 0.02;
      const pageName = anedotActionPageName(envelope);
      const covenantDesignation = Boolean(pageName && anedotFundForPageName(pageName) === "tithe" && /covenant/i.test(pageName));
      const giftNote = [
        donorCoveredFee
          ? `Donor covered processing fees: $${feeAmount!.toFixed(2)}.`
          : feeAmount
            ? `Processing fees withheld: $${feeAmount.toFixed(2)}.`
            : "",
        covenantDesignation ? "Designation: Covenant Partners." : "",
        anedotIsRecurring(envelope) || (frequency && frequency !== "once") ? recurringGiftNote(frequency) : "",
      ].filter(Boolean).join(" ");

      if (mutation.kind === "create" && confirmedFund) {
        const created = await txCreateAnedotGivingRecord(tx, {
          anedotDonationId: donationId,
          grossAmount: mutation.grossAmount,
          effectiveAmount: mutation.effectiveAmount,
          currency,
          fund: confirmedFund,
          donorName: anedotDonorName(envelope),
          donorEmail: anedotDonorEmail(envelope),
          userId: ownerUserId ?? undefined,
          givenOn: anedotGivenOnDateKey(envelope),
          notes: reversalNote(giftNote),
        });
        givingRecordId = created.record.id;
        ledgerEffective = mutation.effectiveAmount;
        if (created.created) {
          thankYouRecordId = created.record.id;
          reconcileRecordId = created.record.id;
          covenantRecordId = created.record.id;
          outcome = "gift_confirmed";
        } else {
          outcome = "gift_already_confirmed";
        }
      } else if (mutation.kind === "confirm_settlement" && givingRecordId) {
        reconcileRecordId = givingRecordId;
        reconcileReopen = true;
        outcome = "gift_already_confirmed";
      } else if (mutation.kind === "full_reversal" && givingRecordId) {
        const prior = existingEffective;
        await txApplyAnedotFullReversal(tx, {
          givingRecordId,
          anedotDonationId: donationId,
          eventType,
          requestId,
          priorEffective: prior,
          note: reversalNote(`Reversed (${eventType.replace("donation_", "")}). Original gift retained for audit.`),
        });
        ledgerEffective = 0;
        ledgerReversed = (existingLedger?.reversedAmount ?? 0) + prior;
        covenantRecordId = givingRecordId;
        reconcileRecordId = givingRecordId;
        reconcileReopen = true;
        outcome = "gift_reversed";
      } else if (mutation.kind === "partial_reversal" && givingRecordId) {
        await txApplyAnedotPartialReversal(tx, {
          givingRecordId,
          anedotDonationId: donationId,
          eventType,
          requestId,
          nextEffective: mutation.effectiveAmount,
          reversedDelta: mutation.reversedDelta,
          note: reversalNote(
            `Adjusted (${eventType.replace("donation_", "")}). Effective amount $${mutation.effectiveAmount.toFixed(2)}.`,
          ),
        });
        ledgerEffective = mutation.effectiveAmount;
        ledgerReversed = (existingLedger?.reversedAmount ?? 0) + mutation.reversedDelta;
        covenantRecordId = givingRecordId;
        reconcileRecordId = givingRecordId;
        reconcileReopen = true;
        outcome = "gift_adjusted";
      } else if (eventType === "donation_completed" && paymentSource === "bank_account") {
        outcome = "awaiting_settlement";
      }

      const pendingSettlement = await tx.givingAnedotPendingSettlement.findUnique({
        where: { anedotDonationId: donationId },
      });
      const settlementAt = settlementDateForLedger(
        anedotSettlementAt(envelope) ?? (donation?.settlement_date ? new Date(donation.settlement_date) : null),
        pendingSettlement,
      );
      const payloadCommitment = typeof envelope.payload?.commitment_uid === "string" ? envelope.payload.commitment_uid.trim() : "";
      const commitmentUid = packAnedotSchedule(
        frequency,
        payloadCommitment || storedSchedule.commitmentUid,
      );

      await txUpsertAnedotLedger(tx, {
        anedotDonationId: donationId,
        intentId: reconciled.intentId || existingLedger?.intentId || null,
        userId: ownerUserId,
        fund: reconciled.fund,
        grossAmount: gross,
        netAmount,
        feeAmount,
        effectiveAmount: ledgerEffective,
        reversedAmount: ledgerReversed,
        currency,
        paymentSource,
        lifecycleStatus: nextLifecycle,
        lifecycleRank: nextRank,
        givingRecordId,
        commitmentUid,
        actionPageId: payloadPageId ?? existingLedger?.actionPageId ?? null,
        settlementAt,
        lastEventType: eventType,
        lastEventAt: new Date(eventAtMs),
      });

      if (givingRecordId && pendingSettlement && !pendingSettlement.appliedAt) {
        await txMarkPendingAnedotSettlementApplied(tx, donationId, new Date());
      }

      if (intentRow && reconciled.intentId && !intentRow.consumedAt && outcome === "gift_confirmed") {
        await tx.givingAnedotIntent.update({
          where: { id: intentRow.id },
          data: { consumedAt: new Date() },
        });
      }

      let reviewAlert: { donationId: string; reason: string } | null = null;
      if (outcome === "gift_confirmed") {
        await tx.givingAnedotReviewItem.updateMany({
          where: { anedotDonationId: donationId, status: "open" },
          data: { status: "recovered" },
        });
      }
      if (disposition.outsideWindow && outcome === "gift_confirmed") {
        const alert = await rememberAnedotReview(tx, {
          anedotDonationId: donationId,
          intentId: intentRow?.id ?? null,
          userId: ownerUserId,
          donorName: anedotDonorName(envelope),
          donorEmail,
          reason: "expired_checkout",
          status: "noted",
          intentFund: intentRow?.fund ?? null,
          providerFund: fundSlug,
          intentAmount: intentRow?.amount ?? null,
          grossAmount: gross,
          netAmount,
          feeAmount,
          eventType,
          completedAt,
          windowState: disposition.windowState,
        });
        if (alert) reviewAlert = { donationId, reason: "expired_checkout" };
      }

      await txFinalizeAnedotWebhookDelivery(tx, requestId, outcome);
      return { status: 200, outcome, reviewAlert };
    });

    if (reconcileRecordId) {
      void import("@/lib/finance-team/processor-auto-server")
        .then((queue) => queue.enqueueProcessorReconciliation(reconcileRecordId as string, { reopen: reconcileReopen }))
        .catch(() => console.error("[finance-team] reconciliation queue skipped"));
    }
    if (thankYouRecordId) {
      void queueAnedotThankYou(prisma, thankYouRecordId);
    }
    if (covenantRecordId) {
      void import("@/lib/covenant-partners/server")
        .then((covenant) => covenant.syncAnedotGivingRecord(covenantRecordId as string))
        .catch((error) => console.error("[covenant] anedot sync skipped", error));
    }

    const reviewAlert = "reviewAlert" in result ? result.reviewAlert : null;
    if (reviewAlert) await notifyAnedotReview(reviewAlert.donationId, reviewAlert.reason);
    return { status: result.status, outcome: result.outcome, anedotDonationId: donationId };
  } catch (error) {
    console.error("Anedot webhook ledger error:", error);
    const existing = await prisma.givingAnedotReviewItem.findUnique({
      where: { anedotDonationId: donationId },
      select: { id: true, alertedAt: true },
    }).catch(() => null);
    if (!existing) {
      await prisma.givingAnedotReviewItem.create({
        data: { anedotDonationId: donationId, reason: "webhook_recovery_failed", status: "open", eventType },
      }).catch(() => undefined);
      if (anedotReviewShouldAlert(existing)) await notifyAnedotReview(donationId, "webhook_recovery_failed").catch(() => undefined);
    }
    return { status: 500, outcome: "ledger_error" };
  }
}

/** Test helper — build envelope without I/O. */
export function anedotSampleDonationCompletedEnvelope(
  overrides?: Partial<AnedotWebhookEnvelope>,
): AnedotWebhookEnvelope {
  return {
    event: "donation_completed",
    payload: {
      account_uid: "test-account",
      action_page_id: "test-page",
      source: "credit_card",
      amount_in_dollars: "50.0",
      net_amount: "46.70",
      frequency: "once",
      recurring: "false",
      email: "donor@example.com",
      name: "Test Donor",
      date_iso8601: "2026-11-10",
      utm_content: "intent.test",
      donation: {
        id: "d-test-donation",
        fund: { identifier: "1001", name: "General Fund" },
        fees: { anedot_fees: { amount: "3.30" }, vendor_fees: [] },
      },
    },
    ...overrides,
  };
}

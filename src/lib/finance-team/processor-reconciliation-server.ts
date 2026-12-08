import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { FinanceAuthError, type FinanceActor } from "@/lib/finance-team/access-server";
import { donorCoveredFeeCentsFromNotes, splitProcessorGift } from "@/lib/finance-team/processor-gift";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import {
  ANEDOT_SETTLEMENT_NOTE,
  anedotSettlementDraft,
  publicSettlementError,
  reconciliationStatus,
  settlementApprovalError,
  settlementWritePlan,
  stripeSettlementDraft,
  summarizePreview,
  type ProcessorPreviewLine,
  type SettlementDraft,
  type StoredSettlement,
} from "@/lib/finance-team/processor-reconciliation";
import { interpretAnedotSettlement, interpretStripeSettlement } from "@/lib/finance-team/processor-settlement";
import { getStripe } from "@/lib/stripe-server";

export class ProcessorSettlementError extends Error {}

function assertSeniorPastor(actor: FinanceActor) {
  if (!actor.isSeniorPastor) throw new FinanceAuthError();
}

function recordId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function centsFromAmount(amount: number | null | undefined) {
  return amount == null ? null : Math.round(amount * 100);
}

type StripeRead = {
  lookup: "ok" | "not_found" | "unavailable";
  chargeObserved: boolean;
  chargeAmountCents: number | null;
  amountRefundedCents: number | null;
  balanceTransactionId: string | null;
  balanceFeeCents: number | null;
  balanceNetCents: number | null;
  balanceStatus: string | null;
  metadataFeeCents: number | null;
};

function emptyRead(lookup: StripeRead["lookup"]): StripeRead {
  return {
    lookup,
    chargeObserved: false,
    chargeAmountCents: null,
    amountRefundedCents: null,
    balanceTransactionId: null,
    balanceFeeCents: null,
    balanceNetCents: null,
    balanceStatus: null,
    metadataFeeCents: null,
  };
}

function numberOrNull(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function metadataFeeCents(metadata: unknown) {
  if (!metadata || typeof metadata !== "object" || !("feeAmount" in metadata)) return null;
  const raw = (metadata as { feeAmount?: unknown }).feeAmount;
  if (raw == null || raw === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

function readPayment(root: unknown): StripeRead {
  const base = root && typeof root === "object" ? root as Record<string, unknown> : null;
  const intent = base?.payment_intent && typeof base.payment_intent === "object"
    ? base.payment_intent as Record<string, unknown>
    : null;
  const charge = intent?.latest_charge && typeof intent.latest_charge === "object"
    ? intent.latest_charge as Record<string, unknown>
    : null;
  const metadata = metadataFeeCents(base?.metadata);
  if (!charge) return { ...emptyRead("ok"), metadataFeeCents: metadata };
  const txn = charge.balance_transaction && typeof charge.balance_transaction === "object"
    ? charge.balance_transaction as Record<string, unknown>
    : null;
  return {
    lookup: "ok",
    chargeObserved: true,
    chargeAmountCents: numberOrNull(charge.amount),
    amountRefundedCents: numberOrNull(charge.amount_refunded),
    balanceTransactionId: typeof txn?.id === "string" ? txn.id : null,
    balanceFeeCents: txn ? numberOrNull(txn.fee) : null,
    balanceNetCents: txn ? numberOrNull(txn.net) : null,
    balanceStatus: typeof txn?.status === "string" ? txn.status : null,
    metadataFeeCents: metadata,
  };
}

function stripeMiss(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "resource_missing";
}

async function readStripe(record: { stripeSessionId: string | null; stripeInvoiceId: string | null }): Promise<StripeRead> {
  if (!record.stripeSessionId && !record.stripeInvoiceId) return emptyRead("ok");
  try {
    const stripe = getStripe();
    if (record.stripeSessionId) {
      const session = await stripe.checkout.sessions.retrieve(record.stripeSessionId, {
        expand: ["payment_intent.latest_charge.balance_transaction"],
      });
      return readPayment(session);
    }
    const invoice = await stripe.invoices.retrieve(record.stripeInvoiceId!, {
      expand: ["payment_intent.latest_charge.balance_transaction"],
    });
    return readPayment(invoice);
  } catch (error) {
    return emptyRead(stripeMiss(error) ? "not_found" : "unavailable");
  }
}

async function mapPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>) {
  const results = new Array<R>(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]);
    }
  }
  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, () => run()));
  return results;
}

async function collectDrafts(): Promise<SettlementDraft[]> {
  const records = await prisma.givingRecord.findMany({
    where: { source: { in: ["stripe", "anedot"] } },
    select: {
      id: true,
      source: true,
      amount: true,
      amountCents: true,
      fund: true,
      givenOn: true,
      notes: true,
      stripeSessionId: true,
      stripeInvoiceId: true,
      anedotDonationId: true,
      anedotReversalStatus: true,
    },
    orderBy: { givenOn: "desc" },
  });
  const ledgers = await prisma.givingAnedotDonationLedger.findMany({
    where: { givingRecordId: { in: records.map((row) => row.id) } },
    select: {
      givingRecordId: true,
      grossAmount: true,
      netAmount: true,
      feeAmount: true,
      reversedAmount: true,
      lifecycleStatus: true,
      settlementAt: true,
    },
  });
  const ledgerByGift = new Map(ledgers.map((row) => [row.givingRecordId, row]));
  const stripeRecords = records.filter((row) => row.source === "stripe");
  const stripeReads = await mapPool(stripeRecords, 4, (row) => readStripe(row));
  const stripeById = new Map(stripeRecords.map((row, index) => [row.id, stripeReads[index]]));
  return records.map((record) => {
    if (record.source === "anedot") {
      const ledger = ledgerByGift.get(record.id);
      const split = splitProcessorGift({
        amount: record.amount,
        effectiveAmount: null,
        grossAmount: ledger?.grossAmount,
        netAmount: ledger?.netAmount,
        feeAmount: ledger?.feeAmount,
        reversalStatus: record.anedotReversalStatus,
      });
      const original = split.status === "reversed"
        ? (ledger?.grossAmount == null ? Math.round(record.amount * 100) : Math.round(ledger.grossAmount * 100))
        : split.contributionCents;
      const facts = interpretAnedotSettlement({
        contributionCents: original,
        grossCents: centsFromAmount(ledger?.grossAmount),
        netCents: centsFromAmount(ledger?.netAmount),
        feeCents: centsFromAmount(ledger?.feeAmount),
        reversedCents: centsFromAmount(ledger?.reversedAmount),
        lifecycle: ledger?.lifecycleStatus ?? null,
        settled: Boolean(ledger?.settlementAt),
      });
      return anedotSettlementDraft({
        givingRecordId: record.id,
        givenOn: record.givenOn,
        fund: record.fund,
        reference: record.anedotDonationId,
        originalContributionCents: original,
        ledgerFound: Boolean(ledger),
        settlementDate: ledger?.settlementAt ? ledger.settlementAt.toISOString() : null,
        facts,
      });
    }
    const read = stripeById.get(record.id) ?? emptyRead("unavailable");
    const contributionCents = record.amountCents ?? Math.round(record.amount * 100);
    const recorded = read.metadataFeeCents != null ? read.metadataFeeCents : donorCoveredFeeCentsFromNotes(record.notes);
    const facts = interpretStripeSettlement({
      contributionCents,
      chargeAmountCents: read.chargeAmountCents,
      amountRefundedCents: read.amountRefundedCents,
      balanceAmountCents: null,
      balanceFeeCents: read.balanceFeeCents,
      balanceNetCents: read.balanceNetCents,
      balanceStatus: read.balanceStatus,
      recordedCoveredFeeCents: recorded,
    });
    return stripeSettlementDraft({
      givingRecordId: record.id,
      givenOn: record.givenOn,
      fund: record.fund,
      reference: record.stripeSessionId || record.stripeInvoiceId,
      hasReference: Boolean(record.stripeSessionId || record.stripeInvoiceId),
      lookup: read.lookup,
      chargeObserved: read.chargeObserved,
      balanceTransactionId: read.balanceTransactionId,
      facts,
    });
  });
}

function publicPreview(drafts: SettlementDraft[], gifts: { id: string; source: string }[], settlements: { givingRecordId: string; processorFeeCents: number | null; payoutStatus: string }[]) {
  const lines: ProcessorPreviewLine[] = drafts.map((draft) => draft.line);
  return {
    mode: "preview" as const,
    generatedAt: new Date().toISOString(),
    lines,
    summary: summarizePreview(lines),
    anedotNote: ANEDOT_SETTLEMENT_NOTE,
    status: reconciliationStatus(gifts, settlements),
  };
}

async function currentStatus() {
  const [gifts, settlements] = await Promise.all([
    prisma.givingRecord.findMany({
      where: { source: { in: ["stripe", "anedot"] } },
      select: { id: true, source: true },
    }),
    prisma.givingProcessorSettlement.findMany({
      select: { givingRecordId: true, processorFeeCents: true, payoutStatus: true },
    }),
  ]);
  return { gifts, settlements, status: reconciliationStatus(gifts, settlements) };
}

export async function processorReconciliationStatus(actor: FinanceActor) {
  assertSeniorPastor(actor);
  const current = await currentStatus();
  return current.status;
}

export async function previewProcessorSettlement(actor: FinanceActor) {
  assertSeniorPastor(actor);
  try {
    if (!process.env.STRIPE_SECRET_KEY?.trim()) {
      throw new ProcessorSettlementError("Stripe is not configured for this deployment.");
    }
    const [drafts, current] = await Promise.all([collectDrafts(), currentStatus()]);
    return publicPreview(drafts, current.gifts, current.settlements);
  } catch (error) {
    if (error instanceof ProcessorSettlementError || error instanceof FinanceAuthError) throw error;
    console.error("[finance-team] processor preview failed");
    throw new ProcessorSettlementError(publicSettlementError(error));
  }
}

export async function applyProcessorSettlement(actor: FinanceActor, phrase: string) {
  assertSeniorPastor(actor);
  const approval = settlementApprovalError(true, phrase);
  if (approval) throw new ProcessorSettlementError(approval);
  if (financePreviewWritesBlocked()) {
    throw new ProcessorSettlementError("Preview deployments cannot change finance records or contact donors.");
  }
  try {
    if (!process.env.STRIPE_SECRET_KEY?.trim()) {
      throw new ProcessorSettlementError("Stripe is not configured for this deployment.");
    }
    const drafts = await collectDrafts();
    const existing = await prisma.givingProcessorSettlement.findMany({
      select: {
        givingRecordId: true,
        source: true,
        contributionCents: true,
        chargedCents: true,
        donorCoveredFeeCents: true,
        processorFeeCents: true,
        churchAbsorbedFeeCents: true,
        refundCents: true,
        adjustmentCents: true,
        netProceedsCents: true,
        balanceStatus: true,
        payoutStatus: true,
        balanceTransactionId: true,
      },
    });
    const plan = settlementWritePlan(drafts, existing.map((row) => ({
      ...row,
      source: row.source === "anedot" ? "anedot" : "stripe",
    })));
    for (const write of plan.writes) {
      await storeOne(actor, write);
    }
    const current = await currentStatus();
    return {
      mode: "applied" as const,
      stored: plan.writes.length,
      unchanged: plan.unchanged,
      skipped: plan.skipped,
      status: current.status,
    };
  } catch (error) {
    if (error instanceof ProcessorSettlementError || error instanceof FinanceAuthError) throw error;
    console.error("[finance-team] processor settlement apply failed");
    throw new ProcessorSettlementError(publicSettlementError(error));
  }
}

async function storeOne(actor: FinanceActor, write: StoredSettlement & { action: "create" | "update" }) {
  const data = {
    contributionCents: write.contributionCents,
    chargedCents: write.chargedCents,
    donorCoveredFeeCents: write.donorCoveredFeeCents,
    processorFeeCents: write.processorFeeCents,
    churchAbsorbedFeeCents: write.churchAbsorbedFeeCents,
    refundCents: write.refundCents,
    adjustmentCents: write.adjustmentCents,
    netProceedsCents: write.netProceedsCents,
    balanceStatus: write.balanceStatus,
    payoutStatus: write.payoutStatus,
    balanceTransactionId: write.balanceTransactionId,
    payoutId: null,
    retrievedAt: new Date(),
    details: { bankDeposit: "not_recorded", payout: "not_recorded" } satisfies Prisma.InputJsonValue,
  };
  const saved = await prisma.givingProcessorSettlement.upsert({
    where: { givingRecordId: write.givingRecordId },
    create: {
      id: `pset-${write.givingRecordId}`,
      givingRecordId: write.givingRecordId,
      source: write.source,
      currency: "usd",
      ...data,
    },
    update: data,
  });
  await prisma.financeAuditEvent.create({
    data: {
      id: recordId("faudit"),
      actorId: actor.user.id,
      actorName: actor.user.name,
      action: write.action === "update" ? "processor_settlement_update" : "processor_settlement_store",
      entityType: "giving_processor_settlement",
      entityId: saved.id,
      summary: "Stored a verified processor settlement without changing the contribution or fund allocation.",
      before: write.action === "update" ? { givingRecordId: write.givingRecordId } : undefined,
      after: {
        processorFeeCents: saved.processorFeeCents,
        churchAbsorbedFeeCents: saved.churchAbsorbedFeeCents,
        donorCoveredFeeCents: saved.donorCoveredFeeCents,
        netProceedsCents: saved.netProceedsCents,
        payoutStatus: saved.payoutStatus,
        adjustmentCents: saved.adjustmentCents,
      },
    },
  });
}

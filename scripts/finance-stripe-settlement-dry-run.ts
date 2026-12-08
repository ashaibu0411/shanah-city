/**
 * Read Stripe balance transactions for stored gifts.
 * Default is read-only. Pass --apply only after the settlement table exists.
 * Does not change GivingRecord amounts or fund allocations.
 * Prints amounts and redacted references only.
 */
import { readFileSync } from "node:fs";
import { donorCoveredFeeCentsFromNotes, splitProcessorGift } from "../src/lib/finance-team/processor-gift";
import { interpretAnedotSettlement, interpretStripeSettlement, type ProcessorSettlementFacts } from "../src/lib/finance-team/processor-settlement";

const apply = process.argv.includes("--apply");
if (apply) {
  console.error("Refusing to write. The Senior Pastor stores verified settlements from Finance, More, Processor Reconciliation after reviewing the preview.");
  process.exit(1);
}

function loadEnvFile(file: string) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.DATABASE_URL) {
    const text = readFileSync(file, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)="?(.*?)"?$/.exec(line);
      if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2];
    }
  }
}

const envFile = process.env.FINANCE_SETTLEMENT_ENV;
if (envFile) loadEnvFile(envFile);

function tail(value: string | null | undefined) {
  if (!value) return null;
  return value.slice(-4);
}

function cents(amount: number | null | undefined) {
  return amount == null ? null : amount;
}

type StoredFact = ProcessorSettlementFacts & { balanceTransactionId: string | null };

async function stripeFacts(record: { amount: number; amountCents: number | null; notes: string | null; stripeSessionId: string | null; stripeInvoiceId: string | null }): Promise<{ facts: StoredFact; reason: string | null }> {
  const { getStripe } = await import("../src/lib/stripe-server");
  const stripe = getStripe();
  const contributionCents = record.amountCents ?? Math.round(record.amount * 100);
  let chargeAmount: number | null = null;
  let amountRefunded: number | null = null;
  let balance: { id: string; amount: number; fee: number; net: number; status: string } | null = null;
  let metadata: Record<string, string> | null = null;
  let reason: string | null = null;

  if (record.stripeSessionId) {
    const session = await stripe.checkout.sessions.retrieve(record.stripeSessionId, {
      expand: ["payment_intent.latest_charge.balance_transaction"],
    });
    metadata = session.metadata ?? null;
    const paymentIntent = session.payment_intent;
    const charge = paymentIntent && typeof paymentIntent !== "string" ? paymentIntent.latest_charge : null;
    const chargeObject = charge && typeof charge !== "string" ? charge : null;
    if (!chargeObject) reason = "charge_not_expanded";
    chargeAmount = chargeObject?.amount ?? null;
    amountRefunded = chargeObject?.amount_refunded ?? null;
    const txn = chargeObject?.balance_transaction;
    balance = txn && typeof txn !== "string" ? { id: txn.id, amount: txn.amount, fee: txn.fee, net: txn.net, status: txn.status } : null;
    if (chargeObject && !balance) reason = "balance_transaction_missing";
  } else if (record.stripeInvoiceId) {
    const invoice = await stripe.invoices.retrieve(record.stripeInvoiceId, {
      expand: ["payment_intent.latest_charge.balance_transaction"],
    });
    metadata = invoice.metadata ?? null;
    const paymentIntent = invoice.payment_intent;
    const charge = paymentIntent && typeof paymentIntent !== "string" ? paymentIntent.latest_charge : null;
    const chargeObject = charge && typeof charge !== "string" ? charge : null;
    if (!chargeObject) reason = "charge_not_expanded";
    chargeAmount = chargeObject?.amount ?? null;
    amountRefunded = chargeObject?.amount_refunded ?? null;
    const txn = chargeObject?.balance_transaction;
    balance = txn && typeof txn !== "string" ? { id: txn.id, amount: txn.amount, fee: txn.fee, net: txn.net, status: txn.status } : null;
    if (chargeObject && !balance) reason = "balance_transaction_missing";
  } else {
    reason = "no_stripe_reference";
  }

  const metaFee = Number(metadata?.feeAmount);
  const recorded = Number.isFinite(metaFee) && metaFee >= 0 ? Math.round(metaFee * 100) : donorCoveredFeeCentsFromNotes(record.notes);
  const facts = interpretStripeSettlement({
    contributionCents,
    chargeAmountCents: cents(chargeAmount),
    amountRefundedCents: cents(amountRefunded),
    balanceAmountCents: balance?.amount ?? null,
    balanceFeeCents: balance?.fee ?? null,
    balanceNetCents: balance?.net ?? null,
    balanceStatus: balance?.status ?? null,
    recordedCoveredFeeCents: recorded,
  });
  return { facts: { ...facts, balanceTransactionId: balance?.id ?? null }, reason: facts.processorFeeCents == null ? reason ?? "fee_not_on_balance_transaction" : null };
}

async function main() {
  const { prisma } = await import("../src/lib/db");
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
  });
  const ledgers = await prisma.givingAnedotDonationLedger.findMany({
    where: { givingRecordId: { in: records.map((row) => row.id) } },
  });
  const ledgerByGift = new Map(ledgers.map((row) => [row.givingRecordId, row]));
  const lines: Array<Record<string, unknown>> = [];
  for (const record of records) {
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
      const facts = interpretAnedotSettlement({
        contributionCents: split.contributionCents,
        grossCents: ledger?.grossAmount == null ? null : Math.round(ledger.grossAmount * 100),
        netCents: ledger?.netAmount == null ? null : Math.round(ledger.netAmount * 100),
        feeCents: ledger?.feeAmount == null ? null : Math.round(ledger.feeAmount * 100),
        reversedCents: ledger?.reversedAmount == null ? null : Math.round(ledger.reversedAmount * 100),
        lifecycle: ledger?.lifecycleStatus ?? null,
        settled: Boolean(ledger?.settlementAt),
      });
      lines.push(summarize(record, facts, null, null));
      if (apply) await store(record.id, "anedot", facts, null);
      continue;
    }
    try {
      const result = await stripeFacts(record);
      lines.push(summarize(record, result.facts, result.reason, result.facts.balanceTransactionId));
      if (apply) await store(record.id, "stripe", result.facts, result.facts.balanceTransactionId);
    } catch (error) {
      lines.push({
        idTail: tail(record.id),
        source: "stripe",
        givenOn: record.givenOn,
        fund: record.fund,
        contributionCents: record.amountCents ?? Math.round(record.amount * 100),
        referenceTail: tail(record.stripeSessionId || record.stripeInvoiceId),
        error: error instanceof Error ? error.name : "stripe_error",
      });
    }
  }
  const verified = lines.filter((line) => line.processorFeeCents != null).length;
  const unknown = lines.length - verified;
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", gifts: lines.length, verifiedFees: verified, feesNotRecorded: unknown, lines }, null, 2));
  await prisma.$disconnect();
}

function summarize(record: { id: string; source: string; givenOn: string; fund: string; stripeSessionId: string | null; stripeInvoiceId: string | null; anedotDonationId: string | null }, facts: ProcessorSettlementFacts, reason: string | null, balanceTransactionId: string | null) {
  return {
    idTail: tail(record.id),
    source: record.source,
    givenOn: record.givenOn,
    fund: record.fund,
    referenceTail: tail(record.stripeSessionId || record.stripeInvoiceId || record.anedotDonationId),
    balanceTail: tail(balanceTransactionId),
    contributionCents: facts.contributionCents,
    chargedCents: facts.chargedCents,
    donorCoveredFeeCents: facts.donorCoveredFeeCents,
    processorFeeCents: facts.processorFeeCents,
    churchAbsorbedFeeCents: facts.churchAbsorbedFeeCents,
    refundCents: facts.refundCents,
    netProceedsCents: facts.netProceedsCents,
    payoutStatus: facts.payoutStatus,
    reason,
  };
}

async function store(givingRecordId: string, source: string, facts: StoredFact, balanceTransactionId: string | null) {
  const { prisma } = await import("../src/lib/db");
  const existing = await prisma.givingProcessorSettlement.findUnique({ where: { givingRecordId } });
  const next = {
    source,
    contributionCents: facts.contributionCents,
    chargedCents: facts.chargedCents,
    donorCoveredFeeCents: facts.donorCoveredFeeCents,
    processorFeeCents: facts.processorFeeCents,
    churchAbsorbedFeeCents: facts.churchAbsorbedFeeCents,
    refundCents: facts.refundCents,
    adjustmentCents: facts.adjustmentCents,
    netProceedsCents: facts.netProceedsCents,
    balanceStatus: facts.balanceStatus,
    payoutStatus: facts.payoutStatus,
    balanceTransactionId,
    retrievedAt: new Date(),
  };
  if (existing && same(existing, next)) return;
  const saved = existing
    ? await prisma.givingProcessorSettlement.update({ where: { givingRecordId }, data: next })
    : await prisma.givingProcessorSettlement.create({ data: { id: `pset-${Date.now().toString(36)}-${givingRecordId.slice(-6)}`, givingRecordId, currency: "usd", ...next } });
  await prisma.financeAuditEvent.create({
    data: {
      id: `faudit-${Date.now().toString(36)}-${givingRecordId.slice(-6)}`,
      actorId: "system",
      actorName: "Stripe settlement reconciliation",
      action: existing ? "processor_settlement_update" : "processor_settlement_store",
      entityType: "giving_processor_settlement",
      entityId: saved.id,
      summary: "Stored verified processor fee and settlement without changing the contribution.",
      before: existing ? { processorFeeCents: existing.processorFeeCents, netProceedsCents: existing.netProceedsCents } : undefined,
      after: { processorFeeCents: saved.processorFeeCents, netProceedsCents: saved.netProceedsCents, payoutStatus: saved.payoutStatus },
    },
  });
}

function same(existing: { processorFeeCents: number | null; churchAbsorbedFeeCents: number | null; chargedCents: number | null; donorCoveredFeeCents: number | null; netProceedsCents: number | null; payoutStatus: string; balanceTransactionId: string | null }, next: { processorFeeCents: number | null; churchAbsorbedFeeCents: number | null; chargedCents: number | null; donorCoveredFeeCents: number | null; netProceedsCents: number | null; payoutStatus: string; balanceTransactionId: string | null }) {
  return existing.processorFeeCents === next.processorFeeCents
    && existing.churchAbsorbedFeeCents === next.churchAbsorbedFeeCents
    && existing.chargedCents === next.chargedCents
    && existing.donorCoveredFeeCents === next.donorCoveredFeeCents
    && existing.netProceedsCents === next.netProceedsCents
    && existing.payoutStatus === next.payoutStatus
    && existing.balanceTransactionId === next.balanceTransactionId;
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Settlement dry run failed.";
  console.error(/sk_|rk_live|rk_test/.test(message) ? "Settlement dry run failed." : message);
  process.exit(1);
});

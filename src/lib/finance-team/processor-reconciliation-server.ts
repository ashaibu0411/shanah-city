import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { actorAllows, FinanceAuthError, type FinanceActor } from "@/lib/finance-team/access-server";
import { financeAccessPresentation } from "@/lib/finance-team/roles";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { donorCoveredFeeCentsFromNotes, splitProcessorGift } from "@/lib/finance-team/processor-gift";
import { excludedTestGiftIds } from "@/lib/finance-team/processor-test-exclusion";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import {
  ANEDOT_SETTLEMENT_NOTE,
  TEST_EXCLUSION_PHRASE,
  anedotSettlementDraft,
  canonicalSettlement,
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
import { assessPaymentDate, resolveStripeGift, type StripeChargeNode, type StripeInvoicePaymentNode } from "@/lib/finance-team/processor-stripe-read";
import { interpretAnedotSettlement, interpretStripeSettlement } from "@/lib/finance-team/processor-settlement";
import { getStripe } from "@/lib/stripe-server";
import { createMemberReconcileEventScope, lookupStripeSuccessEventCreated } from "@/lib/giving-stripe-reconcile-event-scope";

export const RECONCILIATION_BATCH = 6;

export class ProcessorSettlementError extends Error {}

function assertReconcile(actor: FinanceActor, action: "reconcile_view" | "reconcile_preview" | "reconcile_approve") {
  if (actorAllows(actor, action)) return;
  if (action === "reconcile_approve") throw new ProcessorSettlementError("Reconciliation approval permission is required.");
  if (action === "reconcile_preview") throw new ProcessorSettlementError("Reconciliation preview permission is required.");
  throw new FinanceAuthError();
}

function recordId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function centsFromAmount(amount: unknown) {
  if (amount == null || amount === "") return null;
  if (typeof amount === "number") return Number.isFinite(amount) ? Math.round(amount * 100) : null;
  if (typeof amount === "string") {
    const value = Number(amount);
    return Number.isFinite(value) ? Math.round(value * 100) : null;
  }
  if (typeof amount === "object" && "toNumber" in amount && typeof amount.toNumber === "function") {
    const value = amount.toNumber();
    return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) : null;
  }
  return null;
}

function stripeErrorCode(error: unknown) {
  const record = asRecord(error);
  const code = typeof record?.code === "string" ? record.code : typeof record?.type === "string" ? record.type : "stripe_error";
  return code.slice(0, 80);
}

function referenceTail(value: string) {
  return value.slice(-4);
}

function metadataFeeCents(metadata: unknown) {
  if (!metadata || typeof metadata !== "object" || !("feeAmount" in metadata)) return null;
  const raw = (metadata as { feeAmount?: unknown }).feeAmount;
  if (raw == null || raw === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

function stripeMiss(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "resource_missing";
}

function asRecord(value: unknown) {
  return value && typeof value === "object" ? value as Record<string, unknown> : null;
}

function asCharge(value: unknown): StripeChargeNode | string | null {
  if (typeof value === "string") return value;
  const record = asRecord(value);
  if (!record) return null;
  const txn = asRecord(record.balance_transaction);
  return {
    id: typeof record.id === "string" ? record.id : undefined,
    amount: typeof record.amount === "number" ? record.amount : undefined,
    amount_refunded: typeof record.amount_refunded === "number" ? record.amount_refunded : undefined,
    currency: typeof record.currency === "string" ? record.currency : undefined,
    disputed: record.disputed === true,
    created: typeof record.created === "number" ? record.created : undefined,
    balance_transaction: txn ? {
      id: typeof txn.id === "string" ? txn.id : undefined,
      fee: typeof txn.fee === "number" ? txn.fee : undefined,
      net: typeof txn.net === "number" ? txn.net : undefined,
      status: typeof txn.status === "string" ? txn.status : undefined,
      currency: typeof txn.currency === "string" ? txn.currency : undefined,
      payout: typeof txn.payout === "string" ? txn.payout : null,
      created: typeof txn.created === "number" ? txn.created : undefined,
    } : typeof record.balance_transaction === "string" ? record.balance_transaction : null,
  };
}

function asPayments(value: unknown): StripeInvoicePaymentNode[] {
  const list = asRecord(value);
  const data = Array.isArray(list?.data) ? list.data : Array.isArray(value) ? value : [];
  return data.map((item) => {
    const payment = asRecord(item);
    const nested = asRecord(payment?.payment);
    const intent = asRecord(nested?.payment_intent);
    return {
      status: typeof payment?.status === "string" ? payment.status : undefined,
      currency: typeof payment?.currency === "string" ? payment.currency : undefined,
      amount_paid: typeof payment?.amount_paid === "number" ? payment.amount_paid : null,
      is_default: payment?.is_default === true,
      invoice: typeof payment?.invoice === "string" ? payment.invoice : null,
      payment: {
        type: typeof nested?.type === "string" ? nested.type : undefined,
        payment_intent: intent ? { latest_charge: asCharge(intent.latest_charge) } : typeof nested?.payment_intent === "string" ? nested.payment_intent : null,
        charge: asCharge(nested?.charge),
      },
    };
  });
}

async function hydratePaymentIntent(intent: unknown) {
  const record = asRecord(intent);
  const id = typeof intent === "string" ? intent : typeof record?.id === "string" ? record.id : "";
  if (!id || id.startsWith("pi_test_")) return intent;
  const latest = asRecord(record?.latest_charge);
  if (latest?.balance_transaction && typeof latest.balance_transaction === "object") return intent;
  try {
    return await getStripe().paymentIntents.retrieve(id, { expand: ["latest_charge.balance_transaction"] });
  } catch (error) {
    console.error("[finance-team] payment intent unavailable", referenceTail(id), stripeErrorCode(error));
    return intent;
  }
}

async function hydrateCharge(charge: unknown) {
  const record = asRecord(charge);
  const id = typeof charge === "string" ? charge : typeof record?.id === "string" ? record.id : "";
  if (!id) return charge;
  if (record?.balance_transaction && typeof record.balance_transaction === "object") return charge;
  try {
    return await getStripe().charges.retrieve(id, { expand: ["balance_transaction"] });
  } catch (error) {
    console.error("[finance-team] charge unavailable", referenceTail(id), stripeErrorCode(error));
    return charge;
  }
}

async function retrieveInvoice(invoiceId: string) {
  const stripe = getStripe();
  const invoice = await stripe.invoices.retrieve(invoiceId);
  let payments: unknown = invoice.payments;
  try {
    const listed = await stripe.invoicePayments.list({
      invoice: invoiceId,
      limit: 10,
      expand: ["data.payment.payment_intent", "data.payment.charge"],
    });
    const data = [];
    for (const item of listed.data) {
      const payment = asRecord(item.payment) ?? {};
      const intent = await hydratePaymentIntent(payment.payment_intent);
      const charge = await hydrateCharge(payment.charge);
      data.push({ ...item, payment: { ...payment, payment_intent: intent, charge } });
    }
    payments = { ...listed, data };
    if (invoice.status === "paid" && data.length === 0) {
      console.error("[finance-team] paid invoice has no payments", referenceTail(invoiceId));
    }
  } catch (error) {
    console.error("[finance-team] invoice payments unavailable", referenceTail(invoiceId), stripeErrorCode(error));
  }
  const legacy = invoice as typeof invoice & { payment_intent?: unknown; charge?: unknown };
  const paymentIntent = await hydratePaymentIntent(legacy.payment_intent);
  const charge = await hydrateCharge(legacy.charge);
  return { ...invoice, payments, payment_intent: paymentIntent, charge };
}

type LoadedStripe = {
  lookup: "ok" | "not_found" | "unavailable";
  testReference: boolean;
  metadataFeeCents: number | null;
  session: {
    mode?: string | null;
    payment_status?: string | null;
    status?: string | null;
    currency?: string | null;
    created?: number | null;
    invoiceId?: string | null;
    payment_intent?: { id?: string | null; created?: number | null; latest_charge?: StripeChargeNode | string | null } | string | null;
  } | null;
  invoice: {
    id?: string;
    status?: string | null;
    currency?: string | null;
    amount_paid?: number | null;
    paidAt?: number | null;
    charge?: StripeChargeNode | string | null;
    payment_intent?: { latest_charge?: StripeChargeNode | string | null } | string | null;
    payments?: StripeInvoicePaymentNode[];
  } | null;
  payoutId: string | null;
};

async function loadStripe(record: { stripeSessionId: string | null; stripeInvoiceId: string | null }): Promise<LoadedStripe> {
  const blank = (lookup: LoadedStripe["lookup"], testReference = false): LoadedStripe => ({
    lookup,
    testReference,
    metadataFeeCents: null,
    session: null,
    invoice: null,
    payoutId: null,
  });
  const reference = record.stripeSessionId || record.stripeInvoiceId;
  if (!reference) return blank("ok");
  if (reference.startsWith("cs_test_") || reference.startsWith("in_test_") || reference.startsWith("pi_test_")) return blank("not_found", true);
  try {
    const stripe = getStripe();
    if (record.stripeSessionId) {
      const session = await stripe.checkout.sessions.retrieve(record.stripeSessionId, {
        expand: ["payment_intent.latest_charge.balance_transaction"],
      });
      const invoiceRef = session.invoice;
      const invoiceId = typeof invoiceRef === "string" ? invoiceRef : invoiceRef && typeof invoiceRef === "object" && "id" in invoiceRef ? String(invoiceRef.id) : null;
      const invoice = invoiceId ? await retrieveInvoice(invoiceId) : null;
      const intent = asRecord(session.payment_intent);
      return {
        lookup: "ok",
        testReference: false,
        metadataFeeCents: metadataFeeCents(session.metadata),
        session: {
          mode: session.mode,
          payment_status: session.payment_status,
          status: session.status,
          currency: session.currency,
          created: session.created,
          invoiceId,
          payment_intent: intent ? { id: typeof intent.id === "string" ? intent.id : null, created: typeof intent.created === "number" ? intent.created : null, latest_charge: asCharge(intent.latest_charge) } : typeof session.payment_intent === "string" ? session.payment_intent : null,
        },
        invoice: invoice ? plainInvoice(invoice) : null,
        payoutId: null,
      };
    }
    const invoice = await retrieveInvoice(record.stripeInvoiceId!);
    return {
      lookup: "ok",
      testReference: false,
      metadataFeeCents: metadataFeeCents(invoice.metadata),
      session: null,
      invoice: plainInvoice(invoice),
      payoutId: null,
    };
  } catch (error) {
    if (!stripeMiss(error)) console.error("[finance-team] stripe gift unavailable", referenceTail(reference), stripeErrorCode(error));
    return blank(stripeMiss(error) ? "not_found" : "unavailable");
  }
}

function plainInvoice(invoice: { id?: string; status?: string | null; currency?: string | null; amount_paid?: number | null; status_transitions?: { paid_at?: number | null }; charge?: unknown; payment_intent?: unknown; payments?: unknown }) {
  const intent = asRecord(invoice.payment_intent);
  const transitions = invoice.status_transitions;
  return {
    id: invoice.id,
    status: invoice.status,
    currency: invoice.currency,
    amount_paid: invoice.amount_paid,
    paidAt: typeof transitions?.paid_at === "number" ? transitions.paid_at : null,
    charge: asCharge(invoice.charge),
    payment_intent: intent ? { latest_charge: asCharge(intent.latest_charge) } : typeof invoice.payment_intent === "string" ? invoice.payment_intent : null,
    payments: asPayments(invoice.payments),
  };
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

async function listGifts(ids?: string[]) {
  return prisma.givingRecord.findMany({
    where: { source: { in: ["stripe", "anedot"] }, ...(ids ? { id: { in: ids } } : {}) },
    select: {
      id: true,
      source: true,
      donorName: true,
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
    orderBy: [{ givenOn: "desc" }, { id: "asc" }],
  });
}

function chargePayoutId(charge: StripeChargeNode | string | null | undefined) {
  if (!charge || typeof charge !== "object") return null;
  const txn = charge.balance_transaction && typeof charge.balance_transaction === "object" ? charge.balance_transaction : null;
  return typeof txn?.payout === "string" ? txn.payout : null;
}

function payoutIdOnRead(read: LoadedStripe) {
  if (read.session?.mode !== "subscription") {
    const sessionIntent = read.session?.payment_intent;
    const sessionCharge = sessionIntent && typeof sessionIntent === "object" ? sessionIntent.latest_charge : null;
    const fromSession = chargePayoutId(sessionCharge);
    if (fromSession) return fromSession;
  }
  for (const payment of read.invoice?.payments ?? []) {
    const intent = payment.payment?.payment_intent;
    const fromIntent = intent && typeof intent === "object" ? chargePayoutId(intent.latest_charge) : null;
    if (fromIntent) return fromIntent;
    const fromCharge = chargePayoutId(payment.payment?.charge);
    if (fromCharge) return fromCharge;
  }
  return chargePayoutId(read.invoice?.charge) ?? null;
}

async function payoutFor(payoutId: string | null) {
  if (!payoutId) return null;
  try {
    const payout = await getStripe().payouts.retrieve(payoutId);
    const arrival = payout.arrival_date ? new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", year: "numeric" }).format(new Date(payout.arrival_date * 1000)) : null;
    return { id: payout.id, status: payout.status, arrivalDate: arrival };
  } catch {
    return null;
  }
}

async function collectDrafts(offset = 0, limit = Number.MAX_SAFE_INTEGER, ids?: string[]): Promise<{ drafts: SettlementDraft[]; total: number }> {
  const records = await listGifts(ids);
  const slice = ids ? records : records.slice(offset, offset + limit);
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
      intentId: true,
    },
  });
  const intentIds = ledgers.map((row) => row.intentId).filter((value): value is string => Boolean(value));
  const intents = intentIds.length
    ? await prisma.givingAnedotIntent.findMany({ where: { id: { in: intentIds } }, select: { id: true, amount: true } })
    : [];
  const intentAmountById = new Map(intents.map((row) => [row.id, row.amount]));
  const ledgerByGift = new Map(ledgers.map((row) => [row.givingRecordId, row]));
  const stripeRecords = slice.filter((row) => row.source === "stripe");
  const stripeReads = await mapPool(stripeRecords, 3, (row) => loadStripe(row));
  const stripeById = new Map(stripeRecords.map((row, index) => [row.id, stripeReads[index]]));
  const payoutIds = new Set<string>();
  for (const read of stripeReads) {
    const payoutId = payoutIdOnRead(read);
    if (payoutId) payoutIds.add(payoutId);
  }
  const payouts = new Map<string, Awaited<ReturnType<typeof payoutFor>>>();
  for (const payoutId of payoutIds) payouts.set(payoutId, await payoutFor(payoutId));
  const dateExceptions = new Set((await prisma.financeAuditEvent.findMany({
    where: { action: "processor_payment_date_exception" },
    select: { entityId: true },
  })).map((row) => row.entityId));
  const testExclusions = await excludedTestGiftIds();
  const drafts = await Promise.all(slice.map(async (record) => {
    if (record.source === "anedot") {
      const ledger = ledgerByGift.get(record.id);
      const split = splitProcessorGift({
        amount: record.amount,
        effectiveAmount: null,
        grossAmount: ledger?.grossAmount,
        netAmount: ledger?.netAmount,
        feeAmount: ledger?.feeAmount,
        reversalStatus: record.anedotReversalStatus,
        intentAmount: ledger?.intentId ? intentAmountById.get(ledger.intentId) : null,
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
      const gross = centsFromAmount(ledger?.grossAmount);
      const net = centsFromAmount(ledger?.netAmount);
      const fee = centsFromAmount(ledger?.feeAmount);
      const ledgerNetCents = facts.payoutStatus === "voided"
        ? 0
        : gross != null && net != null && fee != null && fee >= 0 && net + fee === gross && (net === original || gross === original)
          ? net
          : null;
      return anedotSettlementDraft({
        givingRecordId: record.id,
        givenOn: record.givenOn,
        fund: record.fund,
        reference: record.anedotDonationId,
        originalContributionCents: original,
        ledgerFound: Boolean(ledger),
        settlementDate: ledger?.settlementAt ? ledger.settlementAt.toISOString() : null,
        ledgerNetCents,
        donorName: record.donorName,
        facts,
      });
    }
    const read = stripeById.get(record.id) ?? { lookup: "unavailable" as const, testReference: false, metadataFeeCents: null, session: null, invoice: null, payoutId: null };
    const contributionCents = record.amountCents ?? Math.round(record.amount * 100);
    const recorded = read.metadataFeeCents != null ? read.metadataFeeCents : donorCoveredFeeCentsFromNotes(record.notes);
    const payoutId = payoutIdOnRead(read);
    const resolved = resolveStripeGift({
      contributionCents,
      givenOn: record.givenOn,
      reference: record.stripeSessionId || record.stripeInvoiceId,
      lookup: read.lookup,
      testReference: read.testReference,
      session: read.session,
      invoice: read.invoice,
      payout: payoutId ? payouts.get(payoutId) ?? null : null,
    });
    const facts = interpretStripeSettlement({
      contributionCents,
      chargeAmountCents: resolved.chargeAmountCents,
      amountRefundedCents: resolved.amountRefundedCents,
      balanceAmountCents: null,
      balanceFeeCents: resolved.balanceFeeCents,
      balanceNetCents: resolved.balanceNetCents,
      balanceStatus: resolved.balanceStatus,
      recordedCoveredFeeCents: recorded,
    });
    let dateConflict = resolved.dateConflict;
    let dateRule = resolved.dateRule;
    let paymentDate = resolved.paymentDate;
    let checkoutDate = resolved.checkoutDate;
    let reasonOverride = resolved.reasonOverride;
    if (dateConflict && resolved.chargeId && !dateExceptions.has(record.id)) {
      try {
        const intent = read.session?.payment_intent;
        const intentId = intent && typeof intent === "object" ? intent.id ?? null : typeof intent === "string" ? intent : null;
        const confirmation = await lookupStripeSuccessEventCreated(getStripe(), {
          chargeId: resolved.chargeId,
          paymentIntentId: intentId ?? undefined,
          sessionId: record.stripeSessionId ?? undefined,
          chargeCreatedAtUnix: resolved.chargeCreatedUnix,
        }, createMemberReconcileEventScope());
        if (confirmation.outcome === "found") {
          const again = assessPaymentDate(record.givenOn, {
            sessionCreated: read.session?.created ?? null,
            intentCreated: intent && typeof intent === "object" ? intent.created ?? null : null,
            chargeCreated: resolved.chargeCreatedUnix,
            confirmationCreated: confirmation.match.paidAtUnix,
          });
          if (!again.conflict) {
            dateConflict = false;
            dateRule = again.rule;
            paymentDate = again.paymentDate;
            checkoutDate = again.checkoutDate;
            if (reasonOverride === "payment_date_differs") reasonOverride = null;
          }
        }
      } catch (error) {
        console.error("[finance-team] payment confirmation date unavailable", referenceTail(record.stripeSessionId || record.stripeInvoiceId || ""), stripeErrorCode(error));
      }
    }
    return stripeSettlementDraft({
      givingRecordId: record.id,
      givenOn: record.givenOn,
      fund: record.fund,
      reference: record.stripeSessionId || record.stripeInvoiceId,
      hasReference: Boolean(record.stripeSessionId || record.stripeInvoiceId),
      lookup: resolved.lookup,
      chargeObserved: resolved.chargeObserved,
      balanceTransactionId: resolved.balanceTransactionId,
      donorName: record.donorName,
      objectKind: resolved.objectKind,
      paymentStatus: resolved.paymentStatus,
      reasonOverride,
      testReference: resolved.testReference,
      dateConflict,
      dateException: dateExceptions.has(record.id),
      excludedFromReports: testExclusions.has(record.id),
      paymentDate,
      checkoutDate,
      balanceDate: resolved.balanceDate,
      dateRule,
      disputeOpen: resolved.disputeOpen,
      payoutDetail: resolved.payoutDetail,
      payoutId: resolved.payoutId,
      facts,
    });
  }));
  return { drafts, total: records.length };
}

function draftFingerprint(drafts: SettlementDraft[]) {
  return createHash("sha256").update(drafts.map(canonicalSettlement).sort().join("\n")).digest("hex");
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

function testProcessorReference(reference: string | null) {
  return Boolean(reference && (reference.startsWith("cs_test_") || reference.startsWith("in_test_") || reference.startsWith("pi_test_")));
}

async function currentStatus() {
  const [gifts, settlements, tests] = await Promise.all([
    prisma.givingRecord.findMany({
      where: { source: { in: ["stripe", "anedot"] } },
      select: { id: true, source: true, stripeSessionId: true, stripeInvoiceId: true },
    }),
    prisma.givingProcessorSettlement.findMany({
      select: { givingRecordId: true, processorFeeCents: true, payoutStatus: true },
    }),
    prisma.processorReconciliationJob.findMany({
      where: { status: "test_transaction" },
      select: { givingRecordId: true },
    }),
  ]);
  const testIds = new Set(tests.map((row) => row.givingRecordId));
  const classified = gifts.map((gift) => ({
    id: gift.id,
    source: gift.source,
    test: testIds.has(gift.id) || testProcessorReference(gift.stripeSessionId) || testProcessorReference(gift.stripeInvoiceId),
  }));
  return { gifts: classified, settlements, status: reconciliationStatus(classified, settlements) };
}

export async function processorReconciliationStatus(actor: FinanceActor) {
  assertReconcile(actor, "reconcile_view");
  const current = await currentStatus();
  return current.status;
}

export async function previewProcessorSettlement(actor: FinanceActor, offset = 0, limit = RECONCILIATION_BATCH) {
  assertReconcile(actor, "reconcile_preview");
  const safeOffset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
  const safeLimit = Number.isInteger(limit) && limit >= 1 && limit <= 8 ? limit : RECONCILIATION_BATCH;
  try {
    if (!process.env.STRIPE_SECRET_KEY?.trim()) {
      throw new ProcessorSettlementError("Stripe is not configured for this deployment.");
    }
    const [{ drafts, total }, current] = await Promise.all([collectDrafts(safeOffset, safeLimit), currentStatus()]);
    let stripeBalance: { availableCents: number; pendingCents: number } | null = null;
    if (safeOffset === 0) {
      try {
        const balance = await getStripe().balance.retrieve();
        const usd = (rows: { amount: number; currency: string }[]) => rows.filter((row) => row.currency === "usd").reduce((sum, row) => sum + row.amount, 0);
        stripeBalance = { availableCents: usd(balance.available), pendingCents: usd(balance.pending) };
      } catch {
        stripeBalance = null;
      }
    }
    return {
      ...publicPreview(drafts, current.gifts, current.settlements),
      offset: safeOffset,
      limit: safeLimit,
      total,
      done: safeOffset + drafts.length >= total,
      fingerprint: draftFingerprint(drafts),
      stripeBalance,
      generatedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof ProcessorSettlementError || error instanceof FinanceAuthError) throw error;
    console.error("[finance-team] processor preview failed");
    throw new ProcessorSettlementError(publicSettlementError(error));
  }
}

export async function applyProcessorSettlement(actor: FinanceActor, phrase: string, parts: { offset?: number; limit?: number; fingerprint?: string }[]) {
  assertReconcile(actor, "reconcile_approve");
  const approval = settlementApprovalError(actorAllows(actor, "reconcile_approve"), phrase);
  if (approval) throw new ProcessorSettlementError(approval);
  if (financePreviewWritesBlocked()) {
    throw new ProcessorSettlementError("Preview deployments cannot change finance records or contact donors.");
  }
  try {
    if (!process.env.STRIPE_SECRET_KEY?.trim()) {
      throw new ProcessorSettlementError("Stripe is not configured for this deployment.");
    }
    const listed = await listGifts();
    const ordered = parts
      .map((part) => ({ offset: Number(part.offset), limit: Number(part.limit), fingerprint: String(part.fingerprint ?? "") }))
      .sort((left, right) => left.offset - right.offset);
    let cursor = 0;
    const drafts: SettlementDraft[] = [];
    for (const part of ordered) {
      if (part.offset !== cursor || !Number.isInteger(part.limit) || part.limit < 1) {
        throw new ProcessorSettlementError("Review the whole preview before storing.");
      }
      const slice = await collectDrafts(part.offset, part.limit);
      if (draftFingerprint(slice.drafts) !== part.fingerprint) {
        throw new ProcessorSettlementError("Processor figures changed. Review the preview again.");
      }
      drafts.push(...slice.drafts);
      cursor += slice.drafts.length;
    }
    if (cursor !== listed.length) throw new ProcessorSettlementError("Review the whole preview before storing.");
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
        payoutId: true,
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
    const preview = summarizePreview(drafts.map((draft) => draft.line));
    const approvalId = recordId("faudit");
    const role = actor.isSeniorPastor ? "Senior Pastor" : financeAccessPresentation(actor.roles).label;
    const outstanding = drafts
      .filter((draft) => draft.line.verification !== "full" && draft.line.classification !== "test")
      .map((draft) => ({
        referenceTail: draft.line.referenceTail,
        reason: draft.line.reason,
        contributionCents: draft.line.contributionCents,
        verification: draft.line.verification,
      }));
    await prisma.financeAuditEvent.create({
      data: {
        id: approvalId,
        actorId: actor.user.id,
        actorName: actor.user.name,
        action: "processor_reconciliation_approved",
        entityType: "processor_reconciliation",
        entityId: approvalId,
        summary: `Processor reconciliation approved by ${actor.user.name}. ${plan.writes.length} settlement records updated.`,
        after: {
          approverName: actor.user.name,
          userId: actor.user.id,
          role,
          approvedAt: new Date().toISOString(),
          fullyVerified: preview.fullyVerified,
          partiallyVerified: preview.partiallyVerified,
          processorFeesCents: preview.processorFees.cents,
          processorFeesRecorded: preview.processorFees.recorded,
          netProceedsCents: preview.netProceeds.cents,
          netProceedsRecorded: preview.netProceeds.recorded,
          stored: plan.writes.length,
          unchanged: plan.unchanged,
          fingerprint: createHash("sha256").update(ordered.map((part) => part.fingerprint).join("|")).digest("hex"),
          outstanding,
        },
      },
    });
    if (!actor.isSeniorPastor) {
      const pastor = await prisma.pastoralRoleSlot.findUnique({ where: { role: "senior_pastor" }, select: { userId: true } });
      if (pastor?.userId) {
        await recordPushInboxItem(pastor.userId, {
          title: "Processor reconciliation approved",
          body: `Processor reconciliation approved by ${actor.user.name}. ${plan.writes.length} settlement records updated. Tap to review.`,
          url: `/finance/reconciliation#approval-${approvalId}`,
        }, `finance-reconcile-approval:${approvalId}`);
      }
    }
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
    payoutId: write.payoutId,
    retrievedAt: new Date(),
    details: { bankDeposit: "not_recorded", payout: write.payoutId ? "processor_payout" : "not_recorded", mode: "manual" } satisfies Prisma.InputJsonValue,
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

export async function draftForGivingRecord(givingRecordId: string) {
  const result = await collectDrafts(0, 1, [givingRecordId]);
  return result.drafts.find((draft) => draft.givingRecordId === givingRecordId) ?? null;
}

export async function storeAutomaticSettlement(write: StoredSettlement & { action: "create" | "update" }) {
  const prior = await prisma.givingProcessorSettlement.findUnique({
    where: { givingRecordId: write.givingRecordId },
    select: { details: true },
  });
  const priorDetails = prior?.details;
  const correction = priorDetails && typeof priorDetails === "object" && !Array.isArray(priorDetails)
    ? (priorDetails as { givingCreditCorrection?: string }).givingCreditCorrection
    : undefined;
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
    payoutId: write.payoutId,
    retrievedAt: new Date(),
    details: {
      bankDeposit: "not_recorded",
      payout: write.payoutId ? "processor_payout" : "not_recorded",
      mode: "automatic",
      ...(correction ? { givingCreditCorrection: correction } : {}),
    } satisfies Prisma.InputJsonValue,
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
      actorId: "system:processor-reconciliation",
      actorName: "Processor reconciliation",
      action: "processor_settlement_auto",
      entityType: "giving_processor_settlement",
      entityId: saved.id,
      summary: "Stored a verified processor settlement automatically. The contribution and giving credit were not changed.",
      after: {
        processorFeeCents: saved.processorFeeCents,
        donorCoveredFeeCents: saved.donorCoveredFeeCents,
        churchAbsorbedFeeCents: saved.churchAbsorbedFeeCents,
        netProceedsCents: saved.netProceedsCents,
        refundCents: saved.refundCents,
        payoutStatus: saved.payoutStatus,
        mode: "automatic",
      },
    },
  });
  return saved;
}

async function notifyPastor(actor: FinanceActor, title: string, body: string, url: string, key: string) {
  if (actor.isSeniorPastor) return;
  const pastor = await prisma.pastoralRoleSlot.findUnique({ where: { role: "senior_pastor" }, select: { userId: true } });
  if (pastor?.userId) await recordPushInboxItem(pastor.userId, { title, body, url }, key);
}

export async function acceptPaymentDateException(actor: FinanceActor, givingRecordId: string, reason: string) {
  assertReconcile(actor, "reconcile_approve");
  const text = reason.trim();
  if (text.length < 12) throw new ProcessorSettlementError("A reason is required before this date difference can be accepted.");
  const gift = await prisma.givingRecord.findUnique({ where: { id: givingRecordId }, select: { id: true, givenOn: true, source: true } });
  if (!gift || gift.source !== "stripe") throw new ProcessorSettlementError("That gift is not a Stripe contribution.");
  const id = recordId("faudit");
  await prisma.financeAuditEvent.create({
    data: {
      id,
      actorId: actor.user.id,
      actorName: actor.user.name,
      action: "processor_payment_date_exception",
      entityType: "giving_record",
      entityId: gift.id,
      summary: text,
      after: { givenOn: gift.givenOn, reason: text, approverName: actor.user.name, userId: actor.user.id, contributionDateUnchanged: true },
    },
  });
  await notifyPastor(actor, "Payment date exception recorded", `${actor.user.name} accepted a processor date difference. The contribution date was not changed.`, `/finance/reconciliation`, `finance-date-exception:${id}`);
  return { ok: true as const };
}

export async function excludeTestProcessorGift(actor: FinanceActor, givingRecordId: string, approval: string) {
  assertReconcile(actor, "reconcile_approve");
  if (approval.trim() !== TEST_EXCLUSION_PHRASE) throw new ProcessorSettlementError("Review the impact, then type the exclusion phrase.");
  const gift = await prisma.givingRecord.findUnique({
    where: { id: givingRecordId },
    select: { id: true, stripeSessionId: true, stripeInvoiceId: true, amountCents: true, amount: true, givenOn: true, fund: true },
  });
  const reference = gift?.stripeSessionId || gift?.stripeInvoiceId || "";
  const test = reference.startsWith("cs_test_") || reference.startsWith("in_test_") || reference.startsWith("pi_test_");
  if (!gift || !test) throw new ProcessorSettlementError("Only a confirmed Stripe test payment can be excluded from live reports.");
  const amountCents = gift.amountCents ?? Math.round(gift.amount * 100);
  const id = recordId("faudit");
  await prisma.financeAuditEvent.create({
    data: {
      id,
      actorId: actor.user.id,
      actorName: actor.user.name,
      action: "exclude_test_processor_gift",
      entityType: "giving_record",
      entityId: gift.id,
      summary: "Excluded a confirmed Stripe test payment from live income, reports, statements, and covenant totals. The original record remains.",
      after: { givenOn: gift.givenOn, fund: gift.fund, amountCents, approverName: actor.user.name, userId: actor.user.id, recordDeleted: false },
    },
  });
  const approvedAt = new Date().toISOString();
  await notifyPastor(actor, "Test transaction excluded from reports", `${actor.user.name} excluded a confirmed Stripe test payment from live reports. The original record remains.`, `/finance/reconciliation#test-transactions`, `finance-test-exclusion:${id}`);
  return { ok: true as const, excludedContributionCents: amountCents, approverName: actor.user.name, approvedAt, recordPreserved: true as const };
}

export async function classifiedTestGifts() {
  const [prefixed, jobs] = await Promise.all([
    prisma.givingRecord.findMany({
      where: {
        OR: [
          { stripeSessionId: { startsWith: "cs_test_" } },
          { stripeInvoiceId: { startsWith: "in_test_" } },
        ],
      },
      select: { id: true, donorName: true, givenOn: true, amount: true, amountCents: true, fund: true },
    }),
    prisma.processorReconciliationJob.findMany({
      where: { status: "test_transaction" },
      select: { givingRecordId: true, lastReason: true },
    }),
  ]);
  const reasonById = new Map(jobs.map((job) => [job.givingRecordId, job.lastReason]));
  const ids = [...new Set([...prefixed.map((row) => row.id), ...jobs.map((job) => job.givingRecordId)])];
  const missing = ids.filter((id) => !prefixed.some((row) => row.id === id));
  const extra = missing.length
    ? await prisma.givingRecord.findMany({
      where: { id: { in: missing } },
      select: { id: true, donorName: true, givenOn: true, amount: true, amountCents: true, fund: true },
    })
    : [];
  const records = [...prefixed, ...extra];
  const audits = ids.length
    ? await prisma.financeAuditEvent.findMany({
      where: { action: "exclude_test_processor_gift", entityId: { in: ids } },
      orderBy: { createdAt: "desc" },
      select: { entityId: true, actorName: true, createdAt: true },
    })
    : [];
  return records.map((record) => {
    const audit = audits.find((row) => row.entityId === record.id);
    const amountCents = record.amountCents ?? Math.round(record.amount * 100);
    return {
      givingRecordId: record.id,
      donorName: record.donorName || "Donor",
      givenOn: record.givenOn,
      amountCents,
      fund: record.fund,
      reason: reasonById.get(record.id) || "stripe_test_reference",
      status: audit ? "excluded" as const : "identified" as const,
      approverName: audit?.actorName ?? null,
      approvedAt: audit?.createdAt.toISOString() ?? null,
    };
  });
}

import { interpretAnedotSettlement, interpretStripeSettlement, type ProcessorSettlementFacts } from "@/lib/finance-team/processor-settlement";

/** Typed by the Senior Pastor after reviewing a preview. Not a secret. */
export const SETTLEMENT_APPROVAL_PHRASE = "I approve storing these verified processor settlements.";

export const TEST_EXCLUSION_PHRASE = "I approve excluding this confirmed test transaction from live reports.";

export const ANEDOT_SETTLEMENT_NOTE = "Anedot ledger amounts are transaction-level. A missing payout date does not hide a known net. No payout date is treated as a bank deposit.";

export type SettlementBucket = "matched" | "unmatched" | "incomplete" | "test";

export type ProcessorPreviewLine = {
  idTail: string | null;
  givingRecordId: string;
  source: "stripe" | "anedot";
  givenOn: string;
  fund: string;
  referenceTail: string | null;
  balanceTail: string | null;
  bucket: SettlementBucket;
  reason: string | null;
  willStore: boolean;
  contributionCents: number;
  chargedCents: number | null;
  donorCoveredFeeCents: number | null;
  processorFeeCents: number | null;
  churchAbsorbedFeeCents: number | null;
  refundCents: number | null;
  adjustmentCents: null;
  netProceedsCents: number | null;
  payoutStatus: ProcessorSettlementFacts["payoutStatus"];
  processorBalance: string;
  payout: string;
  bankDeposit: "Not recorded";
  settlementDate: string | null;
  donorName: string;
  verification: "full" | "partial" | "unresolved";
  objectKind: string;
  paymentStatus: string;
  classification: "live" | "test";
  excludedFromReports: boolean;
  paymentDate: string | null;
  checkoutDate: string | null;
  balanceDate: string | null;
  dateRule: "same_day" | "timezone" | "confirmation_delay" | "material" | "exception" | null;
};

export type SettlementDraft = {
  givingRecordId: string;
  balanceTransactionId: string | null;
  payoutId: string | null;
  facts: ProcessorSettlementFacts;
  line: ProcessorPreviewLine;
};

export type KnownCents = { cents: number; recorded: number; missing: number };

export type ProcessorReconciliationStatus = {
  onlineGifts: number;
  stripeGifts: number;
  anedotGifts: number;
  verifiedSettlements: number;
  outstanding: number;
};

export type ProcessorPreviewSummary = {
  gifts: number;
  stripeGifts: number;
  anedotGifts: number;
  matched: number;
  unmatched: number;
  incomplete: number;
  readyToStore: number;
  processorFees: KnownCents;
  donorCoveredFees: KnownCents;
  churchAbsorbedFees: KnownCents;
  refunds: KnownCents;
  netProceeds: KnownCents;
  availableInStripe: number;
  pendingInStripe: number;
  payoutsMatched: number;
  bankDepositsConfirmed: null;
  fullyVerified: number;
  partiallyVerified: number;
  unresolved: number;
  partialReady: number;
  outstandingContributionCents: number;
  partialProcessorFees: KnownCents;
  partialDonorCoveredFees: KnownCents;
  partialChurchAbsorbedFees: KnownCents;
  partialNetProceeds: KnownCents;
  testGifts: number;
  testContributionCents: number;
  additionalDonorPaid: KnownCents;
  donorFeeApplied: KnownCents;
  excessDonorFeeCoverage: KnownCents;
  bridge: {
    contributionCents: number;
    additionalDonorPaidCents: number;
    processorFeeCents: number;
    refundCents: number;
    adjustmentCents: number;
    expectedNetCents: number;
    recordedNetCents: number;
    differenceCents: number;
  };
};

export type StoredSettlement = {
  givingRecordId: string;
  source: "stripe" | "anedot";
  contributionCents: number;
  chargedCents: number | null;
  donorCoveredFeeCents: number | null;
  processorFeeCents: number | null;
  churchAbsorbedFeeCents: number | null;
  refundCents: number;
  adjustmentCents: number | null;
  netProceedsCents: number | null;
  balanceStatus: string | null;
  payoutStatus: string;
  balanceTransactionId: string | null;
  payoutId: string | null;
};

export function settlementApprovalError(canApprove: boolean, phrase: string) {
  if (!canApprove) return "Reconciliation approval permission is required.";
  if (phrase !== SETTLEMENT_APPROVAL_PHRASE) return "Review the preview, then type the approval phrase.";
  return null;
}

export function publicSettlementError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "Stripe is not configured.") return "Stripe is not configured for this deployment.";
  if (/sk_|rk_live|rk_test|whsec_/.test(message)) return "Stripe reconciliation preview failed.";
  return "Stripe reconciliation preview failed.";
}

export function referenceTail(value: string | null | undefined) {
  if (!value) return null;
  return value.slice(-4);
}

export function knownSum(values: Array<number | null>): KnownCents {
  const known = values.filter((value): value is number => value != null);
  return {
    cents: known.reduce((total, value) => total + value, 0),
    recorded: known.length,
    missing: values.length - known.length,
  };
}

export function reconciliationStatus(
  gifts: { id: string; source: string; test?: boolean }[],
  settlements: { givingRecordId: string; processorFeeCents: number | null; payoutStatus: string }[],
): ProcessorReconciliationStatus {
  const byGift = new Map(settlements.map((row) => [row.givingRecordId, row]));
  let verifiedSettlements = 0;
  for (const gift of gifts) {
    const row = byGift.get(gift.id);
    if (row && (row.processorFeeCents != null || row.payoutStatus === "voided")) verifiedSettlements += 1;
  }
  const live = gifts.filter((gift) => !gift.test);
  const liveVerified = live.filter((gift) => {
    const row = byGift.get(gift.id);
    return Boolean(row && (row.processorFeeCents != null || row.payoutStatus === "voided"));
  }).length;
  return {
    onlineGifts: gifts.length,
    stripeGifts: gifts.filter((gift) => gift.source === "stripe").length,
    anedotGifts: gifts.filter((gift) => gift.source === "anedot").length,
    verifiedSettlements,
    outstanding: live.length - liveVerified,
  };
}

export function settlementReasonLabel(reason: string | null) {
  switch (reason) {
    case "no_stripe_reference":
      return "No Stripe payment reference is stored.";
    case "stripe_reference_not_found":
      return "Stripe has no payment for this reference.";
    case "stripe_unavailable":
      return "Stripe could not be read for this gift.";
    case "charge_not_found":
      return "Stripe did not return a charge for this stored payment.";
    case "invoice_paid_without_charge":
      return "Stripe shows this invoice as paid, but it did not return the charge for this invoice.";
    case "invoice_payment_not_loaded":
      return "The invoice payment was found, but Stripe did not return its charge.";
    case "balance_transaction_missing":
      return "Stripe returned the charge, but not the balance transaction that shows the fee and net proceeds.";
    case "stripe_test_reference":
      return "This is a Stripe test payment. It is not in the live account.";
    case "payment_not_completed":
      return "This payment is not paid.";
    case "invoice_void":
      return "This invoice is void. The contribution was not changed.";
    case "payment_uncollectible":
      return "This invoice is uncollectible.";
    case "subscription_invoice_missing":
      return "This subscription checkout has no invoice on that session.";
    case "multiple_payments":
      return "This invoice has more than one paid charge, so none was chosen.";
    case "currency_mismatch":
      return "This payment is not in US dollars.";
    case "dispute_open":
      return "This charge has a dispute. Net proceeds are not final.";
    case "payment_date_differs":
      return "The processor payment date is not the recorded gift date, and the difference is not a one-day timezone boundary or a later confirmation of the same checkout.";
    case "amount_not_explained":
      return "The charge amount does not match the contribution.";
    case "anedot_transaction_net_not_recorded":
      return "Anedot did not confirm the transaction net.";
    case "donor_covered_fee_not_confirmed":
      return "The donor-covered fee is not confirmed.";
    case "net_proceeds_not_confirmed":
      return "Net processor proceeds are not confirmed.";
    case "anedot_ledger_missing":
      return "No Anedot ledger is stored for this gift.";
    case "anedot_fee_not_recorded":
      return "Anedot did not record a processor fee.";
    case "anedot_settlement_date_not_recorded":
      return "Anedot has no settlement date. The recorded fee stays on the ledger.";
    default:
      return null;
  }
}

function processorBalanceLabel(status: ProcessorSettlementFacts["payoutStatus"]) {
  if (status === "voided") return "Voided";
  if (status === "stripe_balance_pending") return "Pending in Stripe";
  if (status === "stripe_balance_available") return "Became available in Stripe";
  if (status === "provider_settled") return "Payout sent by the processor. Bank deposit is not confirmed.";
  return "Not recorded";
}

export function stripeSettlementDraft(input: {
  givingRecordId: string;
  givenOn: string;
  fund: string;
  reference: string | null;
  hasReference: boolean;
  lookup: "ok" | "not_found" | "unavailable";
  chargeObserved: boolean;
  balanceTransactionId: string | null;
  facts: ProcessorSettlementFacts;
  donorName?: string;
  objectKind?: string;
  paymentStatus?: string;
  reasonOverride?: string | null;
  testReference?: boolean;
  dateConflict?: boolean;
  dateException?: boolean;
  excludedFromReports?: boolean;
  paymentDate?: string | null;
  checkoutDate?: string | null;
  balanceDate?: string | null;
  dateRule?: "same_day" | "timezone" | "confirmation_delay" | "material" | null;
  disputeOpen?: boolean;
  payoutDetail?: string | null;
  payoutId?: string | null;
}): SettlementDraft {
  let reason: string | null = input.reasonOverride ?? null;
  if (input.dateException && reason === "payment_date_differs") reason = null;
  if (!reason && !input.hasReference) reason = "no_stripe_reference";
  else if (!reason && input.testReference) reason = "stripe_test_reference";
  else if (!reason && input.lookup === "not_found") reason = "stripe_reference_not_found";
  else if (!reason && input.lookup === "unavailable") reason = "stripe_unavailable";
  else if (!reason && input.disputeOpen) reason = "dispute_open";
  else if (!reason && input.dateConflict && !input.dateException) reason = "payment_date_differs";
  else if (!reason && !input.chargeObserved) reason = "charge_not_found";
  else if (!reason && input.facts.processorFeeCents == null) reason = "balance_transaction_missing";
  else if (!reason && input.facts.donorCoveredFeeCents == null) reason = "donor_covered_fee_not_confirmed";
  else if (!reason && (input.facts.netProceedsCents == null || input.disputeOpen)) reason = "net_proceeds_not_confirmed";

  const dateOpen = Boolean(input.dateConflict && !input.dateException);
  const test = input.testReference === true;
  const unmatched = !test && (!input.hasReference || input.lookup === "not_found");
  const refundCents = input.chargeObserved ? input.facts.refundCents : null;
  const netProceedsCents = input.disputeOpen ? null : input.facts.netProceedsCents;
  const numbersComplete = input.chargeObserved
    && input.facts.processorFeeCents != null
    && input.facts.donorCoveredFeeCents != null
    && input.facts.churchAbsorbedFeeCents != null
    && refundCents != null
    && netProceedsCents != null
    && !dateOpen
    && !input.disputeOpen;
  const verification: ProcessorPreviewLine["verification"] = test || unmatched
    ? "unresolved"
    : numbersComplete && !reason
      ? "full"
      : input.facts.processorFeeCents != null || input.chargeObserved
        ? "partial"
        : "unresolved";
  const bucket: SettlementBucket = test ? "test" : unmatched ? "unmatched" : verification === "full" ? "matched" : "incomplete";
  const line: ProcessorPreviewLine = {
    idTail: referenceTail(input.givingRecordId),
    givingRecordId: input.givingRecordId,
    source: "stripe",
    givenOn: input.givenOn,
    fund: input.fund,
    referenceTail: referenceTail(input.reference),
    balanceTail: referenceTail(input.balanceTransactionId),
    bucket,
    reason,
    willStore: false,
    contributionCents: input.facts.contributionCents,
    chargedCents: input.chargeObserved ? input.facts.chargedCents : null,
    donorCoveredFeeCents: input.facts.donorCoveredFeeCents,
    processorFeeCents: input.facts.processorFeeCents,
    churchAbsorbedFeeCents: input.facts.churchAbsorbedFeeCents,
    refundCents,
    adjustmentCents: null,
    netProceedsCents,
    payoutStatus: input.facts.payoutStatus,
    processorBalance: input.payoutDetail ? "Included in a processor payout" : processorBalanceLabel(input.facts.payoutStatus),
    payout: input.payoutDetail || "Not recorded",
    bankDeposit: "Not recorded",
    settlementDate: null,
    donorName: input.donorName ?? "",
    verification,
    objectKind: input.objectKind ?? "stripe",
    paymentStatus: input.paymentStatus ?? "",
    classification: input.testReference ? "test" : "live",
    excludedFromReports: Boolean(input.excludedFromReports),
    paymentDate: input.paymentDate ?? null,
    checkoutDate: input.checkoutDate ?? null,
    balanceDate: input.balanceDate ?? null,
    dateRule: input.dateException ? "exception" : input.dateRule ?? (dateOpen ? "material" : null),
  };
  line.willStore = !test && (verification === "full" || (verification === "partial" && input.facts.processorFeeCents != null && refundCents != null && !input.disputeOpen));
  return {
    givingRecordId: input.givingRecordId,
    balanceTransactionId: input.balanceTransactionId,
    payoutId: input.payoutId ?? null,
    facts: { ...input.facts, netProceedsCents },
    line,
  };
}

export function anedotSettlementDraft(input: {
  givingRecordId: string;
  givenOn: string;
  fund: string;
  reference: string | null;
  originalContributionCents: number;
  ledgerFound: boolean;
  settlementDate: string | null;
  ledgerNetCents?: number | null;
  donorName?: string;
  facts: ProcessorSettlementFacts;
}): SettlementDraft {
  const facts = { ...input.facts, contributionCents: input.originalContributionCents };
  const transactionNet = facts.payoutStatus === "voided"
    ? 0
    : facts.netProceedsCents != null
      ? facts.netProceedsCents
      : input.ledgerNetCents ?? null;
  facts.netProceedsCents = transactionNet;
  let reason: string | null = null;
  if (!input.ledgerFound) reason = "anedot_ledger_missing";
  else if (facts.payoutStatus !== "voided" && facts.processorFeeCents == null) reason = "anedot_fee_not_recorded";
  else if (facts.payoutStatus !== "voided" && transactionNet == null) reason = "anedot_transaction_net_not_recorded";
  const observed = input.ledgerFound;
  const complete = observed
    && (facts.payoutStatus === "voided" || (
      facts.processorFeeCents != null
      && facts.donorCoveredFeeCents != null
      && facts.churchAbsorbedFeeCents != null
      && transactionNet != null
    ));
  const verification: ProcessorPreviewLine["verification"] = !input.ledgerFound
    ? "unresolved"
    : complete
      ? "full"
      : facts.processorFeeCents != null || observed
        ? "partial"
        : "unresolved";
  const bucket: SettlementBucket = !input.ledgerFound ? "unmatched" : verification === "full" ? "matched" : "incomplete";
  const line: ProcessorPreviewLine = {
    idTail: referenceTail(input.givingRecordId),
    givingRecordId: input.givingRecordId,
    source: "anedot",
    givenOn: input.givenOn,
    fund: input.fund,
    referenceTail: referenceTail(input.reference),
    balanceTail: null,
    bucket,
    reason,
    willStore: false,
    contributionCents: facts.contributionCents,
    chargedCents: observed ? facts.chargedCents : null,
    donorCoveredFeeCents: observed ? facts.donorCoveredFeeCents : null,
    processorFeeCents: observed ? facts.processorFeeCents : null,
    churchAbsorbedFeeCents: observed ? facts.churchAbsorbedFeeCents : null,
    refundCents: observed ? facts.refundCents : null,
    adjustmentCents: null,
    netProceedsCents: transactionNet,
    payoutStatus: facts.payoutStatus,
    processorBalance: input.settlementDate ? "Payout sent by the processor. Bank deposit is not confirmed." : processorBalanceLabel(facts.payoutStatus),
    payout: "Not recorded",
    bankDeposit: "Not recorded",
    settlementDate: input.settlementDate,
    donorName: input.donorName ?? "",
    verification,
    objectKind: "anedot_ledger",
    paymentStatus: facts.payoutStatus === "voided" ? "voided" : "paid",
    classification: "live",
    excludedFromReports: false,
    paymentDate: null,
    checkoutDate: null,
    balanceDate: null,
    dateRule: null,
  };
  line.willStore = verification === "full" || (verification === "partial" && facts.processorFeeCents != null && line.refundCents != null);
  return { givingRecordId: input.givingRecordId, balanceTransactionId: null, payoutId: null, facts, line };
}

export function summarizePreview(lines: ProcessorPreviewLine[]): ProcessorPreviewSummary {
  const count = (bucket: SettlementBucket) => lines.filter((line) => line.bucket === bucket).length;
  const full = lines.filter((line) => line.verification === "full");
  const partial = lines.filter((line) => line.verification === "partial");
  const unresolvedLines = lines.filter((line) => line.verification === "unresolved");
  return {
    gifts: lines.length,
    stripeGifts: lines.filter((line) => line.source === "stripe").length,
    anedotGifts: lines.filter((line) => line.source === "anedot").length,
    matched: count("matched"),
    unmatched: count("unmatched"),
    incomplete: count("incomplete"),
    readyToStore: full.filter((line) => line.willStore).length,
    processorFees: knownSum(full.map((line) => line.processorFeeCents)),
    donorCoveredFees: knownSum(full.map((line) => line.donorCoveredFeeCents)),
    churchAbsorbedFees: knownSum(full.map((line) => line.churchAbsorbedFeeCents)),
    refunds: knownSum(full.map((line) => line.refundCents)),
    netProceeds: knownSum(full.map((line) => line.netProceedsCents)),
    availableInStripe: lines.filter((line) => line.payoutStatus === "stripe_balance_available" && line.payout === "Not recorded").length,
    pendingInStripe: lines.filter((line) => line.payoutStatus === "stripe_balance_pending").length,
    payoutsMatched: lines.filter((line) => line.payout !== "Not recorded").length,
    bankDepositsConfirmed: null,
    fullyVerified: full.length,
    partiallyVerified: partial.length,
    unresolved: unresolvedLines.length,
    partialReady: partial.filter((line) => line.willStore).length,
    outstandingContributionCents: unresolvedLines.concat(partial).filter((line) => line.classification !== "test").reduce((total, line) => total + line.contributionCents, 0),
    partialProcessorFees: knownSum(partial.map((line) => line.processorFeeCents)),
    partialDonorCoveredFees: knownSum(partial.map((line) => line.donorCoveredFeeCents)),
    partialChurchAbsorbedFees: knownSum(partial.map((line) => line.churchAbsorbedFeeCents)),
    partialNetProceeds: knownSum(partial.map((line) => line.netProceedsCents)),
    testGifts: lines.filter((line) => line.classification === "test").length,
    testContributionCents: lines.filter((line) => line.classification === "test").reduce((total, line) => total + line.contributionCents, 0),
    additionalDonorPaid: knownSum(full.map((line) => line.chargedCents == null ? null : Math.max(0, line.chargedCents - line.contributionCents))),
    donorFeeApplied: knownSum(full.map((line) => line.processorFeeCents == null || line.donorCoveredFeeCents == null ? null : Math.min(line.donorCoveredFeeCents, line.processorFeeCents))),
    excessDonorFeeCoverage: knownSum(full.map((line) => line.processorFeeCents == null || line.donorCoveredFeeCents == null ? null : Math.max(0, line.donorCoveredFeeCents - line.processorFeeCents))),
    bridge: verifiedBridge(full),
  };
}

function verifiedBridge(lines: ProcessorPreviewLine[]) {
  const contributionCents = lines.reduce((total, line) => total + line.contributionCents, 0);
  const additionalDonorPaidCents = lines.reduce((total, line) => total + (line.chargedCents == null ? 0 : Math.max(0, line.chargedCents - line.contributionCents)), 0);
  const processorFeeCents = lines.reduce((total, line) => total + (line.processorFeeCents ?? 0), 0);
  const refundCents = lines.reduce((total, line) => total + (line.refundCents ?? 0), 0);
  const adjustmentCents = lines.reduce((total, line) => total + (line.adjustmentCents ?? 0), 0);
  const recordedNetCents = lines.reduce((total, line) => total + (line.netProceedsCents ?? 0), 0);
  const expectedNetCents = contributionCents + additionalDonorPaidCents - processorFeeCents - refundCents + adjustmentCents;
  return {
    contributionCents,
    additionalDonorPaidCents,
    processorFeeCents,
    refundCents,
    adjustmentCents,
    expectedNetCents,
    recordedNetCents,
    differenceCents: recordedNetCents - expectedNetCents,
  };
}

export function canonicalSettlement(draft: SettlementDraft) {
  const line = draft.line;
  return [
    draft.givingRecordId,
    line.contributionCents,
    line.chargedCents ?? "",
    line.donorCoveredFeeCents ?? "",
    line.processorFeeCents ?? "",
    line.churchAbsorbedFeeCents ?? "",
    line.refundCents ?? "",
    line.adjustmentCents ?? "",
    line.netProceedsCents ?? "",
    line.payoutStatus,
    line.payout,
    draft.balanceTransactionId ?? "",
    draft.payoutId ?? "",
  ].join(":");
}

export function storedFromDraft(draft: SettlementDraft): StoredSettlement {
  return {
    givingRecordId: draft.givingRecordId,
    source: draft.line.source,
    contributionCents: draft.line.contributionCents,
    chargedCents: draft.line.chargedCents,
    donorCoveredFeeCents: draft.line.donorCoveredFeeCents,
    processorFeeCents: draft.line.processorFeeCents,
    churchAbsorbedFeeCents: draft.line.churchAbsorbedFeeCents,
    refundCents: draft.line.refundCents ?? 0,
    adjustmentCents: null,
    netProceedsCents: draft.line.netProceedsCents,
    balanceStatus: draft.facts.balanceStatus,
    payoutStatus: draft.line.payoutStatus,
    balanceTransactionId: draft.balanceTransactionId,
    payoutId: draft.payoutId,
  };
}

/** One authorized historical giving-credit correction. Other gifts are never included. */
export const ANEDOT_GIVING_CREDIT_CORRECTION = "anedot_giving_credit_correction";

/**
 * Keep an authorized giving-credit correction in place.
 * A later refund or full reversal still replaces the stored figures.
 */
export function preserveAuthorizedGivingCredit(stored: StoredSettlement, next: StoredSettlement): StoredSettlement {
  const reversed = next.refundCents > stored.refundCents || (next.contributionCents === 0 && stored.contributionCents > 0);
  if (reversed) return next;
  return {
    ...next,
    contributionCents: stored.contributionCents,
    chargedCents: stored.chargedCents,
    donorCoveredFeeCents: stored.donorCoveredFeeCents,
    processorFeeCents: stored.processorFeeCents,
    churchAbsorbedFeeCents: stored.churchAbsorbedFeeCents,
    netProceedsCents: stored.netProceedsCents,
  };
}

export function settlementSame(existing: StoredSettlement, next: StoredSettlement) {
  return existing.source === next.source
    && existing.contributionCents === next.contributionCents
    && existing.chargedCents === next.chargedCents
    && existing.donorCoveredFeeCents === next.donorCoveredFeeCents
    && existing.processorFeeCents === next.processorFeeCents
    && existing.churchAbsorbedFeeCents === next.churchAbsorbedFeeCents
    && existing.refundCents === next.refundCents
    && existing.adjustmentCents === next.adjustmentCents
    && existing.netProceedsCents === next.netProceedsCents
    && existing.balanceStatus === next.balanceStatus
    && existing.payoutStatus === next.payoutStatus
    && existing.balanceTransactionId === next.balanceTransactionId
    && existing.payoutId === next.payoutId;
}

export function settlementWritePlan(drafts: SettlementDraft[], existing: StoredSettlement[]) {
  const byGift = new Map(existing.map((row) => [row.givingRecordId, row]));
  const writes: Array<StoredSettlement & { action: "create" | "update" }> = [];
  let unchanged = 0;
  let skipped = 0;
  for (const draft of drafts) {
    if (!draft.line.willStore) {
      skipped += 1;
      continue;
    }
    const next = storedFromDraft(draft);
    const prior = byGift.get(draft.givingRecordId);
    if (prior && settlementSame(prior, next)) {
      unchanged += 1;
      continue;
    }
    writes.push({ ...next, action: prior ? "update" : "create" });
  }
  return { writes, unchanged, skipped };
}

/** Local sample only. These amounts are not production gifts. */
export function sampleProcessorPreview(): { lines: ProcessorPreviewLine[]; summary: ProcessorPreviewSummary } {
  const matched = stripeSettlementDraft({
    givingRecordId: "sample-matched-gift",
    givenOn: "2026-12-01",
    fund: "tithe",
    reference: "cs_test_samplematch",
    hasReference: true,
    lookup: "ok",
    chargeObserved: true,
    balanceTransactionId: "txn_samplematch",
    facts: interpretStripeSettlement({
      contributionCents: 1000,
      chargeAmountCents: 1000,
      amountRefundedCents: 0,
      balanceAmountCents: 1000,
      balanceFeeCents: 30,
      balanceNetCents: 970,
      balanceStatus: "available",
      recordedCoveredFeeCents: null,
    }),
  });
  const incomplete = stripeSettlementDraft({
    givingRecordId: "sample-incomplete-gift",
    givenOn: "2026-12-02",
    fund: "offering",
    reference: "cs_test_sampleopen",
    hasReference: true,
    lookup: "ok",
    chargeObserved: true,
    balanceTransactionId: null,
    facts: interpretStripeSettlement({
      contributionCents: 2000,
      chargeAmountCents: 2000,
      amountRefundedCents: 0,
      balanceAmountCents: null,
      balanceFeeCents: null,
      balanceNetCents: null,
      balanceStatus: null,
      recordedCoveredFeeCents: null,
    }),
  });
  const unmatched = stripeSettlementDraft({
    givingRecordId: "sample-unmatched-gift",
    givenOn: "2026-12-03",
    fund: "missions",
    reference: null,
    hasReference: false,
    lookup: "ok",
    chargeObserved: false,
    balanceTransactionId: null,
    facts: interpretStripeSettlement({
      contributionCents: 1500,
      chargeAmountCents: null,
      amountRefundedCents: null,
      balanceAmountCents: null,
      balanceFeeCents: null,
      balanceNetCents: null,
      balanceStatus: null,
      recordedCoveredFeeCents: null,
    }),
  });
  const anedot = anedotSettlementDraft({
    givingRecordId: "sample-anedot-gift",
    givenOn: "2026-12-04",
    fund: "tithe",
    reference: "adn_sample",
    originalContributionCents: 100,
    ledgerFound: true,
    settlementDate: null,
    ledgerNetCents: 100,
    facts: interpretAnedotSettlement({
      contributionCents: 100,
      grossCents: 134,
      netCents: 100,
      feeCents: 34,
      reversedCents: 0,
      lifecycle: "completed",
      settled: false,
    }),
  });
  const lines = [matched, incomplete, unmatched, anedot].map((draft) => draft.line);
  return { lines, summary: summarizePreview(lines) };
}

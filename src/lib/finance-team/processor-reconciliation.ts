import { interpretAnedotSettlement, interpretStripeSettlement, type ProcessorSettlementFacts } from "@/lib/finance-team/processor-settlement";

/** Typed by the Senior Pastor after reviewing a preview. Not a secret. */
export const SETTLEMENT_APPROVAL_PHRASE = "I approve storing these verified processor settlements.";

export const ANEDOT_SETTLEMENT_NOTE = "Anedot keeps a gross amount, a net amount, and a processor fee on the donation ledger. A settlement date appears only when that ledger has one. That date is a processor settlement date, not a confirmed bank deposit.";

export type SettlementBucket = "matched" | "unmatched" | "incomplete";

export type ProcessorPreviewLine = {
  idTail: string | null;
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
  payout: "Not recorded";
  bankDeposit: "Not recorded";
  settlementDate: string | null;
};

export type SettlementDraft = {
  givingRecordId: string;
  balanceTransactionId: string | null;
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
};

export function settlementApprovalError(isSeniorPastor: boolean, phrase: string) {
  if (!isSeniorPastor) return "Only the Senior Pastor can store processor settlements.";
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
  gifts: { id: string; source: string }[],
  settlements: { givingRecordId: string; processorFeeCents: number | null; payoutStatus: string }[],
): ProcessorReconciliationStatus {
  const byGift = new Map(settlements.map((row) => [row.givingRecordId, row]));
  let verifiedSettlements = 0;
  for (const gift of gifts) {
    const row = byGift.get(gift.id);
    if (row && (row.processorFeeCents != null || row.payoutStatus === "voided")) verifiedSettlements += 1;
  }
  return {
    onlineGifts: gifts.length,
    stripeGifts: gifts.filter((gift) => gift.source === "stripe").length,
    anedotGifts: gifts.filter((gift) => gift.source === "anedot").length,
    verifiedSettlements,
    outstanding: gifts.length - verifiedSettlements,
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
      return "The payment has no charge yet.";
    case "balance_transaction_missing":
      return "Stripe did not return a balance transaction fee.";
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
  if (status === "stripe_balance_available") return "Available in Stripe";
  if (status === "provider_settled") return "Processor settlement date recorded";
  return "Not recorded";
}

function canStore(line: Pick<ProcessorPreviewLine, "processorFeeCents" | "payoutStatus" | "refundCents">) {
  const feeKnown = line.processorFeeCents != null || line.payoutStatus === "voided";
  return feeKnown && line.refundCents != null;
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
}): SettlementDraft {
  let reason: string | null = null;
  if (!input.hasReference) reason = "no_stripe_reference";
  else if (input.lookup === "not_found") reason = "stripe_reference_not_found";
  else if (input.lookup === "unavailable") reason = "stripe_unavailable";
  else if (!input.chargeObserved) reason = "charge_not_found";
  else if (input.facts.processorFeeCents == null) reason = "balance_transaction_missing";
  else if (input.facts.donorCoveredFeeCents == null) reason = "donor_covered_fee_not_confirmed";
  else if (input.facts.netProceedsCents == null) reason = "net_proceeds_not_confirmed";

  const bucket: SettlementBucket = !input.hasReference || input.lookup === "not_found"
    ? "unmatched"
    : reason
      ? "incomplete"
      : "matched";
  const refundCents = input.chargeObserved ? input.facts.refundCents : null;
  const line: ProcessorPreviewLine = {
    idTail: referenceTail(input.givingRecordId),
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
    netProceedsCents: input.facts.netProceedsCents,
    payoutStatus: input.facts.payoutStatus,
    processorBalance: processorBalanceLabel(input.facts.payoutStatus),
    payout: "Not recorded",
    bankDeposit: "Not recorded",
    settlementDate: null,
  };
  line.willStore = canStore(line);
  return { givingRecordId: input.givingRecordId, balanceTransactionId: input.balanceTransactionId, facts: input.facts, line };
}

export function anedotSettlementDraft(input: {
  givingRecordId: string;
  givenOn: string;
  fund: string;
  reference: string | null;
  originalContributionCents: number;
  ledgerFound: boolean;
  settlementDate: string | null;
  facts: ProcessorSettlementFacts;
}): SettlementDraft {
  const facts = { ...input.facts, contributionCents: input.originalContributionCents };
  let reason: string | null = null;
  if (!input.ledgerFound) reason = "anedot_ledger_missing";
  else if (facts.payoutStatus !== "voided" && facts.processorFeeCents == null) reason = "anedot_fee_not_recorded";
  else if (facts.payoutStatus !== "voided" && facts.netProceedsCents == null) reason = "anedot_settlement_date_not_recorded";
  const bucket: SettlementBucket = !input.ledgerFound ? "unmatched" : reason ? "incomplete" : "matched";
  const observed = input.ledgerFound;
  const line: ProcessorPreviewLine = {
    idTail: referenceTail(input.givingRecordId),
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
    netProceedsCents: facts.netProceedsCents,
    payoutStatus: facts.payoutStatus,
    processorBalance: processorBalanceLabel(facts.payoutStatus),
    payout: "Not recorded",
    bankDeposit: "Not recorded",
    settlementDate: input.settlementDate,
  };
  line.willStore = canStore(line);
  return { givingRecordId: input.givingRecordId, balanceTransactionId: null, facts, line };
}

export function summarizePreview(lines: ProcessorPreviewLine[]): ProcessorPreviewSummary {
  const count = (bucket: SettlementBucket) => lines.filter((line) => line.bucket === bucket).length;
  return {
    gifts: lines.length,
    stripeGifts: lines.filter((line) => line.source === "stripe").length,
    anedotGifts: lines.filter((line) => line.source === "anedot").length,
    matched: count("matched"),
    unmatched: count("unmatched"),
    incomplete: count("incomplete"),
    readyToStore: lines.filter((line) => line.willStore).length,
    processorFees: knownSum(lines.map((line) => line.processorFeeCents)),
    donorCoveredFees: knownSum(lines.map((line) => line.donorCoveredFeeCents)),
    churchAbsorbedFees: knownSum(lines.map((line) => line.churchAbsorbedFeeCents)),
    refunds: knownSum(lines.map((line) => line.refundCents)),
    netProceeds: knownSum(lines.map((line) => line.netProceedsCents)),
    availableInStripe: lines.filter((line) => line.payoutStatus === "stripe_balance_available").length,
    pendingInStripe: lines.filter((line) => line.payoutStatus === "stripe_balance_pending").length,
    payoutsMatched: 0,
    bankDepositsConfirmed: null,
  };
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
    && existing.balanceTransactionId === next.balanceTransactionId;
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

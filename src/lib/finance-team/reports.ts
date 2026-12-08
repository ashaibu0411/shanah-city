import { sumCents } from "@/lib/finance-team/money";
import { reconcileBatch, type CountLine } from "@/lib/finance-team/reconciliation";
import { knownSum } from "@/lib/finance-team/settlement-figures";

export type ReportGift = {
  id: string;
  givenOn: string;
  method: string;
  fundKey: string;
  amountCents: number;
  donorKind: "member" | "non_app" | "anonymous";
  serviceCountId?: string | null;
  status: "pending" | "verified" | "reversed";
};

export type ReportBatch = {
  id: string;
  serviceDate: string;
  serviceKey: string;
  status: "draft" | "submitted" | "approved";
  lines: CountLine[];
};

export type ProcessorEntry = {
  givenOn: string;
  fundKey: string;
  method: "stripe" | "anedot";
  /** Original contribution. This is donor giving credit, not the processor net. */
  grossCents: number;
  /** Legacy withheld fee. Stored settlements set processorFeeCents instead. */
  feeCents: number;
  /** Paid by the donor on top of the gift. Shown apart from the fund and not deducted again. */
  coveredFeeCents?: number;
  /** False when the church's processor fee was not stored. Missing is not the same as zero. */
  churchFeeKnown?: boolean;
  /** Actual processor fee from a stored settlement. Null when that fee was not verified. */
  processorFeeCents?: number | null;
  additionalDonorPaidCents?: number | null;
  donorFeeAppliedCents?: number | null;
  excessDonorFeeCoverageCents?: number | null;
  /** Actual fee the church absorbed. Null when the processor fee was not verified. */
  churchAbsorbedFeeCents?: number | null;
  /** Processor net after its fee. Null until a settlement amount is verified. This is not the fund total. */
  netProceedsCents?: number | null;
  adjustmentCents?: number | null;
  payoutRecorded?: boolean;
  refundCents: number;
};

export type ContributionReport = {
  start: string;
  end: string;
  /** Original contributions, including manual gifts. This is donor giving credit before refunds. */
  grossCents: number;
  /** Known actual processor fees. Unknown fees are counted in processorFeesUnrecorded and are not added as zero. */
  feeCents: number;
  processorFeesUnrecorded: number;
  coveredFeeCents: number;
  additionalDonorPaidCents: number;
  additionalDonorPaidUnrecorded: number;
  donorFeeAppliedCents: number;
  donorFeeAppliedUnrecorded: number;
  excessDonorFeeCoverageCents: number;
  excessDonorFeeCoverageUnrecorded: number;
  churchFeesUnavailable: boolean;
  /** Known church-absorbed fees. Null when none of those fees were verified. */
  churchPaidFeeCents: number | null;
  churchFeesUnrecorded: number;
  adjustmentCents: number | null;
  adjustmentsUnrecorded: number;
  /** Null until a bank deposit is confirmed. A processor payout is not a bank deposit. */
  bankSettlementCents: number | null;
  payoutsMatched: number | null;
  refundCents: number;
  /** Giving credit remaining after refunds. Processor fees are not subtracted here. */
  netCents: number;
  /** Sum of stored processor nets. Null when the period has no online gifts. */
  netProcessorProceedsCents: number | null;
  netProcessorProceedsUnrecorded: number;
  namedCents: number;
  anonymousCents: number;
  pendingCents: number;
  onlineGrossCents: number;
  onlineCount: number;
  byFund: Record<string, number>;
  byMethod: Record<string, number>;
  restrictedCents: number;
  reconciliation: "approved" | "open" | "none";
  comparisonCents: number | null;
  statementNote: string;
};

const STATEMENT_NOTE =
  "These totals are contributions and processor adjustments. They are not a complete accounting statement. Original contributions are donor giving credit. Net processor proceeds are what remains after processor fees. A missing fee is not zero, and a processor payout is not a confirmed bank deposit.";

function rowProcessorFee(row: ProcessorEntry): number | null {
  if ("processorFeeCents" in row) return row.processorFeeCents ?? null;
  if (row.churchFeeKnown === false) return null;
  return row.feeCents;
}

function rowAdditional(row: ProcessorEntry): number | null {
  if ("additionalDonorPaidCents" in row) return row.additionalDonorPaidCents ?? null;
  return row.coveredFeeCents ?? null;
}

function rowChurch(row: ProcessorEntry): number | null {
  if ("churchAbsorbedFeeCents" in row) return row.churchAbsorbedFeeCents ?? null;
  if (row.churchFeeKnown === false) return null;
  return row.feeCents;
}

function rowApplied(row: ProcessorEntry): number | null {
  if ("donorFeeAppliedCents" in row) return row.donorFeeAppliedCents ?? null;
  const donor = rowAdditional(row);
  const fee = rowProcessorFee(row);
  if (donor == null || fee == null) return null;
  return Math.min(donor, fee);
}

function rowExcess(row: ProcessorEntry): number | null {
  if ("excessDonorFeeCoverageCents" in row) return row.excessDonorFeeCoverageCents ?? null;
  const donor = rowAdditional(row);
  const fee = rowProcessorFee(row);
  if (donor == null || fee == null) return null;
  return Math.max(0, donor - fee);
}

function rowAdjustment(row: ProcessorEntry): number | null {
  if ("adjustmentCents" in row) return row.adjustmentCents ?? null;
  return null;
}

function recordedOrNull(values: Array<number | null>, online: number): number | null {
  if (!online) return null;
  const known = knownSum(values);
  if (!known.cents && known.unrecorded) return null;
  return known.cents;
}

export function buildContributionReport(input: {
  start: string;
  end: string;
  gifts: ReportGift[];
  batches: ReportBatch[];
  processors: ProcessorEntry[];
  restrictedFunds?: string[];
  previousGrossCents?: number | null;
}): ContributionReport {
  const inRange = <T extends { givenOn?: string; serviceDate?: string }>(row: T, field: "givenOn" | "serviceDate") => {
    const value = row[field];
    return Boolean(value && value >= input.start && value <= input.end);
  };
  const gifts = input.gifts.filter((gift) => inRange(gift, "givenOn") && gift.status !== "reversed");
  const batches = input.batches.filter((batch) => inRange(batch, "serviceDate"));
  const approved = batches.filter((batch) => batch.status === "approved");
  const processors = input.processors.filter((row) => inRange(row, "givenOn"));
  const matchedIds = new Set(
    gifts.filter((gift) => gift.serviceCountId && approved.some((batch) => batch.id === gift.serviceCountId)).map((gift) => gift.id),
  );
  const unmatched = gifts.filter((gift) => gift.status === "verified" && !matchedIds.has(gift.id) && gift.method !== "stripe" && gift.method !== "anedot");
  const pending = gifts.filter((gift) => gift.status === "pending");

  let countIncome = 0;
  let namedInside = 0;
  let anonymous = 0;
  const byFund: Record<string, number> = {};
  const byMethod: Record<string, number> = {};

  for (const batch of approved) {
    const matched = gifts.filter((gift) => gift.serviceCountId === batch.id && gift.status === "verified");
    const result = reconcileBatch(
      batch.lines,
      matched.map((gift) => ({
        id: gift.id,
        method: gift.method,
        fundKey: gift.fundKey,
        amountCents: gift.amountCents,
        status: gift.status,
      })),
    );
    countIncome += result.incomeCents;
    namedInside += result.namedCents;
    anonymous += result.anonymousCents;
    for (const line of batch.lines) {
      if (line.method === "stripe" || line.method === "anedot") continue;
      byFund[line.fundKey] = (byFund[line.fundKey] ?? 0) + line.amountCents;
      byMethod[line.method] = (byMethod[line.method] ?? 0) + line.amountCents;
    }
  }

  const unmatchedCents = sumCents(unmatched.map((gift) => gift.amountCents));
  for (const gift of unmatched) {
    byFund[gift.fundKey] = (byFund[gift.fundKey] ?? 0) + gift.amountCents;
    byMethod[gift.method] = (byMethod[gift.method] ?? 0) + gift.amountCents;
  }

  const onlineGross = sumCents(processors.map((row) => row.grossCents));
  const fees = knownSum(processors.map(rowProcessorFee));
  const additional = knownSum(processors.map(rowAdditional));
  const applied = knownSum(processors.map(rowApplied));
  const excess = knownSum(processors.map(rowExcess));
  const church = knownSum(processors.map(rowChurch));
  const adjustments = knownSum(processors.map(rowAdjustment));
  const proceeds = knownSum(processors.map((row) => row.netProceedsCents ?? null));
  const feeCents = fees.cents;
  const coveredFeeCents = additional.cents;
  const churchFeesUnavailable = church.unrecorded > 0;
  const churchPaidFeeCents = recordedOrNull(processors.map(rowChurch), processors.length);
  const bankSettlementCents = null;
  const refundCents = sumCents(processors.map((row) => row.refundCents));
  for (const row of processors) {
    byFund[row.fundKey] = (byFund[row.fundKey] ?? 0) + row.grossCents - row.refundCents;
    byMethod[row.method] = (byMethod[row.method] ?? 0) + row.grossCents - row.refundCents;
  }

  const grossCents = countIncome + unmatchedCents + onlineGross;
  const restricted = new Set(input.restrictedFunds ?? []);
  const restrictedCents = Object.entries(byFund)
    .filter(([key]) => restricted.has(key))
    .reduce((total, [, amount]) => total + amount, 0);

  return {
    start: input.start,
    end: input.end,
    grossCents,
    feeCents,
    processorFeesUnrecorded: fees.unrecorded,
    coveredFeeCents,
    additionalDonorPaidCents: additional.cents,
    additionalDonorPaidUnrecorded: additional.unrecorded,
    donorFeeAppliedCents: applied.cents,
    donorFeeAppliedUnrecorded: applied.unrecorded,
    excessDonorFeeCoverageCents: excess.cents,
    excessDonorFeeCoverageUnrecorded: excess.unrecorded,
    churchFeesUnavailable,
    churchPaidFeeCents,
    churchFeesUnrecorded: church.unrecorded,
    adjustmentCents: recordedOrNull(processors.map(rowAdjustment), processors.length),
    adjustmentsUnrecorded: adjustments.unrecorded,
    bankSettlementCents,
    payoutsMatched: processors.length ? processors.filter((row) => row.payoutRecorded).length : null,
    refundCents,
    netCents: grossCents - refundCents,
    netProcessorProceedsCents: recordedOrNull(processors.map((row) => row.netProceedsCents ?? null), processors.length),
    netProcessorProceedsUnrecorded: processors.length ? proceeds.unrecorded : 0,
    namedCents: namedInside + sumCents(unmatched.filter((gift) => gift.donorKind !== "anonymous").map((gift) => gift.amountCents)),
    anonymousCents: anonymous + sumCents(unmatched.filter((gift) => gift.donorKind === "anonymous").map((gift) => gift.amountCents)),
    pendingCents: sumCents(pending.map((gift) => gift.amountCents)),
    onlineGrossCents: onlineGross,
    onlineCount: processors.length,
    byFund,
    byMethod,
    restrictedCents,
    reconciliation: approved.length ? (batches.every((batch) => batch.status === "approved") ? "approved" : "open") : batches.length ? "open" : "none",
    comparisonCents: input.previousGrossCents == null ? null : grossCents - input.previousGrossCents,
    statementNote: STATEMENT_NOTE,
  };
}

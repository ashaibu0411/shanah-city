import { sumCents } from "@/lib/finance-team/money";
import { reconcileBatch, type CountLine } from "@/lib/finance-team/reconciliation";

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
  grossCents: number;
  feeCents: number;
  /** Paid by the donor on top of the gift. Shown apart from the fund and not deducted again. */
  coveredFeeCents?: number;
  /** False when the church's processor fee was not stored. Missing is not the same as zero. */
  churchFeeKnown?: boolean;
  /** Actual fee the church absorbed. Null when the processor fee was not verified. */
  churchAbsorbedFeeCents?: number | null;
  /** Processor net after its fee. Null until a settlement amount is verified. This is not the fund total. */
  netProceedsCents?: number | null;
  refundCents: number;
};

export type ContributionReport = {
  start: string;
  end: string;
  grossCents: number;
  feeCents: number;
  coveredFeeCents: number;
  churchFeesUnavailable: boolean;
  /** Null when any processor fee in the period is still unverified. */
  churchPaidFeeCents: number | null;
  /** Null when any processor settlement amount is still unverified. Not the same as net contributions. */
  bankSettlementCents: number | null;
  refundCents: number;
  netCents: number;
  namedCents: number;
  anonymousCents: number;
  pendingCents: number;
  onlineGrossCents: number;
  byFund: Record<string, number>;
  byMethod: Record<string, number>;
  restrictedCents: number;
  reconciliation: "approved" | "open" | "none";
  comparisonCents: number | null;
  statementNote: string;
};

const STATEMENT_NOTE =
  "These totals are contributions and processor adjustments. They are not a complete accounting statement.";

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
  const feeCents = sumCents(processors.map((row) => row.feeCents));
  const coveredFeeCents = sumCents(processors.map((row) => row.coveredFeeCents ?? 0));
  const churchFeesUnavailable = processors.some((row) => row.churchFeeKnown === false);
  const churchPaidFeeCents = churchFeesUnavailable ? null : sumCents(processors.map((row) => row.churchAbsorbedFeeCents ?? row.feeCents));
  const bankSettlementCents = processors.length > 0 && processors.every((row) => row.netProceedsCents != null)
    ? sumCents(processors.map((row) => row.netProceedsCents ?? 0))
    : null;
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
    coveredFeeCents,
    churchFeesUnavailable,
    churchPaidFeeCents,
    bankSettlementCents,
    refundCents,
    netCents: grossCents - feeCents - refundCents,
    namedCents: namedInside + sumCents(unmatched.filter((gift) => gift.donorKind !== "anonymous").map((gift) => gift.amountCents)),
    anonymousCents: anonymous + sumCents(unmatched.filter((gift) => gift.donorKind === "anonymous").map((gift) => gift.amountCents)),
    pendingCents: sumCents(pending.map((gift) => gift.amountCents)),
    onlineGrossCents: onlineGross,
    byFund,
    byMethod,
    restrictedCents,
    reconciliation: approved.length ? (batches.every((batch) => batch.status === "approved") ? "approved" : "open") : batches.length ? "open" : "none",
    comparisonCents: input.previousGrossCents == null ? null : grossCents - input.previousGrossCents,
    statementNote: STATEMENT_NOTE,
  };
}

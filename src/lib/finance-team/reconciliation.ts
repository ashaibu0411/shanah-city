import { sumCents } from "@/lib/finance-team/money";

export const PROCESSOR_METHODS = new Set(["stripe", "anedot", "zeffy", "website"]);

export type CountLine = { fundKey: string; method: string; amountCents: number };

export type MatchedGift = {
  id: string;
  method: string;
  fundKey: string;
  amountCents: number;
  status: "pending" | "verified" | "reversed";
};

export type BatchReconciliation = {
  countCents: number;
  namedCents: number;
  anonymousCents: number;
  pendingCents: number;
  discrepancyCents: number;
  incomeCents: number;
  canFinalize: boolean;
  processorExcludedCents: number;
};

/**
 * A count batch is the income for physical and off-platform methods.
 * Named gifts inside that batch are a classification, not additional income.
 */
export function reconcileBatch(lines: CountLine[], gifts: MatchedGift[]): BatchReconciliation {
  const manualLines = lines.filter((line) => !PROCESSOR_METHODS.has(line.method));
  const processorLines = lines.filter((line) => PROCESSOR_METHODS.has(line.method));
  const countCents = sumCents(manualLines.map((line) => line.amountCents));
  const verified = gifts.filter((gift) => gift.status === "verified" && !PROCESSOR_METHODS.has(gift.method));
  const pending = gifts.filter((gift) => gift.status === "pending" && !PROCESSOR_METHODS.has(gift.method));
  const namedCents = sumCents(verified.map((gift) => gift.amountCents));
  const pendingCents = sumCents(pending.map((gift) => gift.amountCents));
  const gap = countCents - namedCents;
  const discrepancyCents = gap < 0 ? -gap : 0;
  const anonymousCents = gap > 0 ? gap : 0;
  return {
    countCents,
    namedCents,
    anonymousCents,
    pendingCents,
    discrepancyCents,
    incomeCents: countCents,
    canFinalize: discrepancyCents === 0 && pendingCents === 0,
    processorExcludedCents: sumCents(processorLines.map((line) => line.amountCents)),
  };
}

export const CASH_DENOMINATIONS = [10000, 5000, 2000, 1000, 500, 100, 25, 10, 5, 1] as const;

export function denominationTotal(counts: Record<string, number>): number {
  return CASH_DENOMINATIONS.reduce((total, cents) => total + cents * (counts[String(cents)] ?? 0), 0);
}

export function cashDenominationCheck(input: {
  lines: CountLine[];
  denominations?: Record<string, number> | null;
  varianceApproved?: boolean;
}) {
  const cashCents = sumCents(input.lines.filter((line) => line.method === "cash").map((line) => line.amountCents));
  const counts = input.denominations ?? {};
  const used = Object.values(counts).some((count) => count > 0);
  const denominationCents = used ? denominationTotal(counts) : cashCents;
  const varianceCents = cashCents - denominationCents;
  const ok = !used || varianceCents === 0 || Boolean(input.varianceApproved);
  return { cashCents, denominationCents, varianceCents, used, ok };
}

const COUNT_METHODS = new Set(["cash", "cashapp", "zelle", "venmo", "check", "other"]);

export function validateCountLines(lines: CountLine[], knownFunds: Set<string>): string | null {
  for (const line of lines) {
    if (!knownFunds.has(line.fundKey)) return "Choose a known fund.";
    if (!COUNT_METHODS.has(line.method)) return "Choose a known payment method.";
    if (!Number.isInteger(line.amountCents) || line.amountCents < 0) return "Amounts cannot be negative.";
  }
  return null;
}

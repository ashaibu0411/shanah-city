import { centsFromLegacyFloat } from "@/lib/finance-team/money";

export type ProcessorGiftSplit = {
  /** Amount that belongs to the fund. Donor-covered fees are not included. */
  contributionCents: number;
  chargedCents: number;
  coveredFeeCents: number;
  withheldFeeCents: number;
  refundCents: number;
  /** Contribution remaining after a withheld fee and any refund. */
  netCents: number;
  status: "verified" | "reversed";
};

/** Fee sentence written by Shanah City when a donor covers the Stripe estimate. */
export function donorCoveredFeeCentsFromNotes(notes: string | null | undefined): number | null {
  const match = /Donor added \$(\d+\.\d{2}) to cover processing fees/.exec(notes ?? "");
  if (!match) return null;
  const [dollars, cents] = match[1].split(".");
  const amount = Number(dollars) * 100 + Number(cents);
  return Number.isSafeInteger(amount) ? amount : null;
}

export function presentRecordedFees(split: ProcessorGiftSplit, input: { notes?: string | null; source?: string | null }) {
  const noted = donorCoveredFeeCentsFromNotes(input.notes);
  const coveredFeeCents = split.coveredFeeCents > 0 ? split.coveredFeeCents : (noted ?? 0);
  const chargedCents = split.coveredFeeCents > 0 || split.status === "reversed" ? split.chargedCents : split.chargedCents + (noted ?? 0);
  const source = input.source ?? "";
  return {
    ...split,
    coveredFeeCents,
    chargedCents,
    coveredFeeKnown: true,
    churchFeeKnown: source !== "stripe",
  };
}

/**
 * One processor payment. A donor-covered fee is money added on top of the gift,
 * so the fund receives the net amount and the fee is not subtracted again.
 * A full reversal keeps the original charge for history and contributes nothing.
 */
export function splitProcessorGift(input: {
  amount: number;
  effectiveAmount?: number | null;
  grossAmount?: number | null;
  netAmount?: number | null;
  feeAmount?: number | null;
  reversalStatus?: string | null;
  /** Amount the member chose, when a checkout intent recorded it. */
  intentAmount?: number | null;
}): ProcessorGiftSplit {
  const chargedCents = Math.max(0, centsFromLegacyFloat(input.grossAmount ?? input.amount));
  const effectiveCents = input.effectiveAmount == null ? chargedCents : Math.max(0, centsFromLegacyFloat(input.effectiveAmount));
  const feeCents = input.feeAmount == null ? 0 : centsFromLegacyFloat(input.feeAmount);
  const netCents = input.netAmount == null ? null : centsFromLegacyFloat(input.netAmount);
  const intentCents = input.intentAmount == null ? null : centsFromLegacyFloat(input.intentAmount);
  const fullyReversed = input.reversalStatus === "full" || effectiveCents <= 0;

  if (fullyReversed) {
    const originalCents = Math.max(chargedCents, Math.max(0, centsFromLegacyFloat(input.amount)));
    return {
      contributionCents: 0,
      chargedCents: originalCents,
      coveredFeeCents: 0,
      withheldFeeCents: 0,
      refundCents: originalCents,
      netCents: 0,
      status: "reversed",
    };
  }

  const feeExplainsCharge = netCents != null && feeCents > 0 && netCents > 0 && Math.abs(netCents + feeCents - chargedCents) <= 1;
  if (intentCents != null && feeExplainsCharge && Math.abs(intentCents - chargedCents) <= 1 && netCents < chargedCents) {
    return {
      contributionCents: intentCents,
      chargedCents,
      coveredFeeCents: 0,
      withheldFeeCents: feeCents,
      refundCents: 0,
      netCents: netCents ?? 0,
      status: "verified",
    };
  }
  if (intentCents != null && feeExplainsCharge && netCents != null && Math.abs(intentCents - netCents) <= 1 && chargedCents > intentCents) {
    return {
      contributionCents: intentCents,
      chargedCents,
      coveredFeeCents: feeCents,
      withheldFeeCents: 0,
      refundCents: 0,
      netCents,
      status: "verified",
    };
  }

  const donorCovered = feeExplainsCharge && netCents != null;
  if (donorCovered) {
    return {
      contributionCents: netCents,
      chargedCents,
      coveredFeeCents: feeCents,
      withheldFeeCents: 0,
      refundCents: 0,
      netCents,
      status: "verified",
    };
  }

  const withheld = netCents != null && feeCents > 0 && netCents >= 0 && Math.abs(chargedCents - netCents - feeCents) <= 1;
  if (withheld) {
    const refundCents = Math.max(0, chargedCents - effectiveCents);
    const contributionCents = Math.max(0, chargedCents - refundCents);
    return {
      contributionCents,
      chargedCents,
      coveredFeeCents: 0,
      withheldFeeCents: feeCents,
      refundCents,
      netCents: Math.max(0, contributionCents - feeCents),
      status: contributionCents > 0 ? "verified" : "reversed",
    };
  }

  const refundCents = Math.max(0, chargedCents - effectiveCents);
  const contributionCents = Math.max(0, effectiveCents);
  const withheldFeeCents = Math.max(0, feeCents);
  return {
    contributionCents,
    chargedCents,
    coveredFeeCents: 0,
    withheldFeeCents,
    refundCents,
    netCents: Math.max(0, contributionCents - withheldFeeCents),
    status: contributionCents > 0 ? "verified" : "reversed",
  };
}

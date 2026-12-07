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
}): ProcessorGiftSplit {
  const chargedCents = Math.max(0, centsFromLegacyFloat(input.grossAmount ?? input.amount));
  const effectiveCents = input.effectiveAmount == null ? chargedCents : Math.max(0, centsFromLegacyFloat(input.effectiveAmount));
  const feeCents = input.feeAmount == null ? 0 : centsFromLegacyFloat(input.feeAmount);
  const netCents = input.netAmount == null ? null : centsFromLegacyFloat(input.netAmount);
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

  const donorCovered = netCents != null && feeCents > 0 && netCents > 0 && Math.abs(netCents + feeCents - chargedCents) <= 1;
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

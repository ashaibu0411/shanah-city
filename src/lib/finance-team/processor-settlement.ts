/**
 * Verified processor facts. Null means the provider did not supply the figure.
 * A null fee is never stored or displayed as zero.
 */
export type ProcessorSettlementFacts = {
  contributionCents: number;
  chargedCents: number | null;
  donorCoveredFeeCents: number | null;
  processorFeeCents: number | null;
  churchAbsorbedFeeCents: number | null;
  refundCents: number;
  adjustmentCents: number;
  netProceedsCents: number | null;
  balanceStatus: string | null;
  payoutStatus: "stripe_balance_pending" | "stripe_balance_available" | "provider_settled" | "not_confirmed" | "voided";
  complete: boolean;
};

export type StripeSettlementObservation = {
  contributionCents: number;
  chargeAmountCents: number | null;
  amountRefundedCents: number | null;
  balanceAmountCents: number | null;
  balanceFeeCents: number | null;
  balanceNetCents: number | null;
  balanceStatus: string | null;
  /** Donor-covered amount only when checkout metadata or the stored gift note matches the charge exactly. */
  recordedCoveredFeeCents: number | null;
};

export function interpretStripeSettlement(input: StripeSettlementObservation): ProcessorSettlementFacts {
  const chargedCents = input.chargeAmountCents;
  const refundCents = input.amountRefundedCents == null ? 0 : Math.max(0, input.amountRefundedCents);
  const processorFeeCents = input.balanceFeeCents;
  let donorCoveredFeeCents: number | null = null;
  if (chargedCents != null && chargedCents === input.contributionCents) {
    donorCoveredFeeCents = 0;
  } else if (
    chargedCents != null
    && input.recordedCoveredFeeCents != null
    && chargedCents === input.contributionCents + input.recordedCoveredFeeCents
  ) {
    donorCoveredFeeCents = input.recordedCoveredFeeCents;
  }

  const churchAbsorbedFeeCents = processorFeeCents == null || donorCoveredFeeCents == null
    ? null
    : Math.max(0, processorFeeCents - donorCoveredFeeCents);

  const refundKnown = input.amountRefundedCents != null || refundCents === 0;
  const netProceedsCents = input.balanceNetCents == null || !refundKnown
    ? null
    : refundCents === 0
      ? input.balanceNetCents
      : null;

  const payoutStatus = input.balanceStatus === "available"
    ? "stripe_balance_available"
    : input.balanceStatus === "pending"
      ? "stripe_balance_pending"
      : "not_confirmed";

  return {
    contributionCents: input.contributionCents,
    chargedCents,
    donorCoveredFeeCents,
    processorFeeCents,
    churchAbsorbedFeeCents,
    refundCents,
    adjustmentCents: 0,
    netProceedsCents,
    balanceStatus: input.balanceStatus,
    payoutStatus,
    complete: chargedCents != null && processorFeeCents != null && donorCoveredFeeCents != null && netProceedsCents != null,
  };
}

export type AnedotSettlementObservation = {
  contributionCents: number;
  grossCents: number | null;
  netCents: number | null;
  feeCents: number | null;
  reversedCents: number | null;
  lifecycle: string | null;
  settled: boolean;
};

export function interpretAnedotSettlement(input: AnedotSettlementObservation): ProcessorSettlementFacts {
  const voided = input.lifecycle === "voided" || (input.reversedCents != null && input.grossCents != null && input.reversedCents >= input.grossCents && input.grossCents > 0);
  if (voided) {
    return {
      contributionCents: 0,
      chargedCents: input.grossCents,
      donorCoveredFeeCents: 0,
      processorFeeCents: 0,
      churchAbsorbedFeeCents: 0,
      refundCents: input.grossCents ?? input.contributionCents,
      adjustmentCents: 0,
      netProceedsCents: 0,
      balanceStatus: "voided",
      payoutStatus: "voided",
      complete: true,
    };
  }

  const gross = input.grossCents;
  const net = input.netCents;
  const fee = input.feeCents;
  let donorCovered: number | null = null;
  let withheld: number | null = null;
  if (fee != null && net != null && gross != null && net + fee === gross && fee > 0) {
    if (net === input.contributionCents && gross > input.contributionCents) donorCovered = fee;
    else if (gross === input.contributionCents && net < gross) withheld = fee;
  }
  const processorFeeCents = donorCovered ?? withheld;

  return {
    contributionCents: input.contributionCents,
    chargedCents: input.grossCents,
    donorCoveredFeeCents: donorCovered ?? (withheld != null ? 0 : null),
    processorFeeCents,
    churchAbsorbedFeeCents: donorCovered != null ? 0 : withheld,
    refundCents: 0,
    adjustmentCents: 0,
    netProceedsCents: input.settled && input.netCents != null ? input.netCents : null,
    balanceStatus: input.settled ? "settled" : null,
    payoutStatus: input.settled ? "provider_settled" : "not_confirmed",
    complete: processorFeeCents != null && input.settled && input.netCents != null,
  };
}

export function payoutStatusLabel(status: string | null | undefined) {
  if (status === "voided") return "Voided";
  if (status === "stripe_balance_pending") return "Pending in Stripe";
  if (status === "stripe_balance_available") return "Available in Stripe. Bank payout not matched.";
  if (status === "provider_settled") return "Payout sent by the processor. Bank deposit is not confirmed.";
  return "Not recorded";
}

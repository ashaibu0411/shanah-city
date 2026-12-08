/**
 * One set of processor figures. Giving credit is the original contribution.
 * Net processor proceeds are what remains after the processor fee. They are not interchangeable.
 * A null amount was not verified. It is not zero.
 */

export type SettlementFigureInput = {
  contributionCents: number;
  chargedCents?: number | null;
  donorCoveredFeeCents?: number | null;
  processorFeeCents?: number | null;
  churchAbsorbedFeeCents?: number | null;
  refundCents?: number | null;
  adjustmentCents?: number | null;
  netProceedsCents?: number | null;
  payoutId?: string | null;
};

export type SettlementFigures = {
  contributionCents: number;
  additionalDonorPaidCents: number | null;
  processorFeeCents: number | null;
  donorFeeAppliedCents: number | null;
  churchAbsorbedFeeCents: number | null;
  excessDonorFeeCoverageCents: number | null;
  refundCents: number;
  adjustmentCents: number | null;
  netProcessorProceedsCents: number | null;
  payoutRecorded: boolean;
  bankDepositCents: null;
};

export function figuresFromSettlement(row: SettlementFigureInput): SettlementFigures {
  const donor = row.donorCoveredFeeCents ?? null;
  const fee = row.processorFeeCents ?? null;
  const both = donor != null && fee != null;
  return {
    contributionCents: row.contributionCents,
    additionalDonorPaidCents: donor,
    processorFeeCents: fee,
    donorFeeAppliedCents: both ? Math.min(donor, fee) : null,
    churchAbsorbedFeeCents: row.churchAbsorbedFeeCents ?? null,
    excessDonorFeeCoverageCents: both ? Math.max(0, donor - fee) : null,
    refundCents: row.refundCents ?? 0,
    adjustmentCents: row.adjustmentCents ?? null,
    netProcessorProceedsCents: row.netProceedsCents ?? null,
    payoutRecorded: Boolean(row.payoutId),
    bankDepositCents: null,
  };
}

/** An online gift with no stored settlement. The contribution stays. Processor amounts stay unknown. */
export function unsettledOnlineFigures(contributionCents: number, refundCents = 0): SettlementFigures {
  return {
    contributionCents,
    additionalDonorPaidCents: null,
    processorFeeCents: null,
    donorFeeAppliedCents: null,
    churchAbsorbedFeeCents: null,
    excessDonorFeeCoverageCents: null,
    refundCents,
    adjustmentCents: null,
    netProcessorProceedsCents: null,
    payoutRecorded: false,
    bankDepositCents: null,
  };
}

export function knownSum(values: Array<number | null>): { cents: number; unrecorded: number } {
  const known = values.filter((value): value is number => value != null);
  return {
    cents: known.reduce((total, value) => total + value, 0),
    unrecorded: values.length - known.length,
  };
}

import { SMS_SEGMENT_USD } from "@/lib/communications/sms-compose";

/** A carrier-fee allowance added to conservative estimates. It is not an invoice. */
export const SMS_CARRIER_ALLOWANCE_USD = 0.004;

/** Suggested starting budget. Saving this value is a separate pastor action. */
export const SUGGESTED_MONTHLY_LIMIT_CENTS = 2500;

export function conservativeSegmentUsd() {
  return Math.round((SMS_SEGMENT_USD + SMS_CARRIER_ALLOWANCE_USD) * 10000) / 10000;
}

/** Integer cents, rounded up so a fraction of a cent cannot slip under the limit. */
export function estimateCampaignCents(recipients: number, segments: number) {
  const count = Math.max(0, recipients) * Math.max(0, segments);
  return Math.ceil(count * conservativeSegmentUsd() * 100 - 1e-9);
}

export type SpendWarning = "50" | "75" | "90" | null;

export function evaluateSpend(input: {
  limitCents: number | null;
  spentCents: number;
  reservedCents: number;
  campaignCents: number;
}) {
  const spent = Math.max(0, input.spentCents);
  const reserved = Math.max(0, input.reservedCents);
  const campaign = Math.max(0, input.campaignCents);
  const projected = spent + reserved + campaign;
  const limit = input.limitCents !== null && input.limitCents > 0 ? input.limitCents : null;
  const ratio = limit ? projected / limit : 0;
  const warning: SpendWarning = !limit ? null : ratio >= 0.9 ? "90" : ratio >= 0.75 ? "75" : ratio >= 0.5 ? "50" : null;
  const allowed = limit === null || projected <= limit;
  return {
    projectedCents: projected,
    remainingCents: limit === null ? null : Math.max(0, limit - spent - reserved),
    warning,
    allowed,
    blockReason: allowed ? null : "This message would exceed the approved monthly SMS limit.",
    suggestedLimitCents: SUGGESTED_MONTHLY_LIMIT_CENTS,
    limitActive: limit !== null,
  };
}

export function warningLabel(warning: SpendWarning) {
  if (warning === "90") return "Monthly SMS spending has reached 90% of the approved limit.";
  if (warning === "75") return "Monthly SMS spending has reached 75% of the approved limit.";
  if (warning === "50") return "Monthly SMS spending has reached 50% of the approved limit.";
  return null;
}

/** Applies one reservation to a snapshot. A second claim sees the first reservation. */
export function claimBudget(
  state: { limitCents: number | null; spentCents: number; reservedCents: number },
  campaignCents: number,
) {
  const decision = evaluateSpend({ ...state, campaignCents });
  if (!decision.allowed) return { granted: false, state, decision };
  return {
    granted: true,
    state: { ...state, reservedCents: state.reservedCents + Math.max(0, campaignCents) },
    decision,
  };
}

/** Twilio sends Price as a signed decimal string. Units are ten-thousandths of a dollar. */
export function parseProviderPriceUnits(value: string | null | undefined) {
  if (!value?.trim()) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount === 0) return null;
  const units = Math.round(Math.abs(amount) * 10000);
  return units > 0 ? units : null;
}

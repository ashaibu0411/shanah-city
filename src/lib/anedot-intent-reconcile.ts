export type AnedotIntentSnapshot = {
  id: string;
  userId: string | null;
  amount: number;
  fund: string;
  expiresAt: Date;
  consumedAt: Date | null;
};

export type AnedotExistingLedgerSnapshot = {
  userId: string | null;
  fund: string | null;
  grossAmount: number | null;
  currency: string;
};

export type AnedotIntentReconcileResult =
  | { ok: true; userId: string | null; fund: string; amount: number; intentId: string }
  | { ok: false; reason: string };

function cents(amount: number) {
  return Math.round(amount * 100);
}

/**
 * The giving credit is the amount the member chose.
 * When the member covers processing, Anedot's donation amount is the card total.
 * Accept that total only when the net equals the chosen gift and the fee explains the difference.
 */
export function anedotIntentContribution(input: {
  intentAmount: number;
  coverFees: boolean;
  gross: number | null;
  net: number | null;
  fee: number | null;
}): { ok: true; contribution: number } | { ok: false; reason: "missing_amount" | "amount_mismatch" } {
  if (input.gross === null || !Number.isFinite(input.gross) || input.gross <= 0) {
    return { ok: false, reason: "missing_amount" };
  }
  const intentCents = cents(input.intentAmount);
  const grossCents = cents(input.gross);
  if (Math.abs(intentCents - grossCents) <= 1) {
    return { ok: true, contribution: input.intentAmount };
  }
  if (!input.coverFees || input.net === null || input.fee === null || input.fee <= 0) {
    return { ok: false, reason: "amount_mismatch" };
  }
  const netCents = cents(input.net);
  const feeCents = cents(input.fee);
  if (Math.abs(netCents - intentCents) > 1) return { ok: false, reason: "amount_mismatch" };
  if (grossCents <= intentCents) return { ok: false, reason: "amount_mismatch" };
  if (Math.abs(grossCents - (netCents + feeCents)) > 1) return { ok: false, reason: "amount_mismatch" };
  return { ok: true, contribution: input.intentAmount };
}

export function reconcileAnedotIntent(input: {
  intent: AnedotIntentSnapshot | null;
  existingLedger: AnedotExistingLedgerSnapshot | null;
  webhookAmount: number | null;
  webhookNet?: number | null;
  webhookFee?: number | null;
  coverFees?: boolean;
  webhookFund: string | null;
  /** First-time donation binding only — not settlement/return/refund. */
  bindNewDonation: boolean;
  requireVerifiedAmount: boolean;
  /** A donation Anedot already delivered, rejected only because the covered fee was included in the total. */
  allowExpiredIntent?: boolean;
  now?: Date;
}): AnedotIntentReconcileResult {
  const now = input.now ?? new Date();

  if (input.existingLedger) {
    const fund = input.webhookFund ?? input.existingLedger.fund;
    if (!fund) return { ok: false, reason: "unmapped_fund" };
    const amount = input.requireVerifiedAmount
      ? (input.webhookAmount ?? input.existingLedger.grossAmount ?? null)
      : (input.webhookAmount ?? input.existingLedger.grossAmount ?? null);
    if (input.bindNewDonation && input.requireVerifiedAmount && (amount === null || amount <= 0)) {
      return { ok: false, reason: "missing_amount" };
    }
    return {
      ok: true,
      userId: input.existingLedger.userId,
      fund,
      amount: amount ?? 0,
      intentId: "",
    };
  }

  if (!input.intent) {
    if (!input.webhookFund) return { ok: false, reason: "unmapped_fund" };
    if (input.requireVerifiedAmount && (input.webhookAmount === null || input.webhookAmount <= 0)) {
      return { ok: false, reason: "missing_amount" };
    }
    if (!input.requireVerifiedAmount) {
      return { ok: false, reason: "missing_amount" };
    }
    return {
      ok: true,
      userId: null,
      fund: input.webhookFund,
      amount: input.webhookAmount ?? 0,
      intentId: "",
    };
  }

  if (input.bindNewDonation && input.intent.expiresAt.getTime() < now.getTime() && !input.allowExpiredIntent) {
    return { ok: false, reason: "intent_expired" };
  }

  const matched = anedotIntentContribution({
    intentAmount: input.intent.amount,
    coverFees: input.coverFees === true,
    gross: input.webhookAmount,
    net: input.webhookNet ?? null,
    fee: input.webhookFee ?? null,
  });
  if (!matched.ok) return matched;
  const amount = matched.contribution;
  const fund = input.webhookFund ?? input.intent.fund;
  if (input.webhookFund && input.webhookFund !== input.intent.fund) {
    return { ok: false, reason: "fund_mismatch" };
  }
  return {
    ok: true,
    userId: input.intent.userId,
    fund,
    amount,
    intentId: input.intent.id,
  };
}

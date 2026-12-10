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
  /** Completed provider payments are not rejected because the checkout session later expired. */
  completedPayment?: boolean;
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

  if (
    input.bindNewDonation &&
    !input.completedPayment &&
    input.intent.expiresAt.getTime() < now.getTime() &&
    !input.allowExpiredIntent
  ) {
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

/** Judge the checkout window at the provider completion time, never at webhook arrival. */
export function anedotIntentBindingWindow(input: {
  expiresAt: Date;
  completedAt: Date | null;
  now?: Date;
}): "in_window" | "outside_window" | "unknown_completion" {
  const now = input.now ?? new Date();
  if (input.completedAt) {
    return input.completedAt.getTime() <= input.expiresAt.getTime() ? "in_window" : "outside_window";
  }
  if (now.getTime() <= input.expiresAt.getTime()) return "in_window";
  return "unknown_completion";
}

const QUEUEABLE_REASONS = new Set(["fund_mismatch", "amount_mismatch", "missing_amount", "unmapped_fund"]);

export type AnedotPaymentDisposition =
  | { action: "apply"; reconciled: Extract<AnedotIntentReconcileResult, { ok: true }>; outsideWindow: boolean; windowState: string }
  | { action: "queue"; reason: string; outsideWindow: boolean; windowState: string }
  | { action: "reject"; reason: string };

export function disposeAnedotCompletedPayment(input: {
  token: "absent" | "valid" | "invalid";
  intent: AnedotIntentSnapshot | null;
  existingLedger: AnedotExistingLedgerSnapshot | null;
  webhookAmount: number | null;
  webhookNet?: number | null;
  webhookFee?: number | null;
  coverFees?: boolean;
  webhookFund: string | null;
  bindNewDonation: boolean;
  requireVerifiedAmount: boolean;
  completedAt: Date | null;
  verifiedDonor: boolean;
  now?: Date;
}): AnedotPaymentDisposition {
  const now = input.now ?? new Date();
  const windowState = input.intent
    ? anedotIntentBindingWindow({ expiresAt: input.intent.expiresAt, completedAt: input.completedAt, now })
    : "in_window";
  const outsideWindow = windowState === "outside_window";
  const reconciled = reconcileAnedotIntent({
    intent: input.intent,
    existingLedger: input.existingLedger,
    webhookAmount: input.webhookAmount,
    webhookNet: input.webhookNet,
    webhookFee: input.webhookFee,
    coverFees: input.coverFees,
    webhookFund: input.webhookFund,
    bindNewDonation: input.bindNewDonation,
    requireVerifiedAmount: input.requireVerifiedAmount,
    completedPayment: true,
    now,
  });

  if (input.existingLedger) {
    if (!reconciled.ok) return { action: "reject", reason: reconciled.reason };
    return { action: "apply", reconciled, outsideWindow: false, windowState: "in_window" };
  }
  if (input.token === "invalid") return { action: "reject", reason: "invalid_checkout_token" };
  if (!reconciled.ok) {
    if (reconciled.reason === "intent_expired") {
      return { action: "queue", reason: "expired_checkout", outsideWindow: true, windowState };
    }
    if (QUEUEABLE_REASONS.has(reconciled.reason)) {
      return { action: "queue", reason: reconciled.reason, outsideWindow, windowState };
    }
    return { action: "reject", reason: reconciled.reason };
  }
  if (input.bindNewDonation && input.intent?.consumedAt && !input.existingLedger) {
    return { action: "queue", reason: "unmatched", outsideWindow, windowState };
  }
  if (input.bindNewDonation && !input.intent && !input.verifiedDonor) {
    return { action: "queue", reason: "unknown_donor", outsideWindow: false, windowState };
  }
  return { action: "apply", reconciled, outsideWindow, windowState };
}

export function anedotReviewShouldAlert(existing: { alertedAt: Date | null } | null) {
  return !existing?.alertedAt;
}

export function anedotReviewLabel(reason: string) {
  switch (reason) {
    case "fund_mismatch":
      return "Completed payment is waiting. The checkout fund and Anedot fund differ. Finance chooses the classification before anything is posted.";
    case "amount_mismatch":
      return "Completed payment is waiting. The amount does not match the checkout.";
    case "missing_amount":
      return "Completed payment is waiting. The amount was not verified.";
    case "unmapped_fund":
      return "Completed payment is waiting. The fund was not recognized.";
    case "unknown_donor":
      return "Completed payment is waiting. No verified donor or checkout is attached.";
    case "unmatched":
      return "Completed payment is waiting. This checkout was already used.";
    case "expired_checkout":
      return "Payment completed outside the checkout window. The matching gift was recorded.";
    case "settlement_waiting":
      return "Anedot settled this gift before the contribution was posted. The settlement is stored and will attach when Finance posts it.";
    case "webhook_recovery_failed":
      return "Anedot webhook recovery did not finish. The payment is waiting for review.";
    default:
      return "Completed Anedot payment is waiting for Finance review.";
  }
}

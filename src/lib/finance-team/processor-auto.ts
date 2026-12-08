import type { ProcessorPreviewLine } from "@/lib/finance-team/processor-reconciliation";

/** Operational status for one processor gift. Stored on the queue, not on the contribution. */
export type AutomaticReconciliationStatus =
  | "awaiting_processor"
  | "processing"
  | "automatically_reconciled"
  | "manually_reconciled"
  | "partially_verified"
  | "requires_review"
  | "retry_scheduled"
  | "refunded"
  | "reversed"
  | "test_transaction";

export const AUTOMATIC_STATUS_LABEL: Record<AutomaticReconciliationStatus, string> = {
  awaiting_processor: "Awaiting processor confirmation",
  processing: "Processing",
  automatically_reconciled: "Automatically reconciled",
  manually_reconciled: "Manually reconciled",
  partially_verified: "Partially verified",
  requires_review: "Requires review",
  retry_scheduled: "Failed — retry scheduled",
  refunded: "Refunded",
  reversed: "Reversed",
  test_transaction: "Test transaction",
};

const RETRY_REASONS = new Set([
  "stripe_unavailable",
  "stripe_reference_not_found",
  "balance_transaction_missing",
  "charge_not_found",
  "invoice_paid_without_charge",
  "invoice_payment_not_loaded",
  "subscription_invoice_missing",
  "payment_not_completed",
  "anedot_ledger_missing",
  "anedot_fee_not_recorded",
  "anedot_transaction_net_not_recorded",
  "donor_covered_fee_not_confirmed",
  "net_proceeds_not_confirmed",
]);

const REVIEW_REASONS = new Set([
  "payment_date_differs",
  "currency_mismatch",
  "multiple_payments",
  "dispute_open",
  "no_stripe_reference",
]);

/** Minutes to wait after attempt 1, 2, … A gift that is still incomplete after the last delay needs review. */
export const RECONCILIATION_BACKOFF_MINUTES = [2, 10, 30, 120, 360, 720, 1440, 1440];

export function nextReconciliationDelayMs(attempt: number) {
  const minutes = RECONCILIATION_BACKOFF_MINUTES[Math.max(0, attempt - 1)] ?? RECONCILIATION_BACKOFF_MINUTES.at(-1) ?? 1440;
  return minutes * 60_000;
}

export function reconciliationRetriesExhausted(attempt: number) {
  return attempt >= RECONCILIATION_BACKOFF_MINUTES.length;
}

export type AutomaticDecision = {
  status: AutomaticReconciliationStatus;
  store: boolean;
  retry: boolean;
};

/**
 * Store only a fully verified live payment.
 * A date exception, identity conflict, or unexplained difference stays for a person.
 */
export function decideAutomaticSettlement(line: ProcessorPreviewLine): AutomaticDecision {
  if (line.classification === "test") return { status: "test_transaction", store: false, retry: false };
  if (line.dateRule === "exception" || line.dateRule === "material" || line.reason === "payment_date_differs") {
    return { status: "requires_review", store: false, retry: false };
  }
  if (line.reason && REVIEW_REASONS.has(line.reason)) {
    return { status: "requires_review", store: false, retry: false };
  }
  const verified = line.verification === "full" && line.willStore && !line.reason;
  if (verified && line.payoutStatus === "voided") return { status: "reversed", store: true, retry: false };
  if (verified && (line.refundCents ?? 0) > 0) return { status: "refunded", store: true, retry: false };
  if (verified) return { status: "automatically_reconciled", store: true, retry: false };
  if (line.verification === "partial" && line.reason && RETRY_REASONS.has(line.reason)) {
    return { status: "partially_verified", store: false, retry: true };
  }
  if (!line.reason || RETRY_REASONS.has(line.reason) || line.verification === "unresolved") {
    return { status: line.reason && REVIEW_REASONS.has(line.reason) ? "requires_review" : "retry_scheduled", store: false, retry: !(line.reason && REVIEW_REASONS.has(line.reason)) };
  }
  if (line.verification === "partial") return { status: "partially_verified", store: false, retry: false };
  return { status: "requires_review", store: false, retry: false };
}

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

export function nextTenMinuteRun(now = new Date()) {
  const next = new Date(now);
  next.setUTCSeconds(0, 0);
  const minutes = next.getUTCMinutes();
  const remainder = minutes % 10;
  next.setUTCMinutes(minutes + (remainder === 0 ? 10 : 10 - remainder));
  return next.toISOString();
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

const IDENTITY_REASONS = new Set(["currency_mismatch", "multiple_payments", "no_stripe_reference"]);
const CONNECTION_REASONS = new Set(["stripe_unavailable", "processor_unavailable", "anedot_ledger_missing"]);

/** A successful automatic store does not notify. The same unresolved issue keeps one title so it is not sent twice. */
export function reconciliationAlertCopy(input: { reason: string | null; exhausted?: boolean; reviewStatus?: string | null }): { title: string; body: string } | null {
  if (input.reviewStatus === "automatically_reconciled" || input.reviewStatus === "manually_reconciled" || input.reviewStatus === "test_transaction" || input.reviewStatus === "refunded" || input.reviewStatus === "reversed") return null;
  const reason = input.reason ?? "";
  let title = "Processor gift needs review";
  if (input.exhausted) title = "Processor reconciliation retries are exhausted";
  else if (reason === "payment_date_differs" || reason === "material_payment_date") title = "A date exception needs approval";
  else if (IDENTITY_REASONS.has(reason)) title = "A payment identity needs review";
  else if (reason === "stored_figures_differ") title = "A processor amount does not match the stored settlement";
  else if (CONNECTION_REASONS.has(reason)) title = "A processor connection failed";
  else if (reason === "dispute_open") title = "A processor dispute needs attention";
  else if (reason.includes("refund") || reason.includes("reversal")) title = "A refund or reversal needs attention";
  const detail = reason ? `Reason: ${reason.replaceAll("_", " ")}.` : "The processor figures are not ready to store.";
  return { title, body: `${detail} Open the exception in Processor Reconciliation.` };
}

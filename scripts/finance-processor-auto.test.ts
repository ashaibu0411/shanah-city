import assert from "node:assert/strict";
import { decideAutomaticSettlement, nextReconciliationDelayMs, reconciliationRetriesExhausted } from "../src/lib/finance-team/processor-auto";
import { stripeSettlementDraft } from "../src/lib/finance-team/processor-reconciliation";
import { interpretStripeSettlement } from "../src/lib/finance-team/processor-settlement";

function draft(overrides: Parameters<typeof stripeSettlementDraft>[0]) {
  return stripeSettlementDraft(overrides).line;
}

const verified = draft({
  givingRecordId: "gift-auto",
  givenOn: "2026-12-07",
  fund: "tithe",
  reference: "cs_live_auto",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: "txn_auto",
  facts: interpretStripeSettlement({
    contributionCents: 7500,
    chargeAmountCents: 7560,
    amountRefundedCents: 0,
    balanceAmountCents: 7560,
    balanceFeeCents: 60,
    balanceNetCents: 7500,
    balanceStatus: "available",
    recordedCoveredFeeCents: 60,
  }),
});
assert.equal(decideAutomaticSettlement(verified).store, true);
assert.equal(decideAutomaticSettlement(verified).status, "automatically_reconciled");

const testGift = draft({
  givingRecordId: "gift-test",
  givenOn: "2026-08-21",
  fund: "offering",
  reference: "cs_test_auto",
  hasReference: true,
  lookup: "not_found",
  chargeObserved: false,
  balanceTransactionId: null,
  testReference: true,
  facts: interpretStripeSettlement({
    contributionCents: 2500,
    chargeAmountCents: null,
    amountRefundedCents: null,
    balanceAmountCents: null,
    balanceFeeCents: null,
    balanceNetCents: null,
    balanceStatus: null,
    recordedCoveredFeeCents: null,
  }),
});
assert.equal(decideAutomaticSettlement(testGift).status, "test_transaction");
assert.equal(decideAutomaticSettlement(testGift).store, false);

const dated = draft({
  givingRecordId: "gift-date",
  givenOn: "2026-10-22",
  fund: "offering",
  reference: "cs_live_date",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: "txn_date",
  dateConflict: true,
  dateRule: "material",
  reasonOverride: "payment_date_differs",
  facts: interpretStripeSettlement({
    contributionCents: 7500,
    chargeAmountCents: 7560,
    amountRefundedCents: 0,
    balanceAmountCents: 7560,
    balanceFeeCents: 60,
    balanceNetCents: 7500,
    balanceStatus: "available",
    recordedCoveredFeeCents: 60,
  }),
});
assert.equal(decideAutomaticSettlement(dated).status, "requires_review");
assert.equal(decideAutomaticSettlement(dated).store, false);
assert.equal(decideAutomaticSettlement(dated).retry, false);

const waiting = draft({
  givingRecordId: "gift-wait",
  givenOn: "2026-12-07",
  fund: "offering",
  reference: "cs_live_wait",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: null,
  facts: interpretStripeSettlement({
    contributionCents: 1000,
    chargeAmountCents: 1000,
    amountRefundedCents: 0,
    balanceAmountCents: null,
    balanceFeeCents: null,
    balanceNetCents: null,
    balanceStatus: null,
    recordedCoveredFeeCents: null,
  }),
});
assert.equal(decideAutomaticSettlement(waiting).retry, true);
assert.equal(decideAutomaticSettlement(waiting).store, false);

const accepted = draft({
  givingRecordId: "gift-exception",
  givenOn: "2026-10-22",
  fund: "offering",
  reference: "cs_live_exception",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: "txn_exception",
  dateConflict: true,
  dateException: true,
  reasonOverride: "payment_date_differs",
  facts: interpretStripeSettlement({
    contributionCents: 7500,
    chargeAmountCents: 7560,
    amountRefundedCents: 0,
    balanceAmountCents: 7560,
    balanceFeeCents: 60,
    balanceNetCents: 7500,
    balanceStatus: "available",
    recordedCoveredFeeCents: 60,
  }),
});
assert.equal(accepted.verification, "full");
assert.equal(decideAutomaticSettlement(accepted).store, false);
assert.equal(decideAutomaticSettlement(accepted).status, "requires_review");

assert.equal(nextReconciliationDelayMs(1), 2 * 60_000);
assert.equal(nextReconciliationDelayMs(2), 10 * 60_000);
assert.equal(reconciliationRetriesExhausted(8), true);
assert.equal(reconciliationRetriesExhausted(7), false);

console.log("finance processor auto ok");

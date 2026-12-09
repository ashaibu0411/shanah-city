import assert from "node:assert/strict";
import fs from "node:fs";
import { interpretAnedotSettlement, interpretStripeSettlement } from "../src/lib/finance-team/processor-settlement";
import { createHash } from "node:crypto";
import { assessPaymentDate, resolveStripeGift } from "../src/lib/finance-team/processor-stripe-read";
import {
  anedotSettlementDraft,
  canonicalSettlement,
  knownSum,
  publicSettlementError,
  reconciliationStatus,
  sampleProcessorPreview,
  settlementApprovalError,
  SETTLEMENT_APPROVAL_PHRASE,
  preserveAuthorizedGivingCredit,
  settlementWritePlan,
  stripeSettlementDraft,
  summarizePreview,
} from "../src/lib/finance-team/processor-reconciliation";

const card224 = stripeSettlementDraft({
  givingRecordId: "gift-224-card",
  givenOn: "2026-12-07",
  fund: "tithe",
  reference: "cs_live_a0FcCIazvw224",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: null,
  facts: interpretStripeSettlement({
    contributionCents: 22400,
    chargeAmountCents: 22400,
    amountRefundedCents: 0,
    balanceAmountCents: null,
    balanceFeeCents: null,
    balanceNetCents: null,
    balanceStatus: null,
    recordedCoveredFeeCents: null,
  }),
});

assert.equal(card224.line.contributionCents, 22400);
assert.equal(card224.line.chargedCents, 22400);
assert.equal(card224.line.donorCoveredFeeCents, 0);
assert.equal(card224.line.processorFeeCents, null);
assert.equal(card224.line.churchAbsorbedFeeCents, null);
assert.equal(card224.line.netProceedsCents, null);
assert.equal(card224.line.adjustmentCents, null);
assert.equal(card224.line.bucket, "incomplete");
assert.equal(card224.line.willStore, false);
assert.equal(card224.line.processorBalance, "Not recorded");
assert.equal(card224.line.payout, "Not recorded");
assert.equal(card224.line.bankDeposit, "Not recorded");
assert.equal(card224.line.referenceTail, "w224");
assert.notEqual(card224.line.referenceTail, "cs_live_a0FcCIazvw224");

const noReference = stripeSettlementDraft({
  givingRecordId: "gift-no-reference",
  givenOn: "2026-12-01",
  fund: "tithe",
  reference: null,
  hasReference: false,
  lookup: "ok",
  chargeObserved: false,
  balanceTransactionId: null,
  facts: interpretStripeSettlement({
    contributionCents: 3000,
    chargeAmountCents: null,
    amountRefundedCents: null,
    balanceAmountCents: null,
    balanceFeeCents: null,
    balanceNetCents: null,
    balanceStatus: null,
    recordedCoveredFeeCents: null,
  }),
});
assert.equal(noReference.line.bucket, "unmatched");
assert.equal(noReference.line.refundCents, null);
assert.equal(noReference.line.processorFeeCents, null);
assert.equal(noReference.line.willStore, false);

const verified = stripeSettlementDraft({
  givingRecordId: "gift-verified",
  givenOn: "2026-12-02",
  fund: "tithe",
  reference: "cs_test_verified0001",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: "txn_verified0001",
  facts: interpretStripeSettlement({
    contributionCents: 3000,
    chargeAmountCents: 3024,
    amountRefundedCents: 0,
    balanceAmountCents: 3024,
    balanceFeeCents: 118,
    balanceNetCents: 2906,
    balanceStatus: "available",
    recordedCoveredFeeCents: 24,
  }),
});
assert.equal(verified.line.bucket, "matched");
assert.equal(verified.line.donorCoveredFeeCents, 24);
assert.equal(verified.line.churchAbsorbedFeeCents, 94);
assert.equal(verified.line.netProceedsCents, 2906);
assert.equal(verified.line.processorBalance, "Became available in Stripe");
assert.equal(verified.line.payout, "Not recorded");
assert.equal(verified.line.bankDeposit, "Not recorded");
assert.equal(verified.line.willStore, true);

const pending = stripeSettlementDraft({
  givingRecordId: "gift-pending",
  givenOn: "2026-12-02",
  fund: "offering",
  reference: "cs_test_pending0001",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: "txn_pending0001",
  facts: interpretStripeSettlement({
    contributionCents: 500,
    chargeAmountCents: 500,
    amountRefundedCents: 0,
    balanceAmountCents: 500,
    balanceFeeCents: 45,
    balanceNetCents: 455,
    balanceStatus: "pending",
    recordedCoveredFeeCents: null,
  }),
});
assert.equal(pending.line.processorBalance, "Pending in Stripe");
assert.equal(pending.line.bucket, "matched");

const anedot = anedotSettlementDraft({
  givingRecordId: "gift-anedot",
  givenOn: "2026-12-07",
  fund: "tithe",
  reference: "donation-anedot",
  originalContributionCents: 100,
  ledgerFound: true,
  settlementDate: null,
  facts: interpretAnedotSettlement({
    contributionCents: 100,
    grossCents: 134,
    netCents: 100,
    feeCents: 34,
    reversedCents: 0,
    lifecycle: "completed",
    settled: false,
  }),
});
assert.equal(anedot.line.contributionCents, 100);
assert.equal(anedot.line.processorFeeCents, 34);
assert.equal(anedot.line.netProceedsCents, null);
assert.equal(anedot.line.settlementDate, null);
assert.equal(anedot.line.bankDeposit, "Not recorded");
assert.equal(anedot.line.verification, "partial");
assert.equal(anedot.line.bucket, "incomplete");
assert.equal(anedot.line.willStore, true);
const anedotWithNet = anedotSettlementDraft({ ...{
  givingRecordId: "gift-anedot",
  givenOn: "2026-12-07",
  fund: "tithe",
  reference: "donation-anedot",
  originalContributionCents: 100,
  ledgerFound: true,
  settlementDate: null,
  ledgerNetCents: 100,
  facts: anedot.facts,
}});
assert.equal(anedotWithNet.line.netProceedsCents, 100);
assert.equal(anedotWithNet.line.verification, "full");
assert.equal(anedotWithNet.line.bucket, "matched");
assert.equal(anedotWithNet.line.payout, "Not recorded");
assert.equal(anedotWithNet.line.contributionCents, 100);

const voided = anedotSettlementDraft({
  givingRecordId: "gift-void",
  givenOn: "2026-12-07",
  fund: "offering",
  reference: "donation-void",
  originalContributionCents: 100,
  ledgerFound: true,
  settlementDate: null,
  facts: interpretAnedotSettlement({
    contributionCents: 100,
    grossCents: 100,
    netCents: -67,
    feeCents: -33,
    reversedCents: 100,
    lifecycle: "voided",
    settled: false,
  }),
});
assert.equal(voided.line.contributionCents, 100);
assert.equal(voided.line.processorFeeCents, 0);
assert.equal(voided.line.refundCents, 100);
assert.equal(voided.line.netProceedsCents, 0);
assert.equal(voided.line.bucket, "matched");
assert.equal(voided.line.willStore, true);
assert.equal(voided.line.settlementDate, null);

const summary = summarizePreview([card224.line, noReference.line, verified.line, anedot.line]);
assert.equal(summary.matched, 1);
assert.equal(summary.unmatched, 1);
assert.equal(summary.incomplete, 2);
assert.equal(summary.fullyVerified, 1);
assert.equal(summary.readyToStore, 1);
assert.equal(summary.partialReady, 1);
assert.equal(summary.processorFees.cents, 118);
assert.equal(summary.partialProcessorFees.cents, 34);
assert.equal(summary.bankDepositsConfirmed, null);
assert.equal(summary.payoutsMatched, 0);
assert.deepEqual(knownSum([null, null]), { cents: 0, recorded: 0, missing: 2 });

assert.equal(settlementApprovalError(false, SETTLEMENT_APPROVAL_PHRASE), "Reconciliation approval permission is required.");
assert.equal(settlementApprovalError(true, "approve"), "Review the preview, then type the approval phrase.");
assert.equal(settlementApprovalError(true, SETTLEMENT_APPROVAL_PHRASE), null);
assert.equal(publicSettlementError(new Error("Invalid key sk_live_secret")), "Stripe reconciliation preview failed.");

const first = settlementWritePlan([card224, verified, anedot], []);
assert.equal(first.skipped, 1);
assert.equal(first.writes.length, 2);
assert.equal(first.writes.every((row) => row.adjustmentCents === null), true);
const second = settlementWritePlan([card224, verified, anedot], first.writes);
assert.equal(second.writes.length, 0);
assert.equal(second.unchanged, 2);
assert.equal(second.skipped, 1);

const status = reconciliationStatus(
  [{ id: "a", source: "stripe" }, { id: "b", source: "stripe" }, { id: "c", source: "anedot" }],
  [{ givingRecordId: "a", processorFeeCents: 30, payoutStatus: "stripe_balance_available" }],
);
assert.deepEqual(status, { onlineGifts: 3, stripeGifts: 2, anedotGifts: 1, verifiedSettlements: 1, outstanding: 2 });
const withTest = reconciliationStatus(
  [{ id: "a", source: "stripe" }, { id: "test", source: "stripe", test: true }],
  [{ givingRecordId: "a", processorFeeCents: 30, payoutStatus: "stripe_balance_available" }],
);
assert.equal(withTest.outstanding, 0);
assert.equal(withTest.onlineGifts, 2);

const sample = sampleProcessorPreview();
assert.equal(sample.lines.some((line) => line.processorFeeCents == null), true);
assert.equal(sample.summary.bankDepositsConfirmed, null);

const server = fs.readFileSync(new URL("../src/lib/finance-team/processor-reconciliation-server.ts", import.meta.url), "utf8");
assert.equal(server.includes("givingRecord.update"), false);
assert.equal(server.includes("financeContribution"), false);
assert.equal(server.includes("sk_live"), false);
const route = fs.readFileSync(new URL("../src/app/api/finance/team/route.ts", import.meta.url), "utf8");
assert.equal(route.includes("body.processorFee"), false);
assert.equal(route.includes("body.chargedCents"), false);
assert.equal(route.includes("body.parts"), true);
assert.equal(route.includes("canonicalSettlement") === false, true);
const script = fs.readFileSync(new URL("./finance-stripe-settlement-dry-run.ts", import.meta.url), "utf8");
assert.equal(script.includes("Refusing to write."), true);
assert.equal(server.includes("payments.data.payment.payment_intent.latest_charge.balance_transaction"), false);
assert.equal(server.includes("data.payment.payment_intent"), true);
assert.equal(server.includes("latest_charge.balance_transaction"), true);

const tithe224 = stripeSettlementDraft({
  givingRecordId: "gift-224-verified",
  givenOn: "2026-12-07",
  fund: "tithe",
  reference: "cs_live_3smP",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: "txn_224",
  facts: interpretStripeSettlement({
    contributionCents: 22400,
    chargeAmountCents: 22400,
    amountRefundedCents: 0,
    balanceAmountCents: 22400,
    balanceFeeCents: 680,
    balanceNetCents: 21720,
    balanceStatus: "available",
    recordedCoveredFeeCents: null,
  }),
});
assert.equal(tithe224.line.contributionCents, 22400);
assert.equal(tithe224.line.processorFeeCents, 680);
assert.equal(tithe224.line.churchAbsorbedFeeCents, 680);
assert.equal(tithe224.line.netProceedsCents, 21720);
assert.notEqual(tithe224.line.netProceedsCents, tithe224.line.contributionCents);

const invoicePayment = resolveStripeGift({
  contributionCents: 25000,
  givenOn: "2026-11-13",
  reference: "in_live_subscription",
  lookup: "ok",
  invoice: {
    id: "in_live_subscription",
    status: "paid",
    currency: "usd",
    amount_paid: 25000,
    payments: [{
      status: "paid",
      amount_paid: 25000,
      is_default: true,
      invoice: "in_live_subscription",
      payment: { type: "payment_intent", payment_intent: { latest_charge: { id: "ch_this", amount: 25000, amount_refunded: 0, currency: "usd", created: 1763000000, balance_transaction: { id: "txn_this", fee: 755, net: 24245, status: "available", payout: "po_this" } } } },
    }, {
      status: "paid",
      amount_paid: 25000,
      invoice: "in_other",
      payment: { type: "payment_intent", payment_intent: { latest_charge: { id: "ch_other", amount: 25000, amount_refunded: 0, currency: "usd" } } },
    }],
  },
  payout: { id: "po_this", status: "paid", arrivalDate: "Nov 14, 2026" },
});
assert.equal(invoicePayment.chargeAmountCents, 25000);
assert.equal(invoicePayment.balanceFeeCents, 755);
assert.equal(invoicePayment.payoutId, "po_this");
assert.equal(invoicePayment.payoutDetail?.includes("Paid processor payout"), true);

const ambiguousInvoice = resolveStripeGift({
  contributionCents: 25000,
  givenOn: "2026-09-21",
  reference: "in_old",
  lookup: "ok",
  invoice: {
    id: "in_old",
    status: "paid",
    currency: "usd",
    amount_paid: 25000,
    payments: [
      { status: "paid", amount_paid: 25000, invoice: "in_old", payment: { payment_intent: { latest_charge: { id: "ch_a", amount: 25000, amount_refunded: 0, currency: "usd" } } } },
      { status: "paid", amount_paid: 25000, invoice: "in_old", payment: { payment_intent: { latest_charge: { id: "ch_b", amount: 25000, amount_refunded: 0, currency: "usd" } } } },
    ],
  },
});
assert.equal(ambiguousInvoice.reasonOverride, "multiple_payments");
assert.equal(ambiguousInvoice.chargeAmountCents, null);

const testSession = resolveStripeGift({
  contributionCents: 2500,
  givenOn: "2026-12-01",
  reference: "cs_test_25",
  lookup: "not_found",
  testReference: true,
});
assert.equal(testSession.reasonOverride, "stripe_test_reference");
assert.equal(testSession.testReference, true);

const subscriptionCheckout = resolveStripeGift({
  contributionCents: 25000,
  givenOn: "2026-09-21",
  reference: "cs_live_sub",
  lookup: "ok",
  session: { mode: "subscription", payment_status: "paid", invoiceId: null, payment_intent: { latest_charge: { id: "ch_wrong", amount: 25000, amount_refunded: 0, currency: "usd" } } },
});
assert.equal(subscriptionCheckout.chargeAmountCents, null);
assert.equal(subscriptionCheckout.reasonOverride, "subscription_invoice_missing");

assert.equal(createHash("sha256").update(canonicalSettlement(tithe224)).digest("hex").length, 64);

const oct22 = Math.floor(Date.parse("2026-10-22T18:00:00Z") / 1000);
const oneDenverDayLater = Math.floor(Date.parse("2026-10-23T07:00:00Z") / 1000);
const november = Math.floor(Date.parse("2026-11-09T06:00:00Z") / 1000);
assert.equal(assessPaymentDate("2026-10-22", { chargeCreated: oct22 }).rule, "same_day");
assert.equal(assessPaymentDate("2026-10-22", { chargeCreated: oneDenverDayLater }).rule, "timezone");
assert.equal(assessPaymentDate("2026-10-22", { chargeCreated: oneDenverDayLater }).conflict, false);
const confirmed = assessPaymentDate("2026-10-22", { confirmationCreated: oct22, chargeCreated: november });
assert.equal(confirmed.rule, "confirmation_delay");
assert.equal(confirmed.conflict, false);
assert.equal(confirmed.paymentDate > "2026-10-22", true);
const delayed = assessPaymentDate("2026-10-22", { sessionCreated: oct22, chargeCreated: november });
assert.equal(delayed.rule, "confirmation_delay");
assert.equal(delayed.conflict, false);
assert.equal(delayed.paymentDate > "2026-10-22", true);
const material = assessPaymentDate("2026-10-22", { sessionCreated: november, intentCreated: november, chargeCreated: november });
assert.equal(material.rule, "material");
assert.equal(material.conflict, true);

const datedGift = resolveStripeGift({
  contributionCents: 7500,
  givenOn: "2026-10-22",
  reference: "cs_live_2ZGX",
  lookup: "ok",
  session: {
    mode: "payment",
    payment_status: "paid",
    currency: "usd",
    created: oct22,
    payment_intent: { created: oct22, latest_charge: { id: "ch_75", amount: 7560, amount_refunded: 0, currency: "usd", created: oct22, balance_transaction: { id: "txn_75", fee: 60, net: 7500, status: "available", currency: "usd", created: november } } },
  },
  invoice: { id: "in_other", status: "paid", paidAt: november, amount_paid: 7560 },
});
assert.equal(datedGift.dateConflict, false);
assert.equal(datedGift.dateRule, "same_day");
assert.equal(datedGift.paymentDate, "2026-10-22");
assert.equal(datedGift.balanceDate > datedGift.paymentDate, true);

const testGift = stripeSettlementDraft({
  givingRecordId: "gift-test-25",
  givenOn: "2026-08-21",
  fund: "offering",
  reference: "cs_test_25offering",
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
assert.equal(testGift.line.bucket, "test");
assert.equal(testGift.line.classification, "test");
assert.equal(testGift.line.willStore, false);

const excess = stripeSettlementDraft({
  givingRecordId: "gift-excess",
  givenOn: "2026-12-02",
  fund: "offering",
  reference: "cs_live_excess",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: "txn_excess",
  facts: interpretStripeSettlement({
    contributionCents: 10000,
    chargeAmountCents: 10100,
    amountRefundedCents: 0,
    balanceAmountCents: 10100,
    balanceFeeCents: 50,
    balanceNetCents: 10050,
    balanceStatus: "available",
    recordedCoveredFeeCents: 100,
  }),
});
const feeSummary = summarizePreview([excess.line, testGift.line]);
assert.equal(feeSummary.processorFees.cents, 50);
assert.equal(feeSummary.donorFeeApplied.cents, 50);
assert.equal(feeSummary.churchAbsorbedFees.cents, 0);
assert.equal(feeSummary.excessDonorFeeCoverage.cents, 50);
assert.equal(feeSummary.donorFeeApplied.cents + feeSummary.churchAbsorbedFees.cents, feeSummary.processorFees.cents);
assert.equal(feeSummary.bridge.contributionCents, 10000);
assert.equal(feeSummary.bridge.additionalDonorPaidCents, 100);
assert.equal(feeSummary.bridge.expectedNetCents, 10050);
assert.equal(feeSummary.bridge.differenceCents, 0);
assert.equal(feeSummary.outstandingContributionCents, 0);
assert.equal(feeSummary.testContributionCents, 2500);
assert.equal(excess.line.contributionCents, 10000);

const accepted = stripeSettlementDraft({
  givingRecordId: "gift-date",
  givenOn: "2026-10-22",
  fund: "offering",
  reference: "cs_live_date",
  hasReference: true,
  lookup: "ok",
  chargeObserved: true,
  balanceTransactionId: "txn_date",
  dateConflict: true,
  dateException: true,
  reasonOverride: "payment_date_differs",
  paymentDate: "2026-11-09",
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
assert.equal(accepted.line.verification, "full");
assert.equal(accepted.line.dateRule, "exception");
assert.equal(accepted.line.reason, null);

const corrected = {
  givingRecordId: "give-2b8e",
  source: "anedot" as const,
  contributionCents: 100,
  chargedCents: 134,
  donorCoveredFeeCents: 34,
  processorFeeCents: 34,
  churchAbsorbedFeeCents: 0,
  refundCents: 0,
  adjustmentCents: null,
  netProceedsCents: 100,
  balanceStatus: null,
  payoutStatus: "not_confirmed" as const,
  balanceTransactionId: null,
  payoutId: null,
};
const restoredGross = preserveAuthorizedGivingCredit(corrected, { ...corrected, contributionCents: 134, donorCoveredFeeCents: 0, churchAbsorbedFeeCents: 34, netProceedsCents: 100 });
assert.equal(restoredGross.contributionCents, 100);
assert.equal(restoredGross.donorCoveredFeeCents, 34);
assert.equal(restoredGross.churchAbsorbedFeeCents, 0);
const payoutUpdate = preserveAuthorizedGivingCredit(corrected, { ...corrected, contributionCents: 134, payoutStatus: "paid", payoutId: "po_later" });
assert.equal(payoutUpdate.contributionCents, 100);
assert.equal(payoutUpdate.payoutStatus, "paid");
assert.equal(payoutUpdate.payoutId, "po_later");
const refunded = preserveAuthorizedGivingCredit(corrected, { ...corrected, contributionCents: 0, refundCents: 100, netProceedsCents: 0 });
assert.equal(refunded.contributionCents, 0);
assert.equal(refunded.refundCents, 100);

console.log("finance processor reconciliation ok");

import assert from "node:assert/strict";
import fs from "node:fs";
import { interpretAnedotSettlement, interpretStripeSettlement } from "../src/lib/finance-team/processor-settlement";
import {
  anedotSettlementDraft,
  knownSum,
  publicSettlementError,
  reconciliationStatus,
  sampleProcessorPreview,
  settlementApprovalError,
  SETTLEMENT_APPROVAL_PHRASE,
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
assert.equal(verified.line.processorBalance, "Available in Stripe");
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
assert.equal(anedot.line.bucket, "incomplete");
assert.equal(anedot.line.willStore, true);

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
assert.equal(summary.processorFees.missing > 0, true);
assert.equal(summary.bankDepositsConfirmed, null);
assert.equal(summary.payoutsMatched, 0);
assert.deepEqual(knownSum([null, null]), { cents: 0, recorded: 0, missing: 2 });

assert.equal(settlementApprovalError(false, SETTLEMENT_APPROVAL_PHRASE), "Only the Senior Pastor can store processor settlements.");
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
assert.equal(route.includes('applyProcessorSettlement(auth.actor, String(body.approval ?? ""))'), true);
const script = fs.readFileSync(new URL("./finance-stripe-settlement-dry-run.ts", import.meta.url), "utf8");
assert.equal(script.includes("Refusing to write."), true);

console.log("finance processor reconciliation ok");

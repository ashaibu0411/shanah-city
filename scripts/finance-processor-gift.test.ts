import assert from "node:assert/strict";
import { donorCoveredFeeCentsFromNotes, presentRecordedFees, splitProcessorGift } from "../src/lib/finance-team/processor-gift";
import { interpretAnedotSettlement, interpretStripeSettlement } from "../src/lib/finance-team/processor-settlement";
import { buildContributionReport } from "../src/lib/finance-team/reports";

const tithe = splitProcessorGift({
  amount: 1.34,
  effectiveAmount: 1.34,
  grossAmount: 1.34,
  netAmount: 1,
  feeAmount: 0.34,
  reversalStatus: "none",
});
assert.equal(tithe.contributionCents, 100);
assert.equal(tithe.coveredFeeCents, 34);
assert.equal(tithe.chargedCents, 134);
assert.equal(tithe.withheldFeeCents, 0);
assert.equal(tithe.netCents, 100);
assert.equal(tithe.status, "verified");

const withheldBuilding = splitProcessorGift({
  amount: 1,
  effectiveAmount: 1,
  grossAmount: 1,
  netAmount: 0.67,
  feeAmount: 0.33,
  reversalStatus: "none",
  intentAmount: 1,
});
assert.equal(withheldBuilding.contributionCents, 100);
assert.equal(withheldBuilding.withheldFeeCents, 33);
assert.equal(withheldBuilding.coveredFeeCents, 0);
assert.equal(withheldBuilding.netCents, 67);

const coveredTithe = splitProcessorGift({
  amount: 1,
  effectiveAmount: 1,
  grossAmount: 1.34,
  netAmount: 1,
  feeAmount: 0.34,
  reversalStatus: "none",
  intentAmount: 1,
});
assert.equal(coveredTithe.contributionCents, 100);
assert.equal(coveredTithe.coveredFeeCents, 34);
assert.equal(coveredTithe.withheldFeeCents, 0);

const withheldSettlement = interpretAnedotSettlement({
  contributionCents: 100,
  grossCents: 100,
  netCents: 67,
  feeCents: 33,
  reversedCents: 0,
  lifecycle: "completed",
  settled: false,
});
assert.equal(withheldSettlement.contributionCents, 100);
assert.equal(withheldSettlement.donorCoveredFeeCents, 0);
assert.equal(withheldSettlement.churchAbsorbedFeeCents, 33);
assert.equal(withheldSettlement.processorFeeCents, 33);
assert.equal(withheldSettlement.payoutStatus, "not_confirmed");

const voided = splitProcessorGift({
  amount: 1,
  effectiveAmount: 0,
  grossAmount: 1,
  netAmount: -0.67,
  feeAmount: -0.33,
  reversalStatus: "full",
});
assert.equal(voided.status, "reversed");
assert.equal(voided.contributionCents, 0);
assert.equal(voided.netCents, 0);
assert.equal(voided.refundCents, 100);
assert.equal(voided.coveredFeeCents, 0);
assert.equal(voided.withheldFeeCents, 0);

const report = buildContributionReport({
  start: "2026-12-07",
  end: "2026-12-07",
  gifts: [],
  batches: [],
  processors: [
    { givenOn: "2026-12-07", fundKey: "tithe", method: "anedot", grossCents: tithe.contributionCents + tithe.refundCents, feeCents: tithe.withheldFeeCents, coveredFeeCents: tithe.coveredFeeCents, refundCents: tithe.refundCents },
    { givenOn: "2026-12-07", fundKey: "offering", method: "anedot", grossCents: voided.contributionCents + voided.refundCents, feeCents: voided.withheldFeeCents, coveredFeeCents: voided.coveredFeeCents, refundCents: voided.refundCents },
  ],
});
assert.equal(report.byFund.tithe, 100);
assert.equal(report.byFund.offering, 0);
assert.equal(report.netCents, 100);
assert.equal(report.coveredFeeCents, 34);
assert.equal(report.refundCents, 100);

const card = splitProcessorGift({ amount: 25, effectiveAmount: null });
assert.equal(card.contributionCents, 2500);
assert.equal(card.coveredFeeCents, 0);

assert.equal(donorCoveredFeeCentsFromNotes("Donor added $0.24 to cover processing fees."), 24);
assert.equal(donorCoveredFeeCentsFromNotes("Donor added $1.06 to cover processing fees."), 106);
assert.equal(donorCoveredFeeCentsFromNotes("One-time online gift Guest checkout (unassigned)."), null);

const recurring = presentRecordedFees(splitProcessorGift({ amount: 30, effectiveAmount: null }), {
  notes: "Weekly recurring gift. Donor added $0.24 to cover processing fees.",
  source: "stripe",
});
assert.equal(recurring.contributionCents, 3000);
assert.equal(recurring.coveredFeeCents, 24);
assert.equal(recurring.chargedCents, 3024);
assert.equal(recurring.churchFeeKnown, false);

const guestCard = presentRecordedFees(splitProcessorGift({ amount: 224, effectiveAmount: null }), {
  notes: "One-time online gift Guest checkout (unassigned).",
  source: "stripe",
});
assert.equal(guestCard.contributionCents, 22400);
assert.equal(guestCard.chargedCents, 22400);
assert.equal(guestCard.coveredFeeCents, 0);
assert.equal(guestCard.churchFeeKnown, false);

const week = buildContributionReport({
  start: "2026-12-07",
  end: "2026-12-13",
  gifts: [],
  batches: [],
  processors: [
    { givenOn: "2026-12-07", fundKey: "tithe", method: "stripe", grossCents: 3000, feeCents: 0, coveredFeeCents: 24, churchFeeKnown: false, refundCents: 0 },
    { givenOn: "2026-12-07", fundKey: "offering", method: "anedot", grossCents: 100, feeCents: 0, coveredFeeCents: 0, churchFeeKnown: true, refundCents: 100 },
    { givenOn: "2026-12-07", fundKey: "tithe", method: "stripe", grossCents: 22400, feeCents: 0, coveredFeeCents: 0, churchFeeKnown: false, refundCents: 0 },
    { givenOn: "2026-12-07", fundKey: "tithe", method: "stripe", grossCents: 2500, feeCents: 0, coveredFeeCents: 106, churchFeeKnown: false, refundCents: 0 },
    { givenOn: "2026-12-07", fundKey: "tithe", method: "anedot", grossCents: 100, feeCents: 0, coveredFeeCents: 34, churchFeeKnown: true, refundCents: 0 },
  ],
});
assert.equal(week.grossCents, 28100);
assert.equal(week.refundCents, 100);
assert.equal(week.netCents, 28000);
assert.equal(week.byFund.tithe, 28000);
assert.equal(week.byFund.offering, 0);
assert.equal(week.coveredFeeCents, 164);
assert.equal(week.feeCents, 0);
assert.equal(week.churchFeesUnavailable, true);
assert.equal(week.churchPaidFeeCents, null);
assert.equal(week.bankSettlementCents, null);
assert.equal(week.netCents, 28000);

const card224 = interpretStripeSettlement({
  contributionCents: 22400,
  chargeAmountCents: 22400,
  amountRefundedCents: 0,
  balanceAmountCents: 22400,
  balanceFeeCents: 680,
  balanceNetCents: 21720,
  balanceStatus: "available",
  recordedCoveredFeeCents: null,
});
assert.equal(card224.donorCoveredFeeCents, 0);
assert.equal(card224.processorFeeCents, 680);
assert.equal(card224.churchAbsorbedFeeCents, 680);
assert.equal(card224.netProceedsCents, 21720);
assert.equal(card224.contributionCents, 22400);
assert.equal(card224.payoutStatus, "stripe_balance_available");

const missingFee = interpretStripeSettlement({
  contributionCents: 22400,
  chargeAmountCents: 22400,
  amountRefundedCents: 0,
  balanceAmountCents: null,
  balanceFeeCents: null,
  balanceNetCents: null,
  balanceStatus: null,
  recordedCoveredFeeCents: null,
});
assert.equal(missingFee.processorFeeCents, null);
assert.equal(missingFee.churchAbsorbedFeeCents, null);
assert.equal(missingFee.netProceedsCents, null);
assert.equal(missingFee.complete, false);

const covered = interpretStripeSettlement({
  contributionCents: 3000,
  chargeAmountCents: 3024,
  amountRefundedCents: 0,
  balanceAmountCents: 3024,
  balanceFeeCents: 118,
  balanceNetCents: 2906,
  balanceStatus: "available",
  recordedCoveredFeeCents: 24,
});
assert.equal(covered.donorCoveredFeeCents, 24);
assert.equal(covered.churchAbsorbedFeeCents, 94);
assert.equal(covered.contributionCents, 3000);

const anedot = interpretAnedotSettlement({
  contributionCents: 100,
  grossCents: 134,
  netCents: 100,
  feeCents: 34,
  reversedCents: 0,
  lifecycle: "completed",
  settled: false,
});
assert.equal(anedot.churchAbsorbedFeeCents, 0);
assert.equal(anedot.processorFeeCents, 34);
assert.equal(anedot.netProceedsCents, null);
assert.equal(anedot.payoutStatus, "not_confirmed");

console.log("finance processor gift tests passed");

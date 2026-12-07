import assert from "node:assert/strict";
import { splitProcessorGift } from "../src/lib/finance-team/processor-gift";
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

console.log("finance processor gift tests passed");

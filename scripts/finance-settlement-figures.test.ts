import assert from "node:assert/strict";
import { presentRecordedTotal } from "../src/lib/finance-team/money";
import { reconciliationAlertCopy } from "../src/lib/finance-team/processor-auto";
import { denverClock, previousCompletedDenverWeek } from "../src/lib/finance-team/processor-weekly-summary";
import { buildContributionReport } from "../src/lib/finance-team/reports";
import { figuresFromSettlement } from "../src/lib/finance-team/settlement-figures";

const covered = figuresFromSettlement({
  contributionCents: 10000,
  donorCoveredFeeCents: 134,
  processorFeeCents: 34,
  churchAbsorbedFeeCents: 0,
  refundCents: 0,
  adjustmentCents: null,
  netProceedsCents: 10100,
});
assert.equal(covered.donorFeeAppliedCents, 34);
assert.equal(covered.excessDonorFeeCoverageCents, 100);
assert.equal((covered.donorFeeAppliedCents ?? 0) + (covered.churchAbsorbedFeeCents ?? 0), 34);
assert.equal(covered.contributionCents + (covered.additionalDonorPaidCents ?? 0) - (covered.processorFeeCents ?? 0), 10100);
assert.equal(covered.adjustmentCents, null);
assert.equal(covered.bankDepositCents, null);

const absorbed = figuresFromSettlement({
  contributionCents: 22400,
  donorCoveredFeeCents: 0,
  processorFeeCents: 680,
  churchAbsorbedFeeCents: 680,
  refundCents: 0,
  netProceedsCents: 21720,
});
assert.equal(absorbed.contributionCents, 22400);
assert.equal(absorbed.donorFeeAppliedCents, 0);
assert.equal(absorbed.excessDonorFeeCoverageCents, 0);
assert.equal(absorbed.netProcessorProceedsCents, 21720);

const report = buildContributionReport({
  start: "2026-01-01",
  end: "2026-12-31",
  gifts: [],
  batches: [],
  processors: [
    {
      givenOn: "2026-10-22",
      fundKey: "offering",
      method: "stripe",
      grossCents: 305700,
      feeCents: 0,
      processorFeeCents: 4799,
      additionalDonorPaidCents: 4146,
      donorFeeAppliedCents: 3002,
      churchAbsorbedFeeCents: 1797,
      excessDonorFeeCoverageCents: 1144,
      netProceedsCents: 304947,
      adjustmentCents: null,
      refundCents: 100,
    },
    {
      givenOn: "2026-08-21",
      fundKey: "offering",
      method: "stripe",
      grossCents: 2500,
      feeCents: 0,
      processorFeeCents: null,
      additionalDonorPaidCents: null,
      churchAbsorbedFeeCents: null,
      netProceedsCents: null,
      adjustmentCents: null,
      refundCents: 0,
    },
  ],
});

assert.equal(report.grossCents, 308200);
assert.equal(report.netCents, 308100);
assert.equal(report.feeCents, 4799);
assert.equal(report.processorFeesUnrecorded, 1);
assert.equal(report.netProcessorProceedsCents, 304947);
assert.equal(report.excessDonorFeeCoverageCents, 1144);
assert.equal(report.churchPaidFeeCents, 1797);
assert.equal(presentRecordedTotal(report.feeCents, report.processorFeesUnrecorded), "$47.99 · 1 not recorded");
assert.notEqual(report.netCents, report.netProcessorProceedsCents);

assert.equal(reconciliationAlertCopy({ reason: null, reviewStatus: "automatically_reconciled" }), null);
assert.equal(reconciliationAlertCopy({ reason: "dispute_open", reviewStatus: "requires_review" })?.title, "A processor dispute needs attention");
assert.match(reconciliationAlertCopy({ reason: "processor_unavailable", exhausted: true })?.title ?? "", /retries are exhausted/);

const mondayMorning = new Date("2026-12-07T15:00:00Z");
assert.deepEqual(previousCompletedDenverWeek(mondayMorning), { startMonday: "2026-11-30", endSunday: "2026-12-06" });
assert.deepEqual(denverClock(mondayMorning), { weekday: 1, hour: 8 });

console.log("finance settlement figures ok");

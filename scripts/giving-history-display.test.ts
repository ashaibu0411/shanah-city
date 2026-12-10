import assert from "node:assert/strict";
import { annualVerifiedTotal, formatGivingDate, givingPaymentLabel, givingStatusLabel } from "../src/components/give/giving-display";
import type { GivingRecord } from "../src/lib/giving-types";

function gift(partial: Partial<GivingRecord>): GivingRecord {
  return {
    id: "g1",
    donorName: "Member",
    amount: 25,
    currency: "usd",
    fund: "tithe",
    method: "stripe",
    givenOn: "2026-03-15",
    recordedBy: "system",
    recordedByName: "System",
    createdAt: "2026-03-15T00:00:00.000Z",
    updatedAt: "2026-03-15T00:00:00.000Z",
    ...partial,
  };
}

const records = [
  gift({ id: "a", effectiveAmount: 20, source: "stripe", givenOn: "2026-01-02" }),
  gift({ id: "b", effectiveAmount: 0, anedotReversalStatus: "full", source: "anedot", method: "anedot", givenOn: "2026-02-02" }),
  gift({ id: "c", amount: 10, givenOn: "2025-12-01", method: "cash", source: "manual" }),
];

assert.equal(annualVerifiedTotal(records, "2026"), 20);
assert.equal(formatGivingDate("2026-03-15"), "Mar 15, 2026");
assert.equal(givingPaymentLabel(records[0]!), "Stripe");
assert.equal(givingPaymentLabel(records[1]!), "Anedot");
assert.equal(givingPaymentLabel(records[2]!), "Cash");
assert.equal(givingStatusLabel(records[1]!), "Reversed");
assert.equal(givingStatusLabel(records[0]!), "Verified");

console.log("giving history display checks passed");

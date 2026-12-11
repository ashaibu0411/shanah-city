import assert from "node:assert/strict";
import fs from "node:fs";
import { anedotGiftMutationForEvent } from "../src/lib/anedot-lifecycle";
import {
  contributionMarks,
  contributionStage,
  donationAlreadyAllocated,
  knownImport,
  matchAllocation,
  parseAnedotPayoutCsv,
  parseBankCsv,
  parseDonationLinkCsv,
  safeBankLabel,
  summarizePayoutDashboard,
} from "../src/lib/finance-team/payout-bank";

const payoutCsv = [
  "Payout ID,Date,Bank,Status,Type,Amount",
  "po_100,2026-12-11,First Bank (******1234),Sent,Net revenue,2.00",
  "po_100,2026-12-11,First Bank (******1234),Sent,Net revenue,2.00",
  "po_fee,2026-12-11,First Bank (******1234),Sent,Anedot fees,-0.68",
  "po_bad,2026-12-11,First Bank (******12345678),Sent,Net revenue,1.00",
].join("\n");

const payouts = parseAnedotPayoutCsv(payoutCsv);
assert.equal(payouts.accepted.length, 2);
assert.equal(payouts.duplicates.length, 1);
assert.equal(payouts.invalid.length, 1);
assert.equal(payouts.invalid[0].reason, "The bank column includes more than the last four digits.");
assert.equal(payouts.accepted[0].amountCents, 200);
assert.equal(payouts.accepted[0].bankLabel, "First Bank (******1234)");
assert.equal(payouts.accepted[1].payoutType, "anedot_fees");
assert.equal(payouts.accepted[1].direction, "debit");

const again = knownImport(payouts, new Set(["anedot:po_100:net_revenue"]), (row) => `${row.processor}:${row.payoutKey}:${row.payoutType}`);
assert.equal(again.accepted.length, 1);
assert.equal(again.duplicates.some((row) => row.payoutKey === "po_100"), true);

const links = parseDonationLinkCsv([
  "Donation ID,Payout ID,Gross,Donor fee,Processor fee,Refund,Adjustment,Net",
  "gift-a,po_100,1.34,0.34,0.34,0,0,1.00",
  "gift-b,po_100,1.34,0.34,0.34,1.00,-0.10,0.00",
  "gift-a,po_100,1.34,0.34,0.34,0,0,1.00",
  "missing-donor,po_100,1.00,0,0,0,0,1.00",
].join("\n"));
assert.equal(links.accepted.length, 3);
assert.equal(links.duplicates.length, 1);
assert.equal(links.accepted[0].processorFeeCents, 34);
assert.equal(links.accepted[1].refundCents, 100);
assert.equal(links.accepted[1].adjustmentCents, -10);
const held = donationAlreadyAllocated(new Set(["gift-a"]), links.accepted);
assert.deepEqual(held.map((row) => row.donationId), ["gift-a"]);

const deposits = parseBankCsv([
  "Date,Amount,Reference,Description",
  "2026-12-12,1.32,ACH 8841,Anedot",
  "2026-12-12,0.68,ACH 8842,Second deposit",
  "2026-12-12,1.32,ACH 8841,Anedot",
].join("\n"));
assert.equal(deposits.accepted.length, 2);
assert.equal(deposits.duplicates.length, 1);

const combined = matchAllocation({
  payoutAmountCents: 200,
  payoutAllocatedCents: 0,
  depositAmountCents: 200,
  depositAllocatedCents: 132,
  amountCents: 68,
  duplicatePair: false,
});
assert.equal(combined.ok, true);
const tooMuch = matchAllocation({
  payoutAmountCents: 200,
  payoutAllocatedCents: 132,
  depositAmountCents: 200,
  depositAllocatedCents: 0,
  amountCents: 100,
  duplicatePair: false,
});
assert.equal(tooMuch.ok, false);
const splitSecond = matchAllocation({
  payoutAmountCents: 200,
  payoutAllocatedCents: 132,
  depositAmountCents: 68,
  depositAllocatedCents: 0,
  amountCents: 68,
  duplicatePair: false,
});
assert.equal(splitSecond.ok, true);

const offering = {
  settled: false,
  payoutStatus: null,
  payoutAmountCents: 0,
  allocatedCents: 0,
  openDiscrepancy: false,
};
assert.equal(contributionStage(offering), "awaiting_settlement");
assert.equal(contributionMarks(offering).includes("bank_reconciled"), false);
const settled = { ...offering, settled: true };
assert.equal(contributionStage(settled), "awaiting_payout");
assert.equal(contributionMarks(settled).includes("settled_transaction"), true);
assert.equal(contributionMarks(settled).includes("bank_reconciled"), false);
const sent = { ...settled, payoutStatus: "sent" as const, payoutAmountCents: 100, allocatedCents: 0 };
assert.equal(contributionStage(sent), "awaiting_bank");
const reconciled = { ...sent, allocatedCents: 100 };
assert.equal(contributionStage(reconciled), "bank_reconciled");
assert.equal(contributionMarks(reconciled).includes("payout_recorded"), true);

const dashboard = summarizePayoutDashboard({
  gifts: [offering, settled].map((gift) => ({ ...gift, contributionCents: 100 })),
  payouts: [
    { status: "sent", amountCents: 100, allocatedCents: 0, lineFeeCents: 34, batchFeeCents: 0 },
    { status: "returned", amountCents: 50, allocatedCents: 0, lineFeeCents: 0, batchFeeCents: 0 },
  ],
  deposits: [
    { amountCents: 100, allocatedCents: 100, openDiscrepancy: false },
    { amountCents: 40, allocatedCents: 0, openDiscrepancy: true },
  ],
  refundCents: 100,
});
assert.equal(dashboard.awaitingSettlementCents, 100);
assert.equal(dashboard.settledAwaitingPayoutCents, 100);
assert.equal(dashboard.payoutsAwaitingBankCents, 100);
assert.equal(dashboard.reconciledBankCents, 100);
assert.equal(dashboard.discrepancyCount, 2);
assert.equal(dashboard.processorFeeCents, 34);
assert.equal(dashboard.refundCents, 100);
const feesOnce = summarizePayoutDashboard({
  gifts: [],
  payouts: [
    { status: "sent", amountCents: 200, allocatedCents: 200, lineFeeCents: 68, batchFeeCents: 0 },
    { status: "sent", amountCents: -68, allocatedCents: 0, lineFeeCents: 0, batchFeeCents: 68 },
  ],
  deposits: [],
  refundCents: 0,
});
assert.equal(feesOnce.processorFeeCents, 68);

const settlement = anedotGiftMutationForEvent({
  eventType: "donation_settled",
  paymentSource: "credit_card",
  grossAmount: 1.34,
  netAmount: 1,
  contributionAmount: 1,
  existingGivingRecordId: "give-1797008032387-gnr0cz",
  existingEffectiveAmount: 1,
});
assert.equal(settlement.kind, "confirm_settlement");
const completedAgain = anedotGiftMutationForEvent({
  eventType: "donation_completed",
  paymentSource: "credit_card",
  grossAmount: 1.34,
  netAmount: 1,
  contributionAmount: 1,
  existingGivingRecordId: "give-1797008032387-gnr0cz",
  existingEffectiveAmount: 1,
});
assert.equal(completedAgain.kind, "none");

assert.equal(safeBankLabel("Operating (******9876)").ok, true);
const server = fs.readFileSync(new URL("../src/lib/finance-team/payout-bank-server.ts", import.meta.url), "utf8");
assert.equal(server.includes("givingRecord.update"), false);
assert.equal(server.includes("givingRecord.create"), false);
const upperRoom = fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8");
assert.equal(upperRoom.includes("\"5,20,35,50 8,9 12 12 *\""), true);

console.log("payout-bank tests passed");

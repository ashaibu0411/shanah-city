import assert from "node:assert/strict";
import { buildGroupProgress, projectGroupProgress, canReadGroupProgress } from "../src/lib/covenant-partners/group-progress";
import { buildContributionReport } from "../src/lib/finance-team/reports";
import { reconcileBatch } from "../src/lib/finance-team/reconciliation";
import { allowsFinanceAction } from "../src/lib/finance-team/roles";
import {
  allocationDecision,
  isValidCovenantCommitmentCents,
  parseCovenantCommitmentCents,
  appreciationKind,
  eligibleTitheCents,
  normalizeOfflineMethod,
  offlineIncomeRule,
  approvedTemplateBody,
  canAutoAllocate,
  classifyCovenantGift,
  enrollmentMonthStart,
  canChooseAllocationMonth,
  commitmentOn,
  csvCell,
  duplicateActivePartnership,
  pendingCovenantGroupMembers,
  commitmentLabel,
  financeSummaryDue,
  fulfillmentOf,
  inQuietHours,
  messageOmitsAmount,
  monthBounds,
  partnerCreditCents,
  receivedCents,
  remainingCents,
  renderedPlaceholderError,
  renderTemplate,
  unresolvedPlaceholder,
  scheduledKind,
  shouldRetryDelivery,
  shouldSendReminder,
  summarizeMonth,
  templateLanguageError,
} from "../src/lib/covenant-partners/logic";
import { pushBody, templateFor } from "../src/lib/covenant-partners/templates";

// New/future commitments have a floor; individual gifts and historical commitments are unchanged.
for (const cents of [NaN, Infinity, 0, 10000, 24999, 25000.5, 10000001]) {
  assert.equal(isValidCovenantCommitmentCents(cents), false);
}
for (const cents of [25000, 25001, 50000, 100000, 10000000]) {
  assert.equal(isValidCovenantCommitmentCents(cents), true);
}
for (const amount of ["", "249.99", "249.999", "250.001", "-250", "2.5e2", "Infinity", "100000.01"]) {
  assert.equal(parseCovenantCommitmentCents(amount), null);
}
assert.equal(parseCovenantCommitmentCents("250"), 25000);
assert.equal(parseCovenantCommitmentCents("250.01"), 25001);
assert.equal(parseCovenantCommitmentCents("500.00"), 50000);
assert.equal(commitmentOn([{ amountCents: 10000, effectiveOn: "2026-01-01" }], "2026-12-31"), 10000);

const december = [
  { periodKey: "2026-12", amountCents: 10000, status: "applied" as const },
  { periodKey: "2026-12", amountCents: 15000, status: "applied" as const },
];
assert.equal(receivedCents(december, "2026-12"), 25000);
assert.equal(remainingCents(25000, 25000, "active"), 0);
assert.equal(fulfillmentOf(25000, 25000, "active"), "fulfilled");
assert.equal(receivedCents(december, "2027-01"), 0);

const partials = summarizeMonth([
  { status: "active", commitmentCents: 25000, receivedCents: 25000, followUp: false },
  { status: "active", commitmentCents: 25000, receivedCents: 10000, followUp: false },
  { status: "active", commitmentCents: 25000, receivedCents: 0, followUp: true },
  { status: "paused", commitmentCents: 25000, receivedCents: 0, followUp: false },
]);
assert.equal(partials.expectedCents, 75000);
assert.equal(partials.actualCents, 35000);
assert.equal(partials.remainingCents, 40000);
assert.equal(partials.fulfilled, 1);
assert.equal(partials.partial, 1);
assert.equal(partials.pending, 1);
assert.equal(partials.paused, 1);
assert.equal(partials.fulfillmentPercent, 46.7);

assert.equal(appreciationKind(0, 10000, 25000), "partial");
assert.equal(appreciationKind(10000, 25000, 25000), "fulfilled");
assert.equal(appreciationKind(0, 25000, 25000), "fulfilled");
assert.equal(appreciationKind(25000, 30000, 25000), null);
assert.equal(partnerCreditCents({ amount: 40, verified: false }), 0);
assert.equal(partnerCreditCents({ amount: 100, effectiveAmount: 50, verified: true }), 5000);
assert.equal(partnerCreditCents({ amount: 100, amountCents: 10000, effectiveAmount: 100, verified: true }), 10000);

assert.equal(commitmentOn([{ amountCents: 25000, effectiveOn: "2026-01-01" }, { amountCents: 30000, effectiveOn: "2026-06-15" }], "2026-05-31"), 25000);
assert.equal(commitmentOn([{ amountCents: 25000, effectiveOn: "2026-01-01" }, { amountCents: 30000, effectiveOn: "2026-06-15" }], "2026-06-30"), 30000);

assert.equal(canAutoAllocate({ partnerStatus: "active", donorUserId: "u", partnerUserId: "u", fund: "tithe", verified: true, creditCents: 25000, alreadyAllocated: false }).ok, true);
assert.equal(canAutoAllocate({ partnerStatus: "active", donorUserId: "u", partnerUserId: "u", fund: "covenant_seed", verified: true, creditCents: 10000, alreadyAllocated: false }).ok, true);
assert.equal(canAutoAllocate({ partnerStatus: "active", donorUserId: "u", partnerUserId: "u", fund: "offering", verified: true, creditCents: 25000, alreadyAllocated: false }).reason, "not_tithe");
assert.equal(canAutoAllocate({ partnerStatus: "active", donorUserId: "u", partnerUserId: "u", fund: "building", verified: true, creditCents: 25000, alreadyAllocated: false }).reason, "not_tithe");
assert.equal(canAutoAllocate({ partnerStatus: "active", donorUserId: null, partnerUserId: "u", fund: "tithe", verified: true, creditCents: 25000, alreadyAllocated: false }).reason, "not_linked");
assert.equal(canAutoAllocate({ partnerStatus: "active", donorUserId: "u", partnerUserId: "u", fund: "tithe", verified: true, creditCents: 25000, alreadyAllocated: true }).reason, "already_allocated");
assert.equal(canChooseAllocationMonth({ giftPeriod: "2026-12", requestedPeriod: "2027-01", canChooseMonth: false }).ok, false);
assert.equal(duplicateActivePartnership([{ userId: "u", email: "a@example.com", status: "active" }], { userId: "u", email: null }), true);
assert.equal(duplicateActivePartnership([{ userId: "u", email: "a@example.com", status: "ended" }], { userId: "u", email: null }), false);

const baseReminder = { kind: "gentle" as const, status: "active" as const, fulfilled: false, remindersPaused: false, automationEnabled: true, channelAllowed: true, unresolvedReport: false, alreadySent: false, cooldown: false, quietHours: false, reversalReview: false };
assert.equal(shouldSendReminder(baseReminder).send, true);
assert.equal(shouldSendReminder({ ...baseReminder, automationEnabled: false }).reason, "automation_off");
assert.equal(shouldSendReminder({ ...baseReminder, fulfilled: true }).reason, "fulfilled");
assert.equal(shouldSendReminder({ ...baseReminder, alreadySent: true }).reason, "already_sent");
assert.equal(shouldSendReminder({ ...baseReminder, unresolvedReport: true }).reason, "unresolved_report");
assert.equal(shouldSendReminder({ ...baseReminder, reversalReview: true }).reason, "reversal_review");
assert.equal(shouldSendReminder({ ...baseReminder, quietHours: true }).reason, "quiet_hours");
assert.equal(shouldSendReminder({ ...baseReminder, kind: "month_open", fulfilled: true }).send, true);
assert.equal(shouldRetryDelivery("failed", 2), true);
assert.equal(shouldRetryDelivery("failed", 3), false);
assert.equal(inQuietHours(22), true);
assert.equal(inQuietHours(10), false);
assert.equal(scheduledKind({ day: 1, month: 12, periodKey: "2026-12" }, 5), "month_open");
assert.equal(scheduledKind({ day: 15, month: 12, periodKey: "2026-12" }, 5), "gentle");
assert.equal(scheduledKind({ day: 25, month: 12, periodKey: "2026-12" }, 5), "month_end");
assert.equal(scheduledKind({ day: 5, month: 12, periodKey: "2026-12" }, 5), "preferred");
assert.equal(scheduledKind({ day: monthBounds("2026-12").last, month: 12, periodKey: "2026-12" }, 5), null);
assert.equal(financeSummaryDue({ day: 1, hour: 9 }), true);
assert.equal(financeSummaryDue({ day: 1, hour: 8 }), false);
assert.equal(commitmentLabel({ status: "active", received: 25000, commitment: 25000, started: true, monthClosed: false }), "Fulfilled");
assert.equal(commitmentLabel({ status: "active", received: 10000, commitment: 25000, started: true, monthClosed: true }), "Month closed — partially fulfilled");
assert.equal(unresolvedPlaceholder("Hello [Blessing Code]") !== null, true);
assert.equal(unresolvedPlaceholder("Hello [First Name]"), null);
assert.equal(renderedPlaceholderError(renderTemplate("Hi [First Name]", { firstName: "Ada", month: "December 2026", signature: "Apostle Zaq Nombre" })), null);

assert.equal(renderTemplate(templateFor("fulfilled"), { firstName: "Ada", month: "December 2026" }).includes("Ada"), true);
assert.equal(renderTemplate(templateFor("fulfilled"), { firstName: "Ada", month: "December 2026" }).includes("December 2026"), true);
assert.equal(templateLanguageError("God will not bless you if you wait"), "Use language that thanks and encourages. Do not threaten or suggest a gift purchases a blessing.");
assert.equal(approvedTemplateBody({ body: "Approved copy", draftBody: "Draft copy", approved: false }, "fallback"), "Approved copy");
assert.equal(messageOmitsAmount(pushBody("gentle")), true);
assert.equal(csvCell("=HYPERLINK()").startsWith("\"'"), true);

const report = buildContributionReport({
  start: "2026-12-01",
  end: "2026-12-31",
  gifts: [{ id: "gift", givenOn: "2026-12-18", method: "cash", fundKey: "tithe", amountCents: 25000, donorKind: "member", status: "verified" }],
  batches: [],
  processors: [],
});
assert.equal(report.grossCents, 25000);
assert.equal(report.grossCents + receivedCents(december, "2026-12") === 50000, true);
assert.equal(report.grossCents, 25000);

assert.equal(allowsFinanceAction({ roles: ["viewer"], isAdmin: false, action: "covenant_read" }), true);
assert.equal(allowsFinanceAction({ roles: ["viewer"], isAdmin: false, action: "covenant_manage" }), false);
assert.equal(allowsFinanceAction({ roles: ["entry"], isAdmin: false, action: "covenant_allocate" }), true);
assert.equal(allowsFinanceAction({ roles: ["entry"], isAdmin: false, action: "covenant_message" }), false);
assert.equal(allowsFinanceAction({ roles: ["director"], isAdmin: false, action: "covenant_manage" }), true);
assert.equal(normalizeOfflineMethod("Cash App"), "cashapp");
assert.equal(normalizeOfflineMethod("bank transfer"), "bank");
assert.equal(normalizeOfflineMethod("cheque"), "check");
assert.equal(eligibleTitheCents([{ fundKey: "tithe", amountCents: 10000 }, { fundKey: "building", amountCents: 5000 }], true), 10000);
assert.equal(eligibleTitheCents([{ fundKey: "covenant_seed", amountCents: 5000 }, { fundKey: "offering", amountCents: 5000 }], true), 5000);
assert.equal(eligibleTitheCents([{ fundKey: "tithe", amountCents: 10000 }], false), 0);
assert.equal(offlineIncomeRule(true), "classify");
assert.equal(offlineIncomeRule(false), "record");
const mixed = receivedCents([
  { periodKey: "2026-12", amountCents: 10000, status: "applied" },
  { periodKey: "2026-12", amountCents: 5000, status: "applied" },
  { periodKey: "2026-12", amountCents: 7500, status: "applied" },
  { periodKey: "2026-12", amountCents: 2500, status: "applied" },
], "2026-12");
assert.equal(mixed, 25000);
assert.equal(remainingCents(mixed, 25000, "active"), 0);
assert.equal(fulfillmentOf(mixed, 25000, "active"), "fulfilled");
assert.equal(receivedCents([{ periodKey: "2026-12", amountCents: 25000, status: "void" }], "2026-12"), 0);
assert.equal(allocationDecision({ giftPeriod: "2026-11", requestedPeriod: "2026-11", currentPeriod: "2026-12", canChooseMonth: true, reason: "" }).ok, false);
const historical = allocationDecision({ giftPeriod: "2026-11", requestedPeriod: "2026-11", currentPeriod: "2026-12", canChooseMonth: true, reason: "Prior tithe" });
assert.equal(historical.ok, true);
if (historical.ok) assert.equal(historical.appreciate, false);
const currentMonth = allocationDecision({ giftPeriod: "2026-12", requestedPeriod: "2026-12", currentPeriod: "2026-12", canChooseMonth: false, reason: "" });
assert.equal(currentMonth.ok, true);
if (currentMonth.ok) assert.equal(currentMonth.appreciate, true);
assert.equal(appreciationKind(25000, 30000, 25000), null);
const countedCash = reconcileBatch(
  [{ fundKey: "tithe", method: "cash", amountCents: 25000 }],
  [{ id: "cash", method: "cash", fundKey: "tithe", amountCents: 7500, status: "verified" }],
);
assert.equal(countedCash.incomeCents, 25000);
assert.equal(countedCash.namedCents, 7500);
assert.equal(allowsFinanceAction({ roles: ["counter"], isAdmin: false, action: "covenant_allocate" }), false);
assert.equal(allowsFinanceAction({ roles: ["counter"], isAdmin: false, action: "covenant_read" }), false);
assert.equal(allowsFinanceAction({ roles: ["entry"], isAdmin: false, action: "covenant_manage" }), false);
assert.equal(remainingCents(10000, 25000, "paused"), 0);
assert.equal(enrollmentMonthStart("2026-12-07"), "2026-12-01");
const sameMonthTithe = classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "member", emailMatch: true, fund: "tithe", verified: true, reversed: false, creditCents: 25000, givenOn: "2026-12-02", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false });
assert.equal(sameMonthTithe.disposition, "eligible");
const beforeEnrollmentStillCounts = classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "member", emailMatch: true, fund: "tithe", verified: true, reversed: false, creditCents: 25000, givenOn: "2026-12-02", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false });
assert.equal(beforeEnrollmentStillCounts.reason, "matched");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "member", emailMatch: true, fund: "tithe", verified: true, reversed: false, creditCents: 25000, givenOn: "2026-11-13", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false }).reason, "earlier_month");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "other", emailMatch: false, fund: "tithe", verified: true, reversed: false, creditCents: 25000, givenOn: "2026-12-02", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false }).reason, "other_member");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "member", emailMatch: true, fund: "building", verified: true, reversed: false, creditCents: 100, givenOn: "2026-12-08", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false }).reason, "not_tithe");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "member", emailMatch: true, fund: "covenant_seed", verified: true, reversed: false, creditCents: 10000, givenOn: "2026-12-08", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false }).disposition, "eligible");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "member", emailMatch: true, fund: "covenant_seed", verified: true, reversed: false, creditCents: 10000, givenOn: "2026-12-08", periodKey: "2026-12", alreadyAllocated: true, excludedTest: false }).disposition, "allocated");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: null, donorUserId: null, emailMatch: false, fund: "covenant_seed", verified: true, reversed: false, creditCents: 10000, givenOn: "2026-12-08", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false }).reason, "not_linked");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: null, emailMatch: true, fund: "tithe", verified: true, reversed: false, creditCents: 25000, givenOn: "2026-12-08", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false }).disposition, "review");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "member", emailMatch: true, fund: "tithe", verified: true, reversed: false, creditCents: 100, givenOn: "2026-12-07", periodKey: "2026-12", alreadyAllocated: true, excludedTest: false }).disposition, "allocated");
assert.equal(classifyCovenantGift({ partnerStatus: "active", partnerUserId: "member", donorUserId: "member", emailMatch: true, fund: "tithe", verified: false, reversed: false, creditCents: 25000, givenOn: "2026-12-08", periodKey: "2026-12", alreadyAllocated: false, excludedTest: false }).disposition, "review");

const groupRows = Array.from({ length: 5 }, (_, index) => ({ userId: `u${index}`, status: "active", commitmentCents: 25000, receivedCents: 20000 }));
assert.equal(buildGroupProgress(groupRows.slice(0, 4), "2027-01-20"), null);
assert.equal(buildGroupProgress(groupRows.map(row => ({ ...row, userId: "same" })), "2027-01-20"), null);
assert.equal(buildGroupProgress(groupRows.map((row, index) => index === 4 ? { ...row, userId: null } : row), "2027-01-20"), null);
assert.equal(buildGroupProgress(groupRows.map((row, index) => index === 4 ? { ...row, receivedCents: 0 } : row), "2027-01-20"), null);
const groupSnapshot = buildGroupProgress(groupRows, "2027-01-20");
assert.deepEqual(groupSnapshot, { asOf: "2027-01-20", periodKey: "2027-01", targetCents: 125000, receivedCents: 100000, remainingCents: 25000, progressPercent: 80 });
assert.equal(buildGroupProgress(groupRows.map(row => ({ ...row, receivedCents: 30000 })), "2027-01-20")?.remainingCents, 0);
assert.deepEqual(projectGroupProgress({ ...groupSnapshot, donors: [{ name: "private", amount: 20000 }], userId: "private" }, "2027-01-21"), groupSnapshot);
assert.equal(projectGroupProgress(groupSnapshot, "2027-02-01"), null);
assert.equal(projectGroupProgress(groupSnapshot, "2027-01-19"), null);
assert.equal(projectGroupProgress({ ...groupSnapshot, targetCents: -1 }, "2027-01-21"), null);
assert.equal(canReadGroupProgress("active"), true);
assert.equal(canReadGroupProgress("paused"), true);
assert.equal(canReadGroupProgress("ended"), false);
assert.equal(canReadGroupProgress("unknown"), false);

console.log("covenant-partners.test.ts OK");

 // The shared roster is a read-only projection. Membership is not enrollment.
const groupMembers = [
  { id: "linked", email: "new-email@example.test" },
  { id: "invited", email: "Invite@Example.test" },
  { id: "paused", email: "paused@example.test" },
  { id: "ended", email: "ended@example.test" },
  { id: "pending", email: "pending@example.test" },
  { id: "pending", email: "pending@example.test" },
  { id: "outsider", email: "outsider@example.test" },
];
const existingPartnerships = [
  { userId: "linked", inviteEmail: "old-email@example.test", status: "active" },
  { userId: null, inviteEmail: " invite@example.TEST ", status: "active" },
  { userId: "paused", status: "paused" },
  { userId: "ended", status: "ended" },
];
const groupIds = ["linked", "invited", "paused", "ended", "pending", "pending", "missing"];
assert.deepEqual(pendingCovenantGroupMembers(groupIds, groupMembers, existingPartnerships).map(row => row.id), ["pending"]);
assert.deepEqual(pendingCovenantGroupMembers([], groupMembers, existingPartnerships), []);
assert.deepEqual(pendingCovenantGroupMembers([...groupIds, "outsider"], groupMembers, existingPartnerships).map(row => row.id), ["pending", "outsider"]);
assert.deepEqual(pendingCovenantGroupMembers(groupIds, groupMembers, [...existingPartnerships, { userId: "pending", status: "active" }]), []);

import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { buildAnedotHostedCheckoutUrl } from "../src/lib/anedot-checkout-url";
import { readFileSync } from "node:fs";
import { anedotCompletedAtMs } from "../src/lib/anedot-payload";
import {
  anedotIntentBindingWindow,
  anedotIntentContribution,
  anedotReviewShouldAlert,
  disposeAnedotCompletedPayment,
  reconcileAnedotIntent,
} from "../src/lib/anedot-intent-reconcile";
import { anedotCheckoutMayConfirm, anedotDonorCanSeeReturn } from "../src/lib/anedot-return";
import {
  anedotConfirmPolicyForEvent,
  anedotGrossAmountDollars,
  parseAnedotWebhookJson,
} from "../src/lib/anedot-payload";
import { anedotFundForPageName, resolveAnedotFundToGivingFund } from "../src/lib/anedot-fund-map";
import { anedotPastorReviewReady, anedotSourceCode, mainPageFundCheckout, prepareAnedotCheckout, resolveAnedotCheckoutTarget } from "../src/lib/anedot-pages";
import { anedotPublicCheckoutAvailable } from "../src/lib/anedot-env";
import { anedotPageAllowed } from "../src/lib/anedot-env";
import {
  anedotAccountAccepted,
  anedotEventAmountDollars,
  isKnownAnedotCommitmentEvent,
  packAnedotSchedule,
  singleMemberMatch,
  unpackAnedotSchedule,
} from "../src/lib/anedot-payload";
import {
  computeAnedotWebhookSignature,
  isAnedotWebhookTestRequest,
  verifyAnedotWebhookSignature,
} from "../src/lib/anedot-webhook-signature";
import { anedotSampleDonationCompletedEnvelope, processAnedotWebhook } from "../src/lib/anedot-webhook-server";

const secret = "test-webhook-secret";
const body = JSON.stringify(anedotSampleDonationCompletedEnvelope());
const sig = computeAnedotWebhookSignature(body, secret);

assert.equal(verifyAnedotWebhookSignature(body, sig, secret), true);
assert.equal(verifyAnedotWebhookSignature(body, `sha256=${sig}`, secret), true);
assert.equal(verifyAnedotWebhookSignature(body, "deadbeef", secret), false);
assert.equal(verifyAnedotWebhookSignature(body, null, secret), false);
assert.equal(isAnedotWebhookTestRequest("test-request-id"), true);
assert.equal(isAnedotWebhookTestRequest("live-id"), false);

async function checkAnedotTestRequest() {
const testBody = JSON.stringify({
  event: "donation_completed",
  payload: { account_uid: "sample-account", email: "donor@example.com", donation: { id: "sample-donation" } },
});
const testSignature = computeAnedotWebhookSignature(testBody, secret);
const acknowledged = await processAnedotWebhook({
  rawBody: testBody,
  signature: testSignature,
  requestId: "test-request-id",
  secret,
});
assert.equal(acknowledged.status, 200);
assert.equal(acknowledged.outcome, "test_acknowledged");
const rejectedTest = await processAnedotWebhook({
  rawBody: testBody,
  signature: "not-a-signature",
  requestId: "test-request-id",
  secret,
});
assert.equal(rejectedTest.status, 401);
assert.equal(rejectedTest.outcome, "invalid_signature");
}

const envelope = parseAnedotWebhookJson(body);
assert.ok(envelope);
assert.equal(anedotGrossAmountDollars(envelope!), 50);

const allowlist = { "1001": "tithe", "General Fund": "offering" };
assert.equal(
  resolveAnedotFundToGivingFund({ identifier: "1001", name: "General Fund" }, allowlist),
  "tithe",
);

assert.equal(anedotConfirmPolicyForEvent("donation_completed", "credit_card"), "confirm_now");
assert.equal(anedotConfirmPolicyForEvent("donation_completed", "bank_account"), "wait_settlement");
assert.equal(anedotConfirmPolicyForEvent("donation_settled", "bank_account"), "confirm_now");
assert.equal(anedotConfirmPolicyForEvent("donation_refunded", "credit_card"), "reverse");
assert.equal(resolveAnedotFundToGivingFund({ name: "Tithe" }, {}), "tithe");
assert.equal(resolveAnedotFundToGivingFund({ name: "General Offering" }, {}), "offering");
assert.equal(resolveAnedotFundToGivingFund({ name: "Building Fund" }, {}), "building");
assert.equal(resolveAnedotFundToGivingFund({ name: "Thanksgiving Offering" }, {}), "thanksgiving");
assert.equal(resolveAnedotFundToGivingFund({ name: "Special Seed" }, {}), "special");
assert.equal(resolveAnedotFundToGivingFund({ name: "Missions & Outreach" }, {}), "missions");
assert.equal(resolveAnedotFundToGivingFund({ name: "Benevolence" }, {}), "benevolence");
assert.equal(anedotFundForPageName("Shanah City Building Fund"), "building");
assert.equal(anedotFundForPageName("Shanah City Covenant Partners"), "tithe");
assert.equal(anedotFundForPageName("Shanah City Giving"), null);
assert.equal(anedotPageAllowed("page-b", ["page-a", "page-b", "page-c"]), true);
assert.equal(anedotPageAllowed("page-z", ["page-a"]), false);
assert.equal(anedotPageAllowed("page-z", []), true);
assert.equal(anedotAccountAccepted("donation_completed", null, "account-1"), false);
assert.equal(anedotAccountAccepted("donation_settled", null, "account-1"), true);
assert.equal(anedotAccountAccepted("donation_completed", "other", "account-1"), false);
assert.equal(isKnownAnedotCommitmentEvent("commitment_created"), true);
assert.equal(isKnownAnedotCommitmentEvent("commitment_failed_to_process"), true);
assert.equal(isKnownAnedotCommitmentEvent("donation_completed"), false);
assert.equal(singleMemberMatch(["member-1"]), "member-1");
assert.equal(singleMemberMatch(["member-1", "member-2"]), null);
assert.equal(singleMemberMatch([]), null);
assert.equal(packAnedotSchedule("monthly", "commit-1"), "freq:monthly:commit-1");
assert.deepEqual(unpackAnedotSchedule("freq:monthly:commit-1"), { frequency: "monthly", commitmentUid: "commit-1" });
assert.equal(anedotEventAmountDollars({ event: "donation_partially_refunded", payload: { event_amount: "-10.00", amount_in_dollars: "25.0" } }), -10);

const intentOk = reconcileAnedotIntent({
  intent: {
    id: "intent-1",
    userId: "user-1",
    amount: 50,
    fund: "tithe",
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
  },
  existingLedger: null,
  webhookAmount: 50,
  webhookFund: "tithe",
  bindNewDonation: true,
  requireVerifiedAmount: true,
});
assert.equal(intentOk.ok, true);
if (intentOk.ok) assert.equal(intentOk.amount, 50);

const covered = anedotIntentContribution({
  intentAmount: 1,
  coverFees: true,
  gross: 1.34,
  net: 1,
  fee: 0.34,
});
assert.deepEqual(covered, { ok: true, contribution: 1 });

const coveredReconciled = reconcileAnedotIntent({
  intent: {
    id: "intent-fee",
    userId: "user-1",
    amount: 1,
    fund: "tithe",
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
  },
  existingLedger: null,
  webhookAmount: 1.34,
  webhookNet: 1,
  webhookFee: 0.34,
  coverFees: true,
  webhookFund: "tithe",
  bindNewDonation: true,
  requireVerifiedAmount: true,
});
assert.equal(coveredReconciled.ok, true);
if (coveredReconciled.ok) assert.equal(coveredReconciled.amount, 1);

const unexplainedFee = anedotIntentContribution({
  intentAmount: 1,
  coverFees: true,
  gross: 1.34,
  net: 1,
  fee: 0.1,
});
assert.deepEqual(unexplainedFee, { ok: false, reason: "amount_mismatch" });

const coverNotChosen = anedotIntentContribution({
  intentAmount: 1,
  coverFees: false,
  gross: 1.34,
  net: 1,
  fee: 0.34,
});
assert.deepEqual(coverNotChosen, { ok: false, reason: "amount_mismatch" });

const withheld = anedotIntentContribution({
  intentAmount: 50,
  coverFees: false,
  gross: 50,
  net: 46.7,
  fee: 3.3,
});
assert.deepEqual(withheld, { ok: true, contribution: 50 });

const expired = reconcileAnedotIntent({
  intent: {
    id: "intent-old",
    userId: "user-1",
    amount: 1,
    fund: "tithe",
    expiresAt: new Date(Date.now() - 60_000),
    consumedAt: null,
  },
  existingLedger: null,
  webhookAmount: 1.34,
  webhookNet: 1,
  webhookFee: 0.34,
  coverFees: true,
  webhookFund: "tithe",
  bindNewDonation: true,
  requireVerifiedAmount: true,
});
assert.equal(expired.ok, false);

const expiredRetry = reconcileAnedotIntent({
  intent: {
    id: "intent-old",
    userId: "user-1",
    amount: 1,
    fund: "tithe",
    expiresAt: new Date(Date.now() - 60_000),
    consumedAt: null,
  },
  existingLedger: null,
  webhookAmount: 1.34,
  webhookNet: 1,
  webhookFee: 0.34,
  coverFees: true,
  webhookFund: "tithe",
  bindNewDonation: true,
  requireVerifiedAmount: true,
  allowExpiredIntent: true,
});
assert.equal(expiredRetry.ok, true);
if (expiredRetry.ok) assert.equal(expiredRetry.amount, 1);

assert.equal(anedotDonorCanSeeReturn({ ledgerUserId: "member-a", viewerUserId: "member-a" }), true);
assert.equal(anedotDonorCanSeeReturn({ ledgerUserId: "member-a", viewerUserId: "member-b" }), false);
assert.equal(anedotDonorCanSeeReturn({ ledgerUserId: "member-a", viewerUserId: null }), false);
assert.equal(anedotDonorCanSeeReturn({ ledgerUserId: null, viewerUserId: null }), true);
assert.equal(anedotCheckoutMayConfirm({ signatureValid: true, intentUserId: "member-a", viewerUserId: "member-a" }), true);
assert.equal(anedotCheckoutMayConfirm({ signatureValid: true, intentUserId: "member-a", viewerUserId: "member-b" }), false);
assert.equal(anedotCheckoutMayConfirm({ signatureValid: true, intentUserId: "member-a", viewerUserId: null }), false);
assert.equal(anedotCheckoutMayConfirm({ signatureValid: true, intentUserId: null, viewerUserId: null }), true);
assert.equal(anedotCheckoutMayConfirm({ signatureValid: false, intentUserId: null, viewerUserId: null }), false);

const conflict = reconcileAnedotIntent({
  intent: {
    id: "intent-1",
    userId: "user-1",
    amount: 50,
    fund: "tithe",
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
  },
  existingLedger: null,
  webhookAmount: 50,
  webhookFund: "missions",
  bindNewDonation: true,
  requireVerifiedAmount: true,
});
assert.equal(conflict.ok, false);

const guestNoMap = reconcileAnedotIntent({
  intent: null,
  existingLedger: null,
  webhookAmount: 25,
  webhookFund: null,
  bindNewDonation: true,
  requireVerifiedAmount: true,
});
assert.equal(guestNoMap.ok, false);

const url = buildAnedotHostedCheckoutUrl({
  actionPageUrl: "https://secure.anedot.com/shanah-city/donate",
  amount: 50,
  frequency: "monthly",
  intentReference: "intent-1.sig",
  fundAnedotIdentifier: "1001",
  sourceCode: anedotSourceCode("main"),
});
assert.match(url, /amount=50/);
assert.match(url, /frequency=monthly/);
assert.match(url, /fund_ids=1001/);
assert.match(url, /source_code=shanah_city_giving/);
assert.match(url, /utm_content=intent-1/);
assert.equal(mainPageFundCheckout("tithe", undefined).ok, true);
assert.equal(mainPageFundCheckout("offering", undefined).ok, false);
assert.equal(mainPageFundCheckout("offering", "2002").ok, true);
assert.equal(anedotSourceCode("building"), "shanah_city_building_fund");
assert.equal(anedotSourceCode("covenant"), "shanah_city_covenant_partners");
assert.equal(resolveAnedotFundToGivingFund({ name: "Covenant Partners" }, {}), "tithe");
assert.equal(resolveAnedotFundToGivingFund({ name: "Pastor Appreciation" }, {}), "pastor_appreciation");
assert.equal(anedotFundForPageName("Covenant Seed"), null);
const onceUrl = buildAnedotHostedCheckoutUrl({
  actionPageUrl: "https://secure.anedot.com/shanah-city/donate",
  amount: 25,
  frequency: "once",
  intentReference: "intent-once.sig",
  fundAnedotIdentifier: "fund-pastor",
  sourceCode: anedotSourceCode("main"),
});
assert.equal(new URL(onceUrl).searchParams.has("frequency"), false);
assert.match(onceUrl, /fund_ids=fund-pastor/);
assert.match(onceUrl, /source_code=shanah_city_giving/);
process.env.ANEDOT_ACTION_PAGE_URL = "https://secure.anedot.com/example-church/give";
process.env.ANEDOT_BUILDING_PAGE_URL = "https://secure.anedot.com/example-church/building-fund";
process.env.ANEDOT_COVENANT_PAGE_URL = "https://secure.anedot.com/example-church/covenant-partners";
const buildingTarget = resolveAnedotCheckoutTarget({ fund: "building", destination: "building" });
const misrouted = resolveAnedotCheckoutTarget({ fund: "offering", destination: "building" });
const covenantTarget = resolveAnedotCheckoutTarget({ fund: "tithe", destination: "covenant" });
assert.equal(buildingTarget.ok, true);
assert.equal(buildingTarget.ok && buildingTarget.pageUrl.endsWith("/building-fund"), true);
assert.equal(misrouted.ok, false);
assert.equal(covenantTarget.ok && covenantTarget.fund, "tithe");
const seedCheckout = prepareAnedotCheckout({ fund: "covenant_seed", destination: "main" });
assert.deepEqual(seedCheckout, { fund: "tithe", destination: "covenant" });
const seedTarget = resolveAnedotCheckoutTarget(seedCheckout);
assert.equal(seedTarget.ok && seedTarget.destination, "covenant");
assert.equal(seedTarget.ok && !("pageUrl" in seedTarget && seedTarget.pageUrl.includes("fund_ids")), true);
assert.equal(prepareAnedotCheckout({ fund: "pastor_appreciation", destination: "main" }).fund, "pastor_appreciation");
assert.equal(prepareAnedotCheckout({ fund: "pastor_appreciation" }).destination, "main");
assert.equal(resolveAnedotCheckoutTarget({ fund: "tithe", destination: "main" }).ok && resolveAnedotCheckoutTarget({ fund: "tithe", destination: "main" }).fund, "tithe");
assert.equal(resolveAnedotCheckoutTarget({ fund: "offering", destination: "main" }).ok && resolveAnedotCheckoutTarget({ fund: "offering", destination: "main" }).fund, "offering");
assert.equal(resolveAnedotCheckoutTarget({ fund: "building", destination: "main" }).ok, false);
process.env.ANEDOT_ACCOUNT_APPROVED = "true";
process.env.ANEDOT_LEDGER_INTEGRATION_READY = "true";
process.env.ANEDOT_WEBHOOK_SECRET = "present";
process.env.ANEDOT_ACCOUNT_UID = "present";
process.env.ANEDOT_GIVING_ENABLED = "false";
assert.equal(anedotPublicCheckoutAvailable(), false);
assert.equal(anedotPastorReviewReady(), true);
delete process.env.ANEDOT_BUILDING_PAGE_URL;
assert.equal(anedotPastorReviewReady(), false);
assert.equal(resolveAnedotCheckoutTarget({ fund: "building", destination: "building" }).ok, false);

const achSettled = JSON.stringify({
  event: "donation_settled",
  payload: {
    donation: { id: "d-ach-1", settlement_date: "2026-11-10 12:00:00 UTC" },
  },
});
assert.equal(verifyAnedotWebhookSignature(achSettled, createHmac("sha256", secret).update(achSettled).digest("hex"), secret), true);

const completedAt = new Date("2026-12-08T23:23:59.000Z");
const expiresAt = new Date("2026-12-08T23:53:28.097Z");
const lateArrival = new Date("2026-12-10T01:12:13.000Z");
const coveredIntent = {
  id: "anedot-intent-1796772208097-pn3a04",
  userId: "member-1",
  amount: 1,
  fund: "tithe",
  expiresAt,
  consumedAt: null,
};
const coveredPayment = {
  webhookAmount: 1.34,
  webhookNet: 1,
  webhookFee: 0.34,
  coverFees: true,
  webhookFund: "tithe",
  bindNewDonation: true,
  requireVerifiedAmount: true,
  completedAt,
  verifiedDonor: true,
  now: lateArrival,
};

const beforeExpiry = disposeAnedotCompletedPayment({
  token: "valid",
  intent: coveredIntent,
  existingLedger: null,
  ...coveredPayment,
});
assert.equal(beforeExpiry.action, "apply");
if (beforeExpiry.action === "apply") {
  assert.equal(beforeExpiry.outsideWindow, false);
  assert.equal(beforeExpiry.reconciled.amount, 1);
  assert.equal(beforeExpiry.reconciled.fund, "tithe");
}
assert.equal(anedotIntentBindingWindow({ expiresAt, completedAt, now: lateArrival }), "in_window");

const duplicate = disposeAnedotCompletedPayment({
  token: "valid",
  intent: { ...coveredIntent, consumedAt: completedAt },
  existingLedger: { userId: "member-1", fund: "tithe", grossAmount: 1.34, currency: "USD" },
  ...coveredPayment,
  bindNewDonation: false,
});
assert.equal(duplicate.action, "apply");

const outside = disposeAnedotCompletedPayment({
  token: "valid",
  intent: coveredIntent,
  existingLedger: null,
  ...coveredPayment,
  completedAt: new Date("2026-12-09T00:10:00.000Z"),
});
assert.equal(outside.action, "apply");
if (outside.action === "apply") assert.equal(outside.outsideWindow, true);

const invalidToken = disposeAnedotCompletedPayment({
  token: "invalid",
  intent: null,
  existingLedger: null,
  ...coveredPayment,
});
assert.deepEqual(invalidToken, { action: "reject", reason: "invalid_checkout_token" });

const unknownDonor = disposeAnedotCompletedPayment({
  token: "absent",
  intent: null,
  existingLedger: null,
  webhookAmount: 25,
  webhookFund: "tithe",
  bindNewDonation: true,
  requireVerifiedAmount: true,
  completedAt,
  verifiedDonor: false,
  now: lateArrival,
});
assert.equal(unknownDonor.action, "queue");
if (unknownDonor.action === "queue") assert.equal(unknownDonor.reason, "unknown_donor");

const fundConflict = disposeAnedotCompletedPayment({
  token: "valid",
  intent: { ...coveredIntent, fund: "offering" },
  existingLedger: null,
  ...coveredPayment,
});
assert.equal(fundConflict.action, "queue");
if (fundConflict.action === "queue") assert.equal(fundConflict.reason, "fund_mismatch");

const amountConflict = disposeAnedotCompletedPayment({
  token: "valid",
  intent: coveredIntent,
  existingLedger: null,
  ...coveredPayment,
  coverFees: false,
  webhookAmount: 1.34,
});
assert.equal(amountConflict.action, "queue");
if (amountConflict.action === "queue") assert.equal(amountConflict.reason, "amount_mismatch");

const reversal = disposeAnedotCompletedPayment({
  token: "valid",
  intent: { ...coveredIntent, expiresAt: new Date("2026-12-08T23:00:00.000Z") },
  existingLedger: { userId: "member-1", fund: "tithe", grossAmount: 1.34, currency: "USD" },
  ...coveredPayment,
  bindNewDonation: false,
  completedAt: new Date("2026-12-09T02:00:00.000Z"),
});
assert.equal(reversal.action, "apply");

const reusedCheckout = disposeAnedotCompletedPayment({
  token: "valid",
  intent: { ...coveredIntent, consumedAt: completedAt },
  existingLedger: null,
  ...coveredPayment,
});
assert.equal(reusedCheckout.action, "queue");
if (reusedCheckout.action === "queue") assert.equal(reusedCheckout.reason, "unmatched");

assert.equal(anedotReviewShouldAlert(null), true);
assert.equal(anedotReviewShouldAlert({ alertedAt: null }), true);
assert.equal(anedotReviewShouldAlert({ alertedAt: lateArrival }), false);
assert.equal(anedotCompletedAtMs({ event: "donation_completed", payload: { created_at: "2026-12-08T23:23:59.000Z", date_iso8601: "2026-12-08" } }), Date.parse("2026-12-08T23:23:59.000Z"));
assert.equal(anedotCompletedAtMs({ event: "donation_completed", payload: { date_iso8601: "2026-12-08" } }), null);

const webhookSource = readFileSync("src/lib/anedot-webhook-server.ts", "utf8");
assert.match(webhookSource, /invalid_signature/);
assert.match(webhookSource, /queued_for_review/);
assert.match(webhookSource, /if \(created\.created\)/);
assert.match(webhookSource, /covenantRecordId = created\.record\.id/);
assert.doesNotMatch(webhookSource, /allowExpiredIntent/);

checkAnedotTestRequest()
  .then(() => {
    console.log("anedot-giving.test.ts OK");
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });

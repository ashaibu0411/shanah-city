import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { transmissionPermissions } from "../src/lib/communications/access";
import { executeDispatch, planDispatch, recipientFromConsent, type SmsProvider } from "../src/lib/communications/dispatch";
import { claimBudget, estimateCampaignCents, evaluateSpend, parseProviderPriceUnits, SUGGESTED_MONTHLY_LIMIT_CENTS } from "../src/lib/communications/spend";
import { resolvePageBackLink } from "../src/lib/page-back-navigation";

const permissions = { canSendIndividual: true, canSendBulk: true };
const spend = { limitCents: SUGGESTED_MONTHLY_LIMIT_CENTS, spentCents: 0, reservedCents: 0 };
const person = recipientFromConsent({
  id: "member-1",
  phone: "+16626868894",
  optedOut: false,
  suppressed: false,
  optInAt: "2026-11-30T16:24:33.718Z",
  stopAt: null,
});

const open = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: [person],
  prior: [],
  campaignKey: "camp-1",
  authorized: true,
  kind: "individual",
  permissions,
  spend,
});
assert.equal(open.transmit, true);
assert.equal(open.eligible.length, 1);
assert.match(open.body, /^SHANAH CITY:/);
assert.equal(open.body.match(/Reply STOP/gi)?.length, 1);

const blocked = planDispatch({ ...open, rawBody: "Join us this Sunday for our Celebration Service.", recipients: [person], prior: [], campaignKey: "camp-1", authorized: false, kind: "individual", permissions, spend });
assert.equal(blocked.transmit, false);
assert.equal(blocked.reason, "Sending is disabled.");

const calls: string[] = [];
const provider: SmsProvider = {
  async send(message) {
    calls.push(message.idempotencyKey);
    return { sid: "SM-mock" };
  },
};

const stopped = recipientFromConsent({ ...person, id: "member-2", optedOut: true, stopAt: "2026-12-09T19:49:29.735Z" });
const afterStop = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: [stopped],
  prior: [],
  campaignKey: "camp-2",
  authorized: true,
  kind: "individual",
  permissions,
  spend,
});
assert.equal(afterStop.eligible.length, 0);
assert.equal(afterStop.excluded[0]?.reason, "Opted out or suppressed");

const started = recipientFromConsent({
  id: "member-3",
  phone: "+16626868894",
  optedOut: true,
  suppressed: false,
  optInAt: "2026-11-30T16:24:33.718Z",
  stopAt: "2026-12-09T19:49:29.735Z",
});
assert.equal(started.documentedConsent, false);

const duplicate = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: [person, { ...person, id: "member-4" }],
  prior: [],
  campaignKey: "camp-3",
  authorized: true,
  kind: "bulk",
  permissions,
  spend,
});
assert.equal(duplicate.eligible.length, 1);
assert.equal(duplicate.excluded.some((row) => row.reason === "Duplicate phone number"), true);

const ambiguous = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: [person],
  prior: [{ idempotencyKey: "camp-4:+16626868894", phone: person.phone, status: "sending", providerSid: null }],
  campaignKey: "camp-4",
  authorized: true,
  kind: "individual",
  permissions,
  spend,
});
assert.equal(ambiguous.transmit, false);
assert.equal(ambiguous.held.length, 1);

const permanent = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: [person],
  prior: [{ idempotencyKey: "camp-5:+16626868894", phone: person.phone, status: "failed", providerSid: "SM-failed" }],
  campaignKey: "camp-5",
  authorized: true,
  kind: "individual",
  permissions,
  spend,
});
assert.equal(permanent.eligible.length, 0);
assert.match(permanent.held[0]?.reason ?? "", /Permanent failure/);

const leader = transmissionPermissions("ministry_leader", { transmissionEnabled: true, schedulerEnabled: true });
assert.equal(leader.canPrepare, true);
assert.equal(leader.canSendIndividual, false);
assert.equal(leader.canSendBulk, false);
assert.equal(leader.canScheduleSend, false);
assert.equal(leader.approvalTransmits, false);
const pastorOff = transmissionPermissions("senior_pastor", { transmissionEnabled: false, schedulerEnabled: false });
assert.equal(pastorOff.canSendIndividual, false);
assert.equal(pastorOff.canManageSpend, true);
assert.equal(pastorOff.approvalTransmits, false);

const first = claimBudget({ limitCents: 2500, spentCents: 0, reservedCents: 0 }, 2000);
assert.equal(first.granted, true);
const second = claimBudget(first.state, 1000);
assert.equal(second.granted, false);
assert.equal(second.state.reservedCents, 2000);

const unset = evaluateSpend({ limitCents: null, spentCents: 0, reservedCents: 0, campaignCents: 5000 });
assert.equal(unset.allowed, true);
assert.equal(unset.limitActive, false);
assert.equal(SUGGESTED_MONTHLY_LIMIT_CENTS, 2500);
assert.ok(estimateCampaignCents(1, 1) >= 2);

assert.equal(parseProviderPriceUnits("-0.0075"), 75);
assert.equal(parseProviderPriceUnits(""), null);

assert.equal(resolvePageBackLink("/admin/communications"), null);
assert.equal(resolvePageBackLink("/admin/certificates")?.label, "Back to admin");

const route = readFileSync(join(process.cwd(), "src/app/api/admin/communications/route.ts"), "utf8");
assert.doesNotMatch(route, /executeDispatch|Messages\.json|TWILIO_AUTH_TOKEN/);
const finance = readFileSync(join(process.cwd(), "src/lib/finance-team/workspace-server.ts"), "utf8");
const covenant = readFileSync(join(process.cwd(), "src/lib/covenant-partners/server.ts"), "utf8");
assert.match(finance, /FINANCE_SMS_ACK_APPROVED !== "true"/);
assert.match(covenant, /SMS_SENDING_ENABLED !== "true"/);

async function runProvider() {
  const refused = await executeDispatch(blocked, provider);
  assert.equal(refused.transmitted, false);
  assert.equal(calls.length, 0);
  const sent = await executeDispatch(open, provider);
  assert.equal(sent.transmitted, true);
  assert.deepEqual(calls, ["camp-1:+16626868894"]);
  const ambiguousSend = await executeDispatch(ambiguous, provider);
  assert.equal(ambiguousSend.transmitted, false);
  assert.equal(calls.length, 1);
}

void runProvider().then(() => {
  console.log("communications-dispatch.test.ts OK");
});

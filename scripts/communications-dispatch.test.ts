import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dispatchKindForAudience, liveSendAllowed, sendScopeForAudience, transmissionPermissions, type TransmissionEnv } from "../src/lib/communications/access";
import { executeDispatch, planDispatch, recipientFromConsent, type SmsProvider } from "../src/lib/communications/dispatch";
import { claimBudget, estimateCampaignCents, evaluateSpend, parseProviderPriceUnits, SUGGESTED_MONTHLY_LIMIT_CENTS } from "../src/lib/communications/spend";
import { denverLocalToDate, nextWeeklyDenver, scheduleDecision } from "../src/lib/communications/schedule";
import { runDueCommunications } from "../src/lib/communications/server";
import { resolvePageBackLink } from "../src/lib/page-back-navigation";

function gates(overrides: Partial<TransmissionEnv> = {}): TransmissionEnv {
  return {
    individualEnabled: false,
    groupEnabled: false,
    bulkEnabled: false,
    schedulerEnabled: false,
    paused: false,
    limitApproved: false,
    groupDisabled: false,
    bulkDisabled: false,
    individualDisabled: false,
    scheduleDisabled: false,
    ...overrides,
  };
}

const permissions = { canSendIndividual: true, canSendGroup: true, canSendBulk: true };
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

const leader = transmissionPermissions("ministry_leader", gates({ individualEnabled: true, groupEnabled: true, bulkEnabled: true, schedulerEnabled: true, limitApproved: true }));
assert.equal(leader.canPrepare, true);
assert.equal(leader.canSendIndividual, false);
assert.equal(leader.canSendBulk, false);
assert.equal(leader.canScheduleSend, false);
assert.equal(leader.approvalTransmits, false);
const pastorOff = transmissionPermissions("senior_pastor", gates({ limitApproved: true }));
assert.equal(pastorOff.canSendIndividual, false);
assert.equal(pastorOff.canManageSpend, true);
assert.equal(pastorOff.approvalTransmits, false);
const individualOnly = transmissionPermissions("senior_pastor", gates({ individualEnabled: true, limitApproved: true }));
assert.equal(individualOnly.canSendIndividual, true);
assert.equal(individualOnly.canSendGroup, false);
assert.equal(individualOnly.canSendBulk, false);
assert.equal(individualOnly.canScheduleSend, false);
const blockedBulk = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: [person],
  prior: [],
  campaignKey: "camp-bulk",
  authorized: true,
  kind: "bulk",
  permissions: { canSendIndividual: true, canSendGroup: false, canSendBulk: false },
  spend,
});
assert.equal(blockedBulk.transmit, false);
const noLimit = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: [person],
  prior: [],
  campaignKey: "camp-limit",
  authorized: true,
  kind: "individual",
  permissions,
  spend: { limitCents: null, spentCents: 0, reservedCents: 0 },
});
assert.equal(noLimit.transmit, false);
assert.match(noLimit.reason ?? "", /approved monthly SMS limit/);
assert.equal(sendScopeForAudience("individual", 1), "individual");
assert.equal(sendScopeForAudience("group", 10), "group");
assert.equal(sendScopeForAudience("group", 11), "bulk");
assert.equal(sendScopeForAudience("members", 1), "bulk");
assert.equal(dispatchKindForAudience("group", 11), "group");
const groupPeople = Array.from({ length: 11 }, (_, index) => recipientFromConsent({
  id: `group-${index}`,
  phone: `+1720555${1000 + index}`,
  optedOut: false,
  suppressed: false,
  optInAt: "2026-11-30T16:24:33.718Z",
  stopAt: null,
}));
const groupPermissions = { canSendIndividual: true, canSendGroup: true, canSendBulk: false };
const capped = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: groupPeople,
  prior: [],
  campaignKey: "camp-group-cap",
  authorized: true,
  kind: "group",
  permissions: groupPermissions,
  spend,
});
assert.equal(capped.eligible.length, 11);
assert.equal(capped.transmit, false);
assert.match(capped.reason ?? "", /10 eligible recipients/);
const smallGroup = planDispatch({
  rawBody: "Join us this Sunday for our Celebration Service.",
  recipients: groupPeople.slice(0, 10),
  prior: [],
  campaignKey: "camp-group",
  authorized: true,
  kind: "group",
  permissions: groupPermissions,
  spend,
});
assert.equal(smallGroup.transmit, true);
assert.equal(smallGroup.eligible.length, 10);
const denied = liveSendAllowed({
  role: "administrator",
  scope: "individual",
  audienceScope: "individual",
  confirmed: true,
  transportConfigured: true,
  permissions: transmissionPermissions("administrator", gates({ individualEnabled: true, limitApproved: true })),
});
assert.equal(denied.ok, false);
const bulkUnconfirmed = liveSendAllowed({
  role: "senior_pastor",
  scope: "individual",
  audienceScope: "bulk",
  confirmed: true,
  confirmBulk: false,
  transportConfigured: true,
  permissions: transmissionPermissions("senior_pastor", gates({ individualEnabled: true, bulkEnabled: true, limitApproved: true })),
});
assert.equal(bulkUnconfirmed.ok, false);
assert.match(bulkUnconfirmed.reason ?? "", /remaining budget/);
const bulkConfirmed = liveSendAllowed({
  role: "senior_pastor",
  scope: "individual",
  audienceScope: "bulk",
  confirmed: true,
  confirmBulk: true,
  transportConfigured: true,
  permissions: transmissionPermissions("senior_pastor", gates({ individualEnabled: true, bulkEnabled: true, limitApproved: true })),
});
assert.equal(bulkConfirmed.ok, true);
const individualPaused = transmissionPermissions("senior_pastor", gates({ individualEnabled: true, limitApproved: true, individualDisabled: true }));
assert.equal(individualPaused.canSendIndividual, false);
assert.equal(individualPaused.canSendGroup, false);
const due = new Date("2026-12-13T01:00:00.000Z");
assert.equal(scheduleDecision({ dueAt: due, now: due, staleMinutes: 90, enabled: false, alreadyRan: false }), "disabled");
assert.equal(scheduleDecision({ dueAt: due, now: new Date(due.getTime() + 10 * 60 * 1000), staleMinutes: 90, enabled: true, alreadyRan: true }), "skip_duplicate");
assert.equal(scheduleDecision({ dueAt: due, now: new Date(due.getTime() + 91 * 60 * 1000), staleMinutes: 90, enabled: true, alreadyRan: false }), "skip_stale");
assert.equal(scheduleDecision({ dueAt: due, now: new Date(due.getTime() + 10 * 60 * 1000), staleMinutes: 90, enabled: true, alreadyRan: false }), "run");
const winterWeekly = nextWeeklyDenver(0, "18:00", new Date("2026-12-09T00:00:00.000Z"));
assert.equal(winterWeekly?.toISOString(), denverLocalToDate("2026-12-13T18:00")?.toISOString());
const summerWeekly = nextWeeklyDenver(0, "18:00", new Date("2026-06-10T00:00:00.000Z"));
assert.equal(summerWeekly?.toISOString(), denverLocalToDate("2026-06-14T18:00")?.toISOString());
assert.notEqual(winterWeekly?.toISOString(), summerWeekly?.toISOString());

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
assert.doesNotMatch(route, /Messages\.json|TWILIO_AUTH_TOKEN/);
assert.match(route, /transmitCommunicationCampaign/);
const sender = readFileSync(join(process.cwd(), "src/lib/sms-server.ts"), "utf8");
assert.equal(sender.split("Messages.json").length - 1, 1);
assert.match(sender, /communicationsSmsProvider/);
const vercel = readFileSync(join(process.cwd(), "vercel.json"), "utf8");
assert.equal(vercel.includes("communications-schedule"), false);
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
  const failedPlan = planDispatch({
    rawBody: "Join us this Sunday for our Celebration Service.",
    recipients: [person],
    prior: [],
    campaignKey: "camp-fail",
    authorized: true,
    kind: "individual",
    permissions,
    spend,
  });
  const failing: SmsProvider = { async send() { return { failed: true, errorCode: "30007" }; } };
  const failedSend = await executeDispatch(failedPlan, failing);
  assert.equal(failedSend.submitted[0]?.status, "failed");
  assert.equal(failedSend.transmitted, false);
  const heldFailure = planDispatch({
    rawBody: "Join us this Sunday for our Celebration Service.",
    recipients: [person],
    prior: [{ idempotencyKey: "camp-fail:+16626868894", phone: person.phone, status: "failed", providerSid: null }],
    campaignKey: "camp-fail",
    authorized: true,
    kind: "individual",
    permissions,
    spend,
  });
  assert.equal(heldFailure.eligible.length, 0);
  const scheduler = await runDueCommunications();
  assert.equal(scheduler.executed, 0);
  assert.match(scheduler.reason ?? "", /disabled/);
}

void runProvider().then(() => {
  console.log("communications-dispatch.test.ts OK");
});

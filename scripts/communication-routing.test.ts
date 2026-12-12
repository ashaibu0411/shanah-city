import assert from "node:assert/strict";
import { communicationIdempotencyKey, leadershipReminderDecision, routeCommunication } from "../src/lib/communications/routing";
import { chooseAcknowledgment, financeSmsAckEnabled, financeWhatsAppAckReady, nonMemberSmsAckReady } from "../src/lib/finance-team/acknowledgments";
import { chooseKidsChannel, kidsWhatsAppMaySend } from "../src/lib/communications/kids-parent-notice";
import { interpretProviderApproval, latestSuccessfulSync, previewTemplate, summarizeRejectionEvidence, templateDashboardCounts, variableAtMessageEdge, whatsAppSubmissionIssues, WHATSAPP_TEMPLATE_CATALOG } from "../src/lib/communications/template-catalog";
import { normalizePreferenceChoices } from "../src/lib/communications/preferences";
import { kidsPickupAccessUrl, pickupPhoneMatches, readKidsPickupToken } from "../src/lib/kids-pickup-access";
import { templateContentVariables, whatsAppTemplateSendGate } from "../src/lib/communications/whatsapp-template-send";
import { leadershipReminderDue, VISITOR_WELCOME_SCHEDULER_ENABLED, LEADERSHIP_REMINDER_SCHEDULER_ENABLED } from "../src/lib/communications/external-delivery";
import { approvalPatchFromSync, providerSyncOutcome, templateResubmitAction } from "../src/lib/communications/whatsapp-content";
import { financeReceiptToken, verifyFinanceReceiptToken } from "../src/lib/finance-team/receipt-link";

const base = { activeApp: false, whatsAppConsented: false, smsConsented: false, emailConsented: false };

assert.equal(routeCommunication({ ...base, hasAccount: true, activeApp: false, smsConsented: true }).channel, "sms");
assert.equal(routeCommunication({ ...base, hasAccount: true, activeApp: false }).reason, "account_without_active_app");
assert.equal(routeCommunication({ ...base, hasAccount: true, activeApp: true, smsConsented: true }).channel, "app");
assert.equal(routeCommunication({ ...base, activeApp: true, explicitExternal: "whatsapp", whatsAppConsented: true }).channel, "whatsapp");
assert.equal(routeCommunication({ ...base, activeApp: true, explicitExternal: "whatsapp", whatsAppConsented: false, smsConsented: true }).channel, "app");
assert.equal(routeCommunication({ ...base, smsConsented: true, whatsAppConsented: false, preferredExternal: "whatsapp" }).channel, "sms");
assert.equal(routeCommunication({ ...base, whatsAppOptedOut: true, whatsAppConsented: true, smsConsented: false }).channel, "manual");
assert.equal(routeCommunication({ ...base, purpose: "announcement", announcementOptIn: false, smsConsented: true }).channel, "manual");
assert.equal(communicationIdempotencyKey(["kids", "request", "parent", "2026-12-11"]), "kids:request:parent:2026-12-11");

assert.equal(leadershipReminderDecision({ activeApp: true, externalOptIn: null, acknowledged: false, quietHours: false, delayElapsed: true, cooldownElapsed: true }).channel, "app");
assert.equal(leadershipReminderDecision({ activeApp: true, externalOptIn: "sms", smsConsented: true, acknowledged: true, quietHours: false, delayElapsed: true, cooldownElapsed: true }).reason, "acknowledged");
assert.equal(leadershipReminderDecision({ activeApp: true, externalOptIn: "whatsapp", whatsAppConsented: true, acknowledged: false, completed: true, quietHours: false, delayElapsed: true, cooldownElapsed: true }).reason, "completed");
assert.equal(leadershipReminderDecision({ activeApp: true, externalOptIn: "sms", smsConsented: true, acknowledged: false, quietHours: false, delayElapsed: true, cooldownElapsed: true }).reason, "external_not_activated");
assert.equal(leadershipReminderDecision({ activeApp: false, externalOptIn: "whatsapp", whatsAppConsented: true, acknowledged: false, quietHours: false, delayElapsed: true, cooldownElapsed: true, externalReady: true }).channel, "whatsapp");

assert.equal(chooseAcknowledgment({ donorKind: "member", preference: "auto", hasEmail: true, smsAllowed: true }).channel, "in_app");
assert.equal(chooseAcknowledgment({ donorKind: "member", preference: "auto", hasEmail: true, smsAllowed: true, activeApp: false }).channel, "email");
assert.equal(chooseAcknowledgment({ donorKind: "anonymous", preference: "auto", hasEmail: true, smsAllowed: true, activeApp: false }).channel, "none");
assert.equal(chooseAcknowledgment({ donorKind: "non_app", preference: "auto", hasEmail: false, smsAllowed: true, whatsAppAllowed: true }).channel, "sms");
assert.equal(chooseAcknowledgment({ donorKind: "non_app", preference: "whatsapp", hasEmail: true, smsAllowed: true, whatsAppAllowed: false }).reason, "whatsapp_not_activated");
assert.equal(financeWhatsAppAckReady({
  donorKind: "non_app", status: "verified", explicitWhatsApp: false, activeApp: false, phone: "+15555550100",
  whatsAppConsented: true, whatsAppOptedOut: false, templateApproved: true, workflowEnabled: false, testPassed: false,
}), false);
assert.equal(financeSmsAckEnabled({ FINANCE_SMS_ACK_APPROVED: "true" }), true);

assert.equal(chooseKidsChannel({ hasAppChannel: true, smsEnabled: true, paused: false, consented: true, optedOut: false, phone: "+15555550100" }).channel, "app");
assert.equal(chooseKidsChannel({
  hasAppChannel: true, smsEnabled: true, paused: false, consented: true, optedOut: false, phone: "+15555550100",
  preference: "whatsapp", whatsAppEnabled: true, whatsAppReady: true, whatsAppConsented: true,
}).status, "WhatsApp held");

const invitation = WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "visitor_service_invitation");
const welcome = WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "visitor_welcome");
assert.equal(invitation?.category, "MARKETING");
assert.equal(welcome?.category, "MARKETING");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "finance_contribution_ack")?.category, "UTILITY");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.filter((item) => item.priority).length, 11);
assert.equal(nonMemberSmsAckReady({ donorKind: "non_app", status: "verified", method: "zelle", phone: "+15555550100", smsConsented: true, smsOptedOut: false }), true);
assert.equal(nonMemberSmsAckReady({ donorKind: "non_app", status: "pending", method: "cash", phone: "+15555550100", smsConsented: true, smsOptedOut: false }), false);
assert.equal(nonMemberSmsAckReady({ donorKind: "anonymous", status: "verified", method: "cash", phone: "+15555550100", smsConsented: true, smsOptedOut: false }), false);
const pickupUrl = kidsPickupAccessUrl("kid-test", "test-secret", "https://shanahcity.org");
assert.ok(pickupUrl?.includes("/kids-pickup/access?t="));
assert.equal(readKidsPickupToken(new URL(pickupUrl ?? "").searchParams.get("t") ?? "", "test-secret"), "kid-test");
assert.equal(pickupPhoneMatches({ entered: "(555) 555-0100", parentPhone: "+15555550100", authorizedPhones: [] }), true);
assert.equal(pickupPhoneMatches({ entered: "5555550199", parentPhone: "+15555550100", authorizedPhones: [] }), false);
assert.equal(previewTemplate("Amount {{1}}", { "1": "$1.00" }), "Amount $1.00");
assert.equal(interpretProviderApproval({ status: "approved" }).status, "draft");
assert.equal(interpretProviderApproval({ whatsapp: { status: "approved" }, sid: "HX" + "a".repeat(32) }).status, "approved");
assert.equal(interpretProviderApproval({ whatsapp: { status: "rejected", rejection_reason: "Policy" } }).status, "rejected");
assert.equal(normalizePreferenceChoices([{ purpose: "announcements", channel: "sms", enabled: false }, { purpose: "nope", channel: "sms", enabled: true }]).length, 1);
assert.equal(kidsWhatsAppMaySend({ templateApproved: true, workflowEnabled: true, testPassed: false }), false);
assert.equal(templateResubmitAction({ providerSid: `HX${"a".repeat(32)}`, body: "same", status: "pending" }, "same"), "sync");
assert.equal(templateResubmitAction({ providerSid: null, body: "same", status: "submitting" }, "same"), "in_progress");
const receipt = financeReceiptToken("give-test", "secret", new Date("2020-01-01T00:00:00.000Z"));
assert.equal(verifyFinanceReceiptToken(receipt ?? "", "secret", new Date("2021-01-01T00:00:00.000Z")).ok, true);
assert.equal(verifyFinanceReceiptToken(receipt ?? "", "secret", new Date("2026-01-01T00:00:00.000Z")).ok ? "" : (verifyFinanceReceiptToken(receipt ?? "", "secret", new Date("2026-01-01T00:00:00.000Z")) as { reason: string }).reason, "expired");
assert.equal(verifyFinanceReceiptToken("pickup.kid-test.1700000000.abc", "secret").ok ? "" : (verifyFinanceReceiptToken("pickup.kid-test.1700000000.abc", "secret") as { reason: string }).reason, "invalid");

const approvedSid = `HX${"a".repeat(32)}`;
assert.equal(whatsAppTemplateSendGate({
  consented: true, optedOut: false, templateStatus: "approved", providerSid: approvedSid,
  workflowEnabled: true, testPassed: true, senderConfigured: true, duplicate: false,
}).ok, true);
assert.equal(whatsAppTemplateSendGate({
  consented: true, optedOut: false, templateStatus: "approved", providerSid: approvedSid,
  workflowEnabled: true, testPassed: false, senderConfigured: true, duplicate: false,
}).ok, false);
assert.equal(templateContentVariables("Amount {{1}}. Receipt {{2}}.", { "1": "$1.00", "2": "https://shanahcity.org/give/receipt?t=example" })?.["2"].includes("/give/receipt"), true);
assert.equal(templateContentVariables("Details {{1}}.", { "1": "pickup code 123456" }), null);
assert.equal(VISITOR_WELCOME_SCHEDULER_ENABLED, false);
assert.equal(LEADERSHIP_REMINDER_SCHEDULER_ENABLED, false);
assert.equal(leadershipReminderDue({ schedulerEnabled: false, acknowledged: false, completed: false, quietHours: false, delayElapsed: true, cooldownElapsed: true }).reason, "scheduler_disabled");
assert.equal(leadershipReminderDue({ schedulerEnabled: true, acknowledged: false, completed: true, quietHours: false, delayElapsed: true, cooldownElapsed: true }).reason, "completed");

const providerSid = `HX${"b".repeat(32)}`;
const unavailable = providerSyncOutcome({ httpOk: false, payload: null, providerSid });
assert.equal(unavailable.syncError, "Twilio did not return an approval status.");
const stillPending = providerSyncOutcome({ httpOk: true, payload: { whatsapp: { status: "pending" } }, providerSid });
assert.equal(stillPending.status, "pending");
assert.equal(stillPending.syncError, null);
assert.ok(providerSyncOutcome({ httpOk: true, payload: { status: "approved" }, providerSid }).syncError);
const preserved = approvalPatchFromSync(
  { status: "pending", providerSid, rejectionReason: null, workflowEnabled: false },
  unavailable,
);
assert.equal(preserved.status, "pending");
assert.equal(preserved.providerSid, providerSid);
assert.equal(preserved.recordSync, false);
assert.equal(preserved.workflowEnabled, false);
const recorded = approvalPatchFromSync(
  { status: "pending", providerSid, rejectionReason: null, workflowEnabled: false },
  { status: "rejected", reason: "Policy", syncError: null },
);
assert.equal(recorded.status, "rejected");
assert.equal(recorded.rejectionReason, "Policy");
assert.equal(recorded.recordSync, true);
assert.equal(recorded.providerSid, providerSid);
const dashboard = templateDashboardCounts([
  { status: "pending", testStatus: "not_tested", workflowEnabled: false },
  { status: "approved", testStatus: "passed", workflowEnabled: true },
  { status: "rejected", testStatus: "not_tested", workflowEnabled: false },
]);
assert.equal(dashboard.total, 3);
assert.equal(dashboard.approved, 1);
assert.equal(dashboard.pending, 1);
assert.equal(dashboard.rejected, 1);
assert.equal(dashboard.tested, 1);
assert.equal(dashboard.activeWorkflows, 1);
assert.equal(latestSuccessfulSync([{ lastSyncedAt: "2026-12-12T10:40:00.000Z" }, { lastSyncedAt: null }, { lastSyncedAt: "2026-12-12T16:55:28.828Z" }]), "2026-12-12T16:55:28.828Z");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.length, 18);
assert.equal(whatsAppSubmissionIssues(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "kids_checkin_confirmation_v2") ?? { body: "", samples: {} }), null);
assert.equal(whatsAppSubmissionIssues(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "kids_ready_for_pickup_v2") ?? { body: "", samples: {} }), null);
assert.equal(whatsAppSubmissionIssues(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "visitor_service_invitation_v3") ?? { body: "", samples: {} }), null);
assert.equal(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "kids_checkin_confirmation")?.body, "Shanah Kids: Check-in is confirmed. Private pickup details for the verified guardian: {{1}}. The link expires after the service.");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "kids_ready_for_pickup")?.body, "Shanah Kids: Please come to the Shanah Kids desk for pickup. Private pickup details: {{1}}. The link expires after the service.");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "visitor_service_invitation")?.body, "Shanah City: You are invited to an upcoming service. Details: {{1}}");
const keptRejection = approvalPatchFromSync(
  { status: "rejected", providerSid, rejectionReason: "Unknown rejection reason", workflowEnabled: false },
  { status: "rejected", reason: "A later provider reason", syncError: null },
);
assert.equal(keptRejection.rejectionReason, "Unknown rejection reason");
assert.equal(keptRejection.providerSid, providerSid);
assert.equal(keptRejection.workflowEnabled, false);
assert.equal(variableAtMessageEdge(invitation?.body ?? ""), true);
const invitationV2 = WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "visitor_service_invitation_v2");
assert.equal(invitationV2?.category, "MARKETING");
assert.equal(invitationV2?.submissionHeld, true);
assert.equal(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "kids_checkin_confirmation_v2")?.body, "Shanah Kids: Your child's check-in is confirmed. View your secure pickup details here: {{1}}. Please keep this information private.");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "kids_ready_for_pickup_v2")?.body, "Shanah Kids: Your child is ready for pickup. View your pickup details here: {{1}}. Please proceed to the Kids Ministry desk.");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "visitor_service_invitation_v3")?.category, "MARKETING");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "visitor_service_invitation_v3")?.body, "Shanah City invites you to worship with us at our upcoming service. Service details: {{1}}. We look forward to welcoming you!");
assert.equal(whatsAppSubmissionIssues({ body: "Details: {{1}}", samples: { "1": "https://shanahcity.org" } })?.includes("variable"), true);
assert.equal(whatsAppSubmissionIssues({ body: "Service details: {{1}}. Welcome.", samples: { "1": "https://shanahcity.org" } })?.includes("path"), true);
assert.equal(variableAtMessageEdge(invitationV2?.body ?? ""), false);
assert.equal(variableAtMessageEdge("Shanah City: You are invited to an upcoming service. The details are {{1}}. This invitation is optional."), false);
assert.equal(variableAtMessageEdge(WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "kids_checkin_confirmation")?.body ?? ""), false);
const evidence = summarizeRejectionEvidence({
  whatsapp: { status: "rejected", rejection_reason: "Unknown rejection reason", category: "UTILITY" },
  code: 100,
  subCode: 2388299,
});
assert.equal(evidence?.rejectionReason, "Unknown rejection reason");
assert.equal(evidence?.codes.length, 2);
console.log("communication routing ok");

import assert from "node:assert/strict";
import { communicationIdempotencyKey, leadershipReminderDecision, routeCommunication } from "../src/lib/communications/routing";
import { chooseAcknowledgment } from "../src/lib/finance-team/acknowledgments";
import { chooseKidsChannel } from "../src/lib/communications/kids-parent-notice";
import { interpretProviderApproval, previewTemplate, WHATSAPP_TEMPLATE_CATALOG } from "../src/lib/communications/template-catalog";
import { normalizePreferenceChoices } from "../src/lib/communications/preferences";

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

assert.equal(chooseAcknowledgment({ donorKind: "member", preference: "auto", hasEmail: true, smsAllowed: true }).channel, "in_app");
assert.equal(chooseAcknowledgment({ donorKind: "member", preference: "auto", hasEmail: true, smsAllowed: true, activeApp: false }).channel, "email");
assert.equal(chooseAcknowledgment({ donorKind: "anonymous", preference: "auto", hasEmail: true, smsAllowed: true, activeApp: false }).channel, "none");

assert.equal(chooseKidsChannel({ hasAppChannel: true, smsEnabled: true, paused: false, consented: true, optedOut: false, phone: "+15555550100" }).channel, "app");
assert.equal(chooseKidsChannel({
  hasAppChannel: true, smsEnabled: true, paused: false, consented: true, optedOut: false, phone: "+15555550100",
  preference: "whatsapp", whatsAppEnabled: true, whatsAppReady: true, whatsAppConsented: true,
}).status, "WhatsApp held");

const invitation = WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "visitor_service_invitation");
assert.equal(invitation?.category, "MARKETING");
assert.equal(WHATSAPP_TEMPLATE_CATALOG.filter((item) => item.category === "UTILITY").length, WHATSAPP_TEMPLATE_CATALOG.length - 1);
assert.equal(previewTemplate("Amount {{1}}", { "1": "$1.00" }), "Amount $1.00");
assert.equal(interpretProviderApproval({ status: "approved" }).status, "draft");
assert.equal(interpretProviderApproval({ whatsapp: { status: "approved" }, sid: "HX" + "a".repeat(32) }).status, "approved");
assert.equal(interpretProviderApproval({ whatsapp: { status: "rejected", rejection_reason: "Policy" } }).status, "rejected");
assert.equal(normalizePreferenceChoices([{ purpose: "announcements", channel: "sms", enabled: false }, { purpose: "nope", channel: "sms", enabled: true }]).length, 1);

console.log("communication routing ok");

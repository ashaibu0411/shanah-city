import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chooseKidsChannel, KIDS_WHATSAPP_TEMPLATE_COPY, kidsNoticeCopy, kidsNoticeKey, kidsNoticeLeaks, kidsSmsPurpose, kidsWhatsAppConfigured, kidsWhatsAppTransmissionEnabled } from "../src/lib/communications/kids-parent-notice";
import { memberMatchForPhone, memberNameForPhone, whatsAppKeyword, whatsAppKeywordGrantsConsent, whatsAppRecentDuplicate, whatsAppReplyDecision, whatsAppSpendDecision, whatsAppTemplateBoard, whatsAppWindowOpen, whatsAppWindowRemaining } from "../src/lib/communications/whatsapp-policy";
import { PASTOR_COMMUNICATIONS_AUTHORIZATION } from "../src/lib/communications/pastor-authorization";
import { smsThankYouBody } from "../src/lib/finance-team/acknowledgments";
import {
  acknowledgmentAlreadySettled,
  financeMethodAllowsSms,
  financeSmsAckEnabled,
} from "../src/lib/finance-team/acknowledgments";
import { FINANCE_RECEIPT_TTL_SECONDS, financeReceiptToken, financeReceiptUrl, readFinanceReceiptToken } from "../src/lib/finance-team/receipt-link";

const now = new Date("2026-12-10T18:00:00.000Z");
const recent = new Date(now.getTime() - 60 * 60 * 1000);
const stale = new Date(now.getTime() - 25 * 60 * 60 * 1000);
assert.equal(whatsAppWindowOpen(recent, now), true);
assert.equal(whatsAppWindowOpen(stale, now), false);
assert.equal(whatsAppWindowOpen(null, now), false);
assert.equal(whatsAppWindowRemaining(new Date(now.getTime() + (23 * 60 + 40) * 60 * 1000), now), "23h 40m left");
assert.equal(whatsAppWindowRemaining(new Date(now.getTime() - 1000), now), null);

const blocked = whatsAppReplyDecision({
  repliesEnabled: false,
  senderConfigured: true,
  paused: false,
  whatsAppOptedIn: true,
  whatsAppOptedOut: false,
  lastInboundAt: recent,
  now,
  approvedTemplateSids: [],
});
assert.equal(blocked.ok, false);
assert.match(blocked.reason ?? "", /SMS consent does not authorize/);

const smsOnly = whatsAppReplyDecision({
  repliesEnabled: true,
  senderConfigured: true,
  paused: false,
  whatsAppOptedIn: false,
  whatsAppOptedOut: false,
  lastInboundAt: recent,
  now,
  approvedTemplateSids: [],
});
assert.equal(smsOnly.ok, false);

const session = whatsAppReplyDecision({
  repliesEnabled: true,
  senderConfigured: true,
  paused: false,
  whatsAppOptedIn: true,
  whatsAppOptedOut: false,
  lastInboundAt: recent,
  now,
  approvedTemplateSids: [],
});
assert.equal(session.ok, true);
assert.equal(session.mode, "session");

const closed = whatsAppReplyDecision({
  repliesEnabled: true,
  senderConfigured: true,
  paused: false,
  whatsAppOptedIn: true,
  whatsAppOptedOut: false,
  lastInboundAt: stale,
  now,
  templateSid: "HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  approvedTemplateSids: ["HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],
});
assert.equal(closed.ok, true);
assert.equal(closed.mode, "template");

assert.equal(chooseKidsChannel({ hasAppChannel: true, smsEnabled: true, paused: false, consented: true, optedOut: false, phone: "+16626868894" }).status, "App notification sent");
assert.equal(chooseKidsChannel({ hasAppChannel: false, smsEnabled: false, paused: false, consented: true, optedOut: false, phone: "+16626868894" }).status, "Call parent");
assert.equal(chooseKidsChannel({ hasAppChannel: false, smsEnabled: true, paused: false, consented: false, optedOut: false, phone: "+16626868894" }).status, "SMS consent required");
assert.equal(chooseKidsChannel({ hasAppChannel: false, smsEnabled: true, paused: false, consented: true, optedOut: true, phone: "+16626868894" }).status, "SMS consent required");
const sms = chooseKidsChannel({ hasAppChannel: false, smsEnabled: true, paused: false, consented: true, optedOut: false, phone: "+16626868894" });
assert.equal(sms.channel, "sms");
assert.equal(sms.status, "SMS submitted");
const preferredWhatsApp = chooseKidsChannel({
  hasAppChannel: false,
  smsEnabled: true,
  paused: false,
  consented: true,
  optedOut: false,
  phone: "+16626868894",
  preference: "whatsapp",
  whatsAppEnabled: false,
  whatsAppConsented: true,
});
assert.equal(preferredWhatsApp.channel, "call");
assert.notEqual(preferredWhatsApp.channel, "sms");
const held = chooseKidsChannel({
  hasAppChannel: false,
  smsEnabled: true,
  paused: false,
  consented: true,
  optedOut: false,
  phone: "+16626868894",
  preference: "whatsapp",
  whatsAppEnabled: true,
  whatsAppReady: true,
  whatsAppConsented: true,
});
assert.equal(held.channel, "whatsapp");
assert.equal(held.status, "WhatsApp held");
assert.equal(kidsSmsPurpose("check_in"), "kids_checkin");
assert.equal(kidsSmsPurpose("request"), "kids_contact");
assert.equal(kidsSmsPurpose("pickup"), "kids_contact");
assert.equal(kidsSmsPurpose("urgent"), "kids_contact");
assert.equal(kidsSmsPurpose("checkout"), "kids_checkout");
const templateList = ["check_in", "request", "pickup", "urgent", "checkout"].map((kind, index) => `${kind}=HX${index.toString(16).padStart(32, "a")}`).join(",");
assert.equal(kidsWhatsAppConfigured(templateList), true);
assert.equal(kidsWhatsAppConfigured("check_in=HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), false);
assert.equal(kidsWhatsAppTransmissionEnabled({}), false);
assert.equal(kidsWhatsAppTransmissionEnabled({ COMMUNICATIONS_KIDS_WHATSAPP_ENABLED: "true", TWILIO_WHATSAPP_SENDER: "+17205550123", TWILIO_WHATSAPP_KIDS_TEMPLATE_SIDS: templateList }), true);
const namedTemplates = Object.keys(KIDS_WHATSAPP_TEMPLATE_COPY).map((name, index) => `${name}=HX${index.toString(16).padStart(32, "b")}`).join(",");
assert.equal(kidsWhatsAppConfigured(namedTemplates), true);
for (const copy of Object.values(KIDS_WHATSAPP_TEMPLATE_COPY)) {
  assert.equal(kidsNoticeLeaks(copy, ["Amina", "482913", "peanut"]), false);
  assert.match(copy, /^Shanah Kids:/);
}

const body = kidsNoticeCopy("pickup");
assert.equal(kidsNoticeLeaks(body, ["Amina", "482913", "peanut"]), false);
assert.match(body, /^Shanah Kids:/);
assert.equal(kidsNoticeKey({ kind: "check_in", parentKey: "+16626868894", service: "Sunday Morning", day: "2026-12-13" }), kidsNoticeKey({ kind: "check_in", parentKey: "+16626868894", service: "Sunday Morning", day: "2026-12-13" }));
assert.notEqual(kidsNoticeKey({ kind: "check_in", parentKey: "+16626868894", service: "Sunday Morning", day: "2026-12-13" }), kidsNoticeKey({ kind: "checkout", parentKey: "+16626868894", service: "Sunday Morning", day: "2026-12-13" }));

assert.equal(financeSmsAckEnabled({}), false);
assert.equal(financeSmsAckEnabled({ FINANCE_SMS_ACK_APPROVED: "true" }), true);
assert.equal(acknowledgmentAlreadySettled(["delivered"]), true);
assert.equal(acknowledgmentAlreadySettled(["failed"]), false);
assert.equal(acknowledgmentAlreadySettled(["delivered"], 1), false);
assert.equal(financeMethodAllowsSms("cash"), true);
assert.equal(financeMethodAllowsSms("Cash App"), true);
assert.equal(financeMethodAllowsSms("bank transfer"), true);
assert.equal(financeMethodAllowsSms("stripe"), true);
assert.equal(financeMethodAllowsSms("anedot"), true);
assert.equal(financeMethodAllowsSms("covenant"), false);
const token = financeReceiptToken("fcon-1234", "receipt-secret");
assert.ok(token);
assert.equal(token?.includes("Anonymous"), false);
assert.equal(token?.includes("donor"), false);
assert.equal(readFinanceReceiptToken(token ?? "", "receipt-secret"), "fcon-1234");
assert.equal(readFinanceReceiptToken(token ?? "", "other-secret"), null);
assert.equal(readFinanceReceiptToken(`${token?.slice(0, -1)}x`, "receipt-secret"), null);
assert.equal(readFinanceReceiptToken("fcon-1234.signature", "receipt-secret"), null);
const expired = financeReceiptToken("fcon-1234", "receipt-secret", new Date(Date.now() - (FINANCE_RECEIPT_TTL_SECONDS + 60) * 1000));
assert.equal(readFinanceReceiptToken(expired ?? "", "receipt-secret"), null);
const url = financeReceiptUrl("fcon-1234", "receipt-secret");
assert.match(url ?? "", /\/give\/receipt\?t=/);
assert.equal(url?.includes("@"), false);

const sender = readFileSync(join(process.cwd(), "src/lib/sms-server.ts"), "utf8");
assert.equal(sender.split("Messages.json").length - 1, 1);
const finance = readFileSync(join(process.cwd(), "src/lib/finance-team/workspace-server.ts"), "utf8");
assert.equal(finance.includes("Messages.json"), false);
assert.equal(finance.includes("SMS_SENDING_ENABLED"), false);
assert.match(finance, /FINANCE_SMS_ACK_APPROVED !== "true"/);
assert.match(finance, /sendCategorySms/);
const covenant = readFileSync(join(process.cwd(), "src/lib/covenant-partners/server.ts"), "utf8");
assert.match(covenant, /SMS_SENDING_ENABLED !== "true"/);
const route = readFileSync(join(process.cwd(), "src/app/api/admin/communications/route.ts"), "utf8");
assert.doesNotMatch(route, /Messages\.json|TWILIO_AUTH_TOKEN/);
const vercel = readFileSync(join(process.cwd(), "vercel.json"), "utf8");
assert.equal(vercel.includes("communications-schedule"), false);
const kids = readFileSync(join(process.cwd(), "src/lib/kids-notify-server.ts"), "utf8");
assert.match(kids, /COMMUNICATIONS_KIDS_ENABLED === "true"/);
assert.match(kids, /kidsConsented/);
assert.doesNotMatch(kids, /postTwilioMessage/);
assert.match(kids, /kidsSmsPurpose/);
assert.match(kids, /WhatsApp held/);
assert.equal(whatsAppKeyword("stop"), "stop");
assert.equal(whatsAppKeyword("START"), "start");
assert.equal(whatsAppKeyword("Help"), "help");
assert.equal(whatsAppKeywordGrantsConsent("start"), false);
assert.equal(whatsAppKeywordGrantsConsent("help"), false);
assert.equal(whatsAppKeywordGrantsConsent("stop"), false);
assert.equal(memberNameForPhone("+1 (662) 686-8894", [{ name: "Ada Mensah", phone: "6626868894" }]), "Ada Mensah");
assert.equal(memberNameForPhone("+16626868894", [{ name: "Other", phone: "7202783175" }]), null);
assert.equal(memberMatchForPhone("+17205550111", [
  { id: "older", name: "Alex Example", displayName: "Example Two", phone: "7205550111" },
  { id: "named", name: "Alex Example", displayName: "Man A Gad", phone: "(720) 555-0111" },
], "Man A Gad")?.userId, "named");
const board = whatsAppTemplateBoard({ approvedSids: [], kidsConfigured: "" });
assert.equal(board.unconfigured.length, 5);
assert.equal(board.approved.length, 0);
assert.equal(board.pending.length, 0);
assert.equal(board.rejected.length, 0);
assert.equal(whatsAppSpendDecision({ limitCents: 2500, spentCents: 2490, nextCents: 20 }).allowed, false);
assert.equal(whatsAppRecentDuplicate({ body: "Hello", recentBody: "Hello", recentAt: new Date("2026-12-11T22:00:00Z"), now: new Date("2026-12-11T22:00:30Z") }), true);
assert.match(PASTOR_COMMUNICATIONS_AUTHORIZATION.carrierApproval, /No later carrier approval/);
assert.doesNotMatch(smsThankYouBody("https://shanahcity.org/give/receipt?t=abc"), /please give|donate now|make a gift/i);
const inbound = readFileSync(join(process.cwd(), "src/app/api/twilio/inbound/route.ts"), "utf8");
assert.match(inbound, /whatsAppKeyword/);
assert.doesNotMatch(inbound, /optedIn: true/);
const quiet = readFileSync(join(process.cwd(), "src/app/api/cron/finance-sms-quiet-hours/route.ts"), "utf8");
assert.match(quiet, /releaseQueuedFinanceSms/);
assert.match(vercel, /finance-sms-quiet-hours/);

console.log("ministry communications ok");

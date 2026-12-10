import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { campaignSaveStatus, canCancelCampaign, resolveCommunicationsAccess, transmissionPermissions } from "../src/lib/communications/access";
import { buildChurchContactVcard } from "../src/lib/communications/church-contact";
import { composeOutboundSms, communicationsBulkEnabled, communicationsIndividualEnabled, communicationsSchedulerEnabled, communicationsTransmissionEnabled, SMS_BRAND } from "../src/lib/communications/sms-compose";
import { denverLocalToDate } from "../src/lib/communications/server";
import { resolvePageBackLink } from "../src/lib/page-back-navigation";
import { COMMUNICATION_TEMPLATES } from "../src/lib/communications/templates";

const repeated = "Shanah City — Church announcement: SMS System Test. Shanah City: This is a test of our new church SMS notification system. God bless you! Reply STOP to opt out. Reply STOP to opt out or HELP for help.";
const cleaned = composeOutboundSms(repeated);
assert.equal(cleaned.body, `${SMS_BRAND}: This is a test of our new church SMS notification system. God bless you! Reply STOP to opt out.`);
assert.equal(cleaned.body.split(SMS_BRAND).length - 1, 1);
assert.equal(SMS_BRAND, "SHANAH CITY");
assert.equal(cleaned.body.match(/Reply STOP/gi)?.length, 1);
assert.equal(cleaned.body.includes("SMS System Test"), false);
assert.equal(composeOutboundSms(cleaned.body).body, cleaned.body);

const named = composeOutboundSms("Ada Mensah, we saved you a seat on Sunday.");
assert.match(named.body, /Ada Mensah/);
assert.equal(named.encoding, "gsm");
assert.equal(named.segments, 1);

const curly = composeOutboundSms("We’ll see you Sunday…");
assert.equal(curly.body.includes("’"), false);
assert.equal(curly.body.includes("…"), false);
assert.equal(curly.encoding, "gsm");

const preserved = composeOutboundSms("Яна, welcome.");
assert.match(preserved.body, /Яна/);
assert.equal(preserved.encoding, "unicode");

assert.equal(communicationsTransmissionEnabled({}), false);
assert.equal(communicationsTransmissionEnabled({ SMS_SENDING_ENABLED: "true" }), false);
assert.equal(communicationsTransmissionEnabled({ COMMUNICATIONS_TRANSMISSION_ENABLED: "true", SMS_SENDING_ENABLED: "true" }), true);
assert.equal(communicationsSchedulerEnabled({}), false);
assert.equal(communicationsIndividualEnabled({}), false);
assert.equal(communicationsIndividualEnabled({ COMMUNICATIONS_INDIVIDUAL_ENABLED: "true" }), true);
assert.equal(communicationsBulkEnabled({ COMMUNICATIONS_INDIVIDUAL_ENABLED: "true" }), false);

const member = resolveCommunicationsAccess({ signedIn: true, seniorPastor: false, administrator: false, ledGroupIds: [] });
assert.equal(member.allowed, false);
assert.equal(member.canSend, false);
const leader = resolveCommunicationsAccess({ signedIn: true, seniorPastor: false, administrator: false, ledGroupIds: ["group-men-legacy"] });
assert.equal(leader.role, "ministry_leader");
assert.equal(leader.canManageTemplates, false);
assert.deepEqual(leader.audienceGroupIds, ["group-men-legacy"]);
const pastor = resolveCommunicationsAccess({ signedIn: true, seniorPastor: true, administrator: true, ledGroupIds: [] });
assert.equal(pastor.canEditSettings, true);
assert.equal(pastor.canSend, false);
assert.equal(campaignSaveStatus("scheduled", "ministry_leader"), "pending_approval");
assert.equal(campaignSaveStatus("scheduled", "administrator"), "pending_approval");
assert.equal(campaignSaveStatus("scheduled", "senior_pastor"), "scheduled");
assert.equal(campaignSaveStatus("draft", "administrator"), "draft");
assert.equal(canCancelCampaign("scheduled"), true);
assert.equal(canCancelCampaign("paused"), true);
assert.equal(canCancelCampaign("completed"), false);
const pastorSend = transmissionPermissions("senior_pastor", {
  individualEnabled: false, groupEnabled: false, bulkEnabled: false, schedulerEnabled: false,
  paused: false, limitApproved: true, individualDisabled: false, groupDisabled: false, bulkDisabled: false, scheduleDisabled: false,
});
assert.equal(pastorSend.canSendIndividual, false);
assert.equal(pastorSend.canSendBulk, false);
assert.equal(pastorSend.canScheduleSend, false);
assert.equal(pastorSend.approvalTransmits, false);
assert.equal(resolvePageBackLink("/admin/communications"), null);

const winter = denverLocalToDate("2026-12-09T18:00");
const summer = denverLocalToDate("2026-06-15T18:00");
assert.equal(winter?.toISOString(), "2026-12-10T01:00:00.000Z");
assert.equal(summer?.toISOString(), "2026-06-16T00:00:00.000Z");
assert.equal(COMMUNICATION_TEMPLATES.some((item) => /covenant|fundraising/i.test(item.body)), false);

const kids = composeOutboundSms("Shanah Kids: Please contact the Kids Ministry desk.");
assert.match(kids.body, /^Shanah Kids:/);
assert.equal(kids.body.includes(SMS_BRAND), false);
assert.equal(kids.body.match(/Reply STOP/gi)?.length, 1);

const root = process.cwd();
const logo = readFileSync(join(root, "public/shanah-city-logo.png")).toString("base64");
const card = buildChurchContactVcard(logo);
assert.match(card, /FN:SHANAH CITY/);
assert.match(card, /ORG:Shanah City Church/);
assert.match(card, /TEL;TYPE=CELL:\+16626868894/);
assert.match(card, /TEL;TYPE=WORK:\+17202783175/);
assert.match(card, /EMAIL;TYPE=INTERNET:admin@shanahcity.org/);
assert.match(card, /URL:https:\/\/shanahcity.org/);
assert.match(card, /PHOTO;ENCODING=b;TYPE=PNG:iVBORw0KGgo/);
assert.equal(card.includes("720-278-3175"), false);
for (const line of card.split("\r\n")) assert.ok(line.length <= 75, line.slice(0, 40));
const contactRoute = readFileSync(join(root, "src/app/church-contact.vcf/route.ts"), "utf8");
const contactHeaders = readFileSync(join(root, "src/lib/communications/church-contact-response.ts"), "utf8");
assert.match(contactHeaders, /text\/vcard/);
assert.match(contactHeaders, /inline/);
assert.match(contactHeaders, /attachment/);
assert.match(contactHeaders, /fileName/);
assert.doesNotMatch(contactRoute, /prisma|Messages\.json|recordSmsConsent/);
const contactButton = readFileSync(join(root, "src/components/communications/SaveChurchContact.tsx"), "utf8");
assert.match(contactButton, /Download Contact/);
assert.match(contactButton, /openChurchContact/);
assert.match(contactButton, /Have you finished saving the Shanah City contact/);
assert.match(contactButton, /Yes, I saved it/);
assert.match(contactButton, /result !== "failed"/);
assert.doesNotMatch(readFileSync(join(root, "src/app/admin/communications/workspace.tsx"), "utf8"), /href="\/api\/church-contact"/);

const route = readFileSync(join(root, "src/app/api/admin/communications/route.ts"), "utf8");
assert.doesNotMatch(route, /Messages\.json/);
assert.doesNotMatch(route, /sendPastorTestSms/);
assert.doesNotMatch(route, /executeDispatch/);
const sms = readFileSync(join(root, "src/lib/sms-server.ts"), "utf8");
assert.match(sms, /idempotencyKey/);
assert.match(sms, /Confirm an intentional resend/);
assert.match(sms, /opted-out number cannot be texted/);
const finance = readFileSync(join(root, "src/lib/finance-team/workspace-server.ts"), "utf8");
assert.match(finance, /FINANCE_SMS_ACK_APPROVED !== "true"/);
const covenant = readFileSync(join(root, "src/lib/covenant-partners/server.ts"), "utf8");
assert.match(covenant, /SMS_SENDING_ENABLED !== "true"/);

console.log("communications-center.test.ts OK");

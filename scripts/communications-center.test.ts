import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { campaignSaveStatus, canCancelCampaign, resolveCommunicationsAccess } from "../src/lib/communications/access";
import { composeOutboundSms, communicationsSchedulerEnabled, communicationsTransmissionEnabled } from "../src/lib/communications/sms-compose";
import { denverLocalToDate } from "../src/lib/communications/server";
import { COMMUNICATION_TEMPLATES } from "../src/lib/communications/templates";

const repeated = "Shanah City — Church announcement: SMS System Test. Shanah City: This is a test of our new church SMS notification system. God bless you! Reply STOP to opt out. Reply STOP to opt out or HELP for help.";
const cleaned = composeOutboundSms(repeated);
assert.equal(cleaned.body, "Shanah City: This is a test of our new church SMS notification system. God bless you! Reply STOP to opt out.");
assert.equal(cleaned.body.split("Shanah City").length - 1, 1);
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
assert.equal(campaignSaveStatus("scheduled", "senior_pastor"), "scheduled");
assert.equal(canCancelCampaign("scheduled"), true);
assert.equal(canCancelCampaign("completed"), false);

const winter = denverLocalToDate("2026-12-09T18:00");
const summer = denverLocalToDate("2026-06-15T18:00");
assert.equal(winter?.toISOString(), "2026-12-10T01:00:00.000Z");
assert.equal(summer?.toISOString(), "2026-06-16T00:00:00.000Z");
assert.equal(COMMUNICATION_TEMPLATES.some((item) => /covenant|fundraising/i.test(item.body)), false);

const root = process.cwd();
const route = readFileSync(join(root, "src/app/api/admin/communications/route.ts"), "utf8");
assert.doesNotMatch(route, /Messages\.json/);
assert.doesNotMatch(route, /sendPastorTestSms/);
const sms = readFileSync(join(root, "src/lib/sms-server.ts"), "utf8");
assert.match(sms, /idempotencyKey/);
assert.match(sms, /Confirm an intentional resend/);
assert.match(sms, /opted-out number cannot be texted/);
const finance = readFileSync(join(root, "src/lib/finance-team/workspace-server.ts"), "utf8");
assert.match(finance, /FINANCE_SMS_ACK_APPROVED !== "true"/);
const covenant = readFileSync(join(root, "src/lib/covenant-partners/server.ts"), "utf8");
assert.match(covenant, /SMS_SENDING_ENABLED !== "true"/);

console.log("communications-center.test.ts OK");

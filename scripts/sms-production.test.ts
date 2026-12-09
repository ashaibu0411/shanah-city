import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  classifySmsKeyword,
  mapTwilioMessageStatus,
  messagingIdentityMatches,
  nextDeliveryStatus,
  pastorTestSendingAuthorized,
  smsSegmentCount,
  startRestoresConsent,
} from "../src/lib/sms-policy";

assert.equal(classifySmsKeyword("stop please"), "stop");
assert.equal(classifySmsKeyword("Hello", "STOP"), "stop");
assert.equal(classifySmsKeyword("START"), "start");
assert.equal(classifySmsKeyword("HELP"), "help");
assert.equal(classifySmsKeyword("See you Sunday"), "ignored");
assert.equal(startRestoresConsent(), false);

assert.equal(mapTwilioMessageStatus("accepted"), "queued");
assert.equal(mapTwilioMessageStatus("delivered"), "delivered");
assert.notEqual(mapTwilioMessageStatus("accepted"), "delivered");
assert.equal(nextDeliveryStatus("sent", "queued"), "sent");
assert.equal(nextDeliveryStatus("sent", "delivered"), "delivered");
assert.equal(nextDeliveryStatus("delivered", "failed"), "delivered");
assert.equal(nextDeliveryStatus("queued", "suppressed"), "suppressed");

assert.equal(smsSegmentCount("Hello").segments, 1);
assert.equal(smsSegmentCount("Hello 🙂").encoding, "unicode");
assert.equal(messagingIdentityMatches({ accountSid: "AC", messagingServiceSid: "MG" }, { accountSid: "AC", messagingServiceSid: "MG" }), true);
assert.equal(messagingIdentityMatches({ accountSid: "OTHER", messagingServiceSid: "MG" }, { accountSid: "AC", messagingServiceSid: "MG" }), false);
assert.equal(pastorTestSendingAuthorized({}), false);
assert.equal(pastorTestSendingAuthorized({ SMS_SENDING_ENABLED: "true", SMS_PASTOR_TEST_SENDING: "true" }), true);

const root = process.cwd();
const inbound = readFileSync(join(root, "src/app/api/twilio/inbound/route.ts"), "utf8");
assert.match(inbound, /whatsapp:/);
assert.match(inbound, /WhatsApp opt-outs must never mutate SMS consent/);
assert.match(inbound, /whatsAppContactState/);
assert.match(inbound, /<Response><\/Response>/);
assert.doesNotMatch(inbound, /<Message>/);

const status = readFileSync(join(root, "src/app/api/twilio/status/route.ts"), "utf8");
assert.match(status, /whatsapp:/);
assert.doesNotMatch(status, /whatsAppContactState/);
assert.doesNotMatch(status, /smsConsentEvent/);

const server = readFileSync(join(root, "src/lib/sms-server.ts"), "utf8");
assert.match(server, /Do not clear STOP or create consent/);
assert.match(server, /status: "queued"/);
assert.match(server, /web_opt_in/);

const pastor = readFileSync(join(root, "src/app/api/admin/sms-test/route.ts"), "utf8");
assert.match(pastor, /isSeniorPastorUser/);
assert.match(pastor, /Test sending is not authorized/);
assert.doesNotMatch(pastor, /Messages\.json/);
assert.doesNotMatch(pastor, /TWILIO_AUTH_TOKEN/);

const covenant = readFileSync(join(root, "src/lib/covenant-partners/server.ts"), "utf8");
assert.match(covenant, /SMS_SENDING_ENABLED !== "true"/);

console.log("sms-production.test.ts OK");

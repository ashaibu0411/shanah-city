import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SMS_CONSENT_CAMPAIGN_DESCRIPTION, SMS_CONSENT_CAMPAIGN_SID, SMS_CONSENT_DISCLOSURE_TEXT, SMS_CONSENT_DISCLOSURE_VERSION, SMS_KIDS_SAMPLE_MESSAGE, smsConsentCoversKids, smsConsentPurposeSummary } from "../src/lib/sms-consent-copy";

const root = process.cwd();

const page = readFileSync(join(root, "src/app/sms-consent/page.tsx"), "utf8");
assert.doesNotMatch(page, /GuestCaptureForm/);
assert.match(page, /SmsConsentForm/);
assert.match(page, /unchecked by default/i);
assert.match(page, /In-person opt-in/i);

const form = readFileSync(join(root, "src/components/sms/SmsConsentForm.tsx"), "utf8");
assert.match(form, /useState\(false\)/);
assert.match(form, /No thanks/);
assert.doesNotMatch(form, /disabled=\{loading \|\| !consent\}/);
assert.match(form, /SMS_CONSENT_DISCLOSURE_TEXT/);
assert.match(form, /href="\/privacy"/);
assert.match(form, /href="\/terms"/);

const api = readFileSync(join(root, "src/app/api/sms-consent/route.ts"), "utf8");
assert.match(api, /subscribeSmsFromPublicForm/);
assert.doesNotMatch(api, /addGuestSubmission/);

const sms = readFileSync(join(root, "src/lib/sms-server.ts"), "utf8");
assert.match(sms, /subscribeSmsFromPublicForm/);
assert.match(sms, /does not create guest/);

const middleware = readFileSync(join(root, "src/middleware.ts"), "utf8");
assert.match(middleware, /\/sms-consent/);
assert.match(middleware, /x-shanah-standalone-public/);

const layout = readFileSync(join(root, "src/app/layout.tsx"), "utf8");
assert.match(layout, /PublicComplianceChrome/);
assert.match(layout, /standalonePublic/);

const footer = readFileSync(join(root, "src/components/church-site/ChurchSiteFrame.tsx"), "utf8");
assert.match(footer, /href="\/sms-consent"/);

assert.match(SMS_CONSENT_DISCLOSURE_TEXT, /Reply STOP/);
assert.match(SMS_CONSENT_DISCLOSURE_TEXT, /not a condition of membership, account registration, donations, event participation or receiving church services/);
assert.equal(SMS_CONSENT_DISCLOSURE_VERSION, "2026-12-10");
assert.match(SMS_CONSENT_DISCLOSURE_TEXT, /children's ministry notifications, including check-in, checkout, pickup, and parent assistance/);
assert.equal(SMS_CONSENT_CAMPAIGN_SID, "CM1d112aec97f24792a1064965d7df4ff2");
assert.match(SMS_CONSENT_CAMPAIGN_DESCRIPTION, /children's ministry notifications/);
assert.match(SMS_KIDS_SAMPLE_MESSAGE, /Reply STOP to unsubscribe/);
assert.equal(smsConsentCoversKids({ disclosureVersion: "2026-12-01", source: "sms-consent-page|shanah-city-church-sms:announcements,events,ministry-updates,visitor-follow-up" }), false);
assert.equal(smsConsentCoversKids({ disclosureVersion: "2026-12-10", source: "sms-consent-page|shanah-city-church-sms:announcements,events,ministry-updates,visitor-follow-up,childrens-ministry" }), true);
assert.match(smsConsentPurposeSummary({ active: true, disclosureVersion: "2026-12-01", source: "sms-consent-page" }), /not included/);
assert.match(smsConsentPurposeSummary({ active: true, disclosureVersion: "2026-12-10" }), /children's ministry notifications/);
assert.doesNotMatch(sms, /smsConsentEvent\.update/);
assert.doesNotMatch(sms, /SMS consent checkbox is required/);

console.log("sms-consent-compliance.test.ts OK");
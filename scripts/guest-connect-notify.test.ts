import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync("src/app/api/guests/route.ts", "utf8");
const notify = readFileSync("src/lib/guest-submission-notify-server.ts", "utf8");
const email = readFileSync("src/lib/email-server.ts", "utf8");
const schema = readFileSync("prisma/schema.prisma", "utf8");

assert.match(schema, /adminEmailStatus/);
assert.match(api, /deliverGuestSubmissionNotifications/);
assert.match(api, /retry-notifications/);
assert.match(notify, /sendGuestConnectAdminEmail/);
assert.match(notify, /dispatchFormSubmissionNotifications/);
assert.match(email, /sendGuestConnectAdminEmail/);
const guestConnectEmailBlock = email.slice(
  email.indexOf("export async function sendGuestConnectAdminEmail"),
  email.indexOf("export async function sendGuestConnectAcknowledgmentEmail"),
);
assert.doesNotMatch(guestConnectEmailBlock, /replyTo: input\.email/);
assert.doesNotMatch(notify, /wantsPrayer/);

console.log("guest connect notify guards OK");
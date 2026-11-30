import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_FORM_NOTIFICATION_RULES } from "../src/lib/form-notification-defaults";
import { FORM_NOTIFICATION_TYPES } from "../src/lib/form-notification-types";

const dispatch = readFileSync("src/lib/form-notification-dispatch-server.ts", "utf8");
const guest = readFileSync("src/lib/guest-submission-notify-server.ts", "utf8");
const schema = readFileSync("prisma/schema.prisma", "utf8");

assert.match(schema, /model FormNotificationRule/);
assert.match(schema, /model FormNotificationDelivery/);
assert.match(dispatch, /recordPushInboxItem/);
assert.match(dispatch, /sendPushToUsersWithPushEnabled/);
assert.match(dispatch, /idempotencyKey/);
assert.match(guest, /dispatchFormSubmissionNotifications/);

assert.equal(DEFAULT_FORM_NOTIFICATION_RULES.length, FORM_NOTIFICATION_TYPES.length);

console.log("form-notification-system.test.ts OK");
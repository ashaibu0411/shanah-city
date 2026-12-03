import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { messagingUnreadFromItems } from "../src/lib/notification-server";

const source = readFileSync(path.join(process.cwd(), "src/lib/notification-server.ts"), "utf8");
assert.match(
  source,
  /useDatabase\(\) \? getPushInboxItems\(userId\) : \[\]/,
  "push inbox is queried only when the database is configured",
);

const summary = messagingUnreadFromItems([
  { type: "direct_message", href: "/messages?thread=dm-1", count: 2 },
  { type: "group_chat", href: "/messages?group=g-1", groupId: "g-1", count: 3 },
  { type: "push", href: "/devotions", count: 1 },
  { type: "community", href: "/community", count: 4 },
]);

assert.equal(summary.directMessagesUnread, 2);
assert.equal(summary.groupChatUnread, 3);
assert.equal(summary.chatUnread.length, 2);
assert.equal(summary.chatUnread[1]?.groupId, "g-1");
assert.ok(summary.chatUnread.every((item) => item.type === "direct_message" || item.type === "group_chat"));

console.log("notification-inbox-mode.test.ts OK");

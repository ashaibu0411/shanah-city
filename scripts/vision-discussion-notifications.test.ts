import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { visionDiscussionRecipients, visionFeedbackRecipients, visionFeedbackInboxKey, visionCommentHref, visionFeedbackNotification, classifyVisionPush } from "../src/lib/vision-review-notifications";

const pastor = "synthetic-pastor";
const youngAdults = ["synthetic-reviewer-a", "synthetic-reviewer-b", "synthetic-reviewer-c"];
const kids = ["synthetic-kids-reviewer"];
assert.deepEqual(visionDiscussionRecipients({authorId: youngAdults[0], seniorPastorUserId: pastor, assignedUserIds: [...youngAdults, youngAdults[1], pastor]}), [pastor, youngAdults[1], youngAdults[2]]);
assert.deepEqual(visionDiscussionRecipients({authorId: pastor, seniorPastorUserId: pastor, assignedUserIds: youngAdults}), youngAdults);
assert.deepEqual(visionDiscussionRecipients({authorId: youngAdults[0], seniorPastorUserId: null, assignedUserIds: [youngAdults[0]]}), []);
assert.ok(!visionDiscussionRecipients({authorId: youngAdults[0], seniorPastorUserId: pastor, assignedUserIds: youngAdults}).includes(kids[0]));
assert.deepEqual(visionFeedbackRecipients({authorId: youngAdults[0], ownerId: pastor, seniorPastorUserId: pastor}), [pastor]);
assert.notEqual(visionFeedbackInboxKey("comment-1", youngAdults[1]), visionFeedbackInboxKey("comment-2", youngAdults[1]));
assert.notEqual(visionFeedbackInboxKey("comment-1", youngAdults[1]), visionFeedbackInboxKey("comment-1", youngAdults[2]));
assert.equal(visionCommentHref("young-adults", "comment-1"), "/leadership/vision/young-adults?comment=comment-1");
assert.deepEqual(visionFeedbackNotification("Reviewer A", "Young Adults"), { title: "2027 Vision feedback", body: "Reviewer A submitted feedback on Young Adults." });
assert.equal(classifyVisionPush({sent:0, deliveredUsers:0, failedUsers:0, errors:[], configured:true, skippedPrefUsers:1, skippedNoDeviceUsers:0}).outcome,"preference");

const route = readFileSync("src/app/api/vision/plans/route.ts", "utf8");
const comment = route.slice(route.indexOf('if (action === "comment")'), route.indexOf('if (!isOwner) return deny();', route.indexOf('if (action === "comment")')));
assert.match(comment, /canReadVision\(planId, user.id, isOwner\)/);
assert.match(comment, /notifyVisionFeedbackSubmitted\(\{ planId, authorId: user.id, authorName: user.name, commentId: comment.id \}\)/);
assert.doesNotMatch(comment, /notifyVisionLeader/);
const server = readFileSync("src/lib/vision-review-notifications-server.ts", "utf8");
const live = server.slice(server.indexOf("export async function notifyVisionFeedbackSubmitted"), server.indexOf("async function markInboxOnly"));
assert.match(live, /where: \{ planId: plan.id \}, select: \{ userId: true \}/);
assert.ok(live.indexOf("prisma.pushInboxItem.createMany") < live.indexOf("await deliverOwnerPush"));
assert.match(live, /skipDuplicates: true/);
assert.match(server, /sendPushToUsersWithPushEnabled/);
assert.match(server, /planId_userId: \{ planId: input.planId, userId: input.userId \}/);
const recovery = server.slice(server.indexOf("export async function recoverMissingVisionFeedbackNotifications"), server.indexOf("export async function retryVisionFeedbackPushes"));
assert.doesNotMatch(recovery, /visionDiscussionRecipients/);
console.log("Vision shared discussion recipient, deep-link, preference, deduplication and privacy contracts passed.");

const hub = readFileSync("src/components/vision/VisionCenterHub.tsx", "utf8");
const detailPage = readFileSync("src/app/leadership/vision/[planId]/page.tsx", "utf8");
assert.match(detailPage, /query.view === "discussion" \|\| Boolean\(commentId\)/);
assert.match(detailPage, /encodeURIComponent\(nextPath\)/, "Sign-in retains the comment destination");
assert.match(hub, /\{discussion && <section id="vision-feedback"/);
assert.match(hub, /\{!discussion && <>/);
assert.match(hub, /Number\(b.id === focusedComment\) - Number\(a.id === focusedComment\)/);
assert.match(hub, /showComposer && replyToId === c.id && feedbackForm/);
assert.match(hub, /Search discussion/);
assert.match(hub, /Filter discussion/);
assert.match(route, /visionComment.findFirst\(\{ where: \{ id: commentId, planId \} \}\)/);
console.log("Dedicated discussion navigation and scoped older-comment contract passed.");

// Execute the real server delivery orchestration with only synthetic persistence
// and a fake push transport. This never imports a production DB or provider.
import ts from "typescript";
import { runInNewContext } from "node:vm";
import * as visionNotifications from "../src/lib/vision-review-notifications.ts";

async function verifySyntheticDelivery() {
  const inbox = new Map<string, { userId: string; href: string }>();
  const audit: Array<{ detail: string }> = [];
  const pushCalls: string[] = [];
  const assignments = new Set(youngAdults);
  const empty = (configured = true) => ({
    sent: 0, deliveredUsers: 0, failedUsers: 0, skippedNoDeviceUsers: 0, skippedPrefUsers: 0, configured, errors: [],
  });
  const fakeDb = {
    visionPlan: { findUnique: async () => ({ id: "young-adults", title: "Young Adults", createdById: pastor }) },
    visionAssignment: {
      findMany: async ({ where }: { where: { planId: string } }) => {
        assert.equal(where.planId, "young-adults");
        return [...assignments].map(userId => ({ userId }));
      },
      findUnique: async ({ where }: { where: { planId_userId: { planId: string; userId: string } } }) => {
        assert.equal(where.planId_userId.planId, "young-adults");
        return assignments.has(where.planId_userId.userId) ? { id: "synthetic-assignment" } : null;
      },
    },
    pushInboxItem: { createMany: async ({ data, skipDuplicates }: { data: Array<{ userId: string; href: string; dedupeKey: string }>; skipDuplicates: boolean }) => {
      assert.equal(skipDuplicates, true);
      let count = 0;
      for (const item of data) if (!inbox.has(item.dedupeKey)) { inbox.set(item.dedupeKey, item); count++; }
      return { count };
    } },
    visionAuditEvent: {
      findMany: async ({ where }: { where: { detail: { contains: string } } }) => audit.filter(row => row.detail.includes(where.detail.contains)).reverse(),
      create: async ({ data }: { data: { detail: string } }) => { audit.push(data); return data; },
    },
  };
  const modules: Record<string, unknown> = {
    "@/lib/db": { prisma: fakeDb },
    "@/lib/pastoral-roles-server": { getPastoralRoleAssignments: async () => ({ seniorPastorUserId: pastor }) },
    "@/lib/push-delivery-utils": { emptyPushDeliveryResult: empty },
    "@/lib/use-database": { useDatabase: () => true },
    "@/lib/vision-review-notifications": visionNotifications,
    "@/lib/push-server": { sendPushToUsersWithPushEnabled: async ([id]: string[], payload: { url: string }, options: { inboxDedupeKey: string }) => {
      assert.equal(inbox.size, 3, "all recipient inbox rows persist before push");
      assert.equal(payload.url, "/leadership/vision/young-adults?comment=comment-1");
      assert.ok(inbox.has(options.inboxDedupeKey));
      pushCalls.push(id);
      if (id === youngAdults[1]) return { ...empty(), skippedPrefUsers: 1 };
      if (id === youngAdults[2]) return { ...empty(), failedUsers: 1, errors: ["synthetic transport failure"] };
      return { ...empty(), sent: 1, deliveredUsers: 1 };
    } },
  };
  const exports: Record<string, unknown> = {};
  runInNewContext(ts.transpileModule(server, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, console, require: (name: string) => { assert.ok(name in modules, "unexpected module " + name); return modules[name]; } });
  const notify = exports.notifyVisionFeedbackSubmitted as (input: { planId: string; authorId: string; authorName: string; commentId: string }) => Promise<unknown>;
  const input = { planId: "young-adults", authorId: youngAdults[0], authorName: "Synthetic reviewer A", commentId: "comment-1" };
  await notify(input);
  assert.deepEqual(pushCalls, [pastor, youngAdults[1], youngAdults[2]]);
  assert.deepEqual([...inbox.values()].map(row => row.userId), [pastor, youngAdults[1], youngAdults[2]]);
  assert.ok([...inbox.values()].every(row => row.href.endsWith("?comment=comment-1")));
  assert.deepEqual(audit.map(row => JSON.parse(row.detail).outcome), ["accepted", "preference", "retry"]);
  await notify(input);
  assert.equal(inbox.size, 3, "duplicate call preserves exactly one inbox item per recipient");
  assert.deepEqual(pushCalls, [pastor, youngAdults[1], youngAdults[2], youngAdults[2]], "only retryable transport failures repeat");
  const retry = exports.retryVisionFeedbackPushes as () => Promise<unknown>;
  assignments.delete(youngAdults[2]);
  // The fake database can return all audit records for retry's wider query.
  fakeDb.visionAuditEvent.findMany = async () => [...audit].reverse().map(row => ({ ...row, planId: "young-adults", actorId: youngAdults[0], createdAt: new Date() }));
  await retry();
  assert.equal(pushCalls.length, 4, "revoked reviewer receives no additional push");
  assert.equal(JSON.parse(audit.at(-1)!.detail).outcome, "access-revoked");
  console.log("Actual Vision notification orchestration passed isolated inbox, transport, preference, retry and revocation checks.");
}
verifySyntheticDelivery().catch(error => { console.error(error); process.exitCode = 1; });

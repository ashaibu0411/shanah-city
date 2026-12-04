import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { selectCurrentDeviceRegistrations } from "../src/lib/push-device-selection";
import { buildVisionHistory } from "../src/lib/vision-history";

const secretUser = "user_cm123secret";
const dedupeKey = "vision-deadline:plan:initial:" + secretUser;
const suggestion = "Add a Wednesday prayer night before the outreach month.";
const history = buildVisionHistory({
  people: [{ id: "pastor-1", name: "Pastor Ama" }],
  comments: [{
    id: "comment-1",
    authorName: "Pastor Kwame",
    body: suggestion,
    decision: "accepted",
    decidedAt: "2026-12-04T18:30:00.000Z",
    decidedById: "pastor-1",
  }],
  audits: [
    {
      id: "audit-accepted",
      actorId: "pastor-1",
      action: "idea-accepted",
      detail: "comment-1",
      createdAt: "2026-12-04T18:30:00.000Z",
    },
    {
      id: "audit-reminder",
      actorId: "pastor-1",
      action: "vision-review-reminder",
      createdAt: "2026-12-04T06:00:00.000Z",
      detail: JSON.stringify({
        slot: "initial",
        key: dedupeKey,
        userId: secretUser,
        eligible: 4,
        sentInbox: 4,
        deliveredUsers: 4,
        acceptedByPushProviders: 52,
        failedUsers: 0,
        skippedNoDeviceUsers: 0,
        skippedPrefUsers: 0,
        configured: true,
      }),
    },
    {
      id: "audit-feedback",
      actorId: secretUser,
      action: "vision-feedback-push",
      createdAt: "2026-12-03T20:00:00.000Z",
      detail: JSON.stringify({
        key: "vision-feedback:comment-1:" + secretUser,
        userId: secretUser,
        title: "2027 Vision feedback",
        body: "Pastor Kwame submitted feedback on 2027 Master Vision.",
        href: "/leadership/vision/plan-1?comment=comment-1",
        outcome: "accepted",
        terminal: true,
      }),
    },
    {
      id: "audit-assigned",
      actorId: "pastor-1",
      action: "assigned",
      detail: secretUser,
      createdAt: "2026-12-02T15:00:00.000Z",
    },
    {
      id: "audit-unknown",
      actorId: secretUser,
      action: "mystery_internal_event",
      detail: secretUser,
      createdAt: "2026-12-01T15:00:00.000Z",
    },
  ],
});

const visible = JSON.stringify({ pastoral: history.pastoral, notifications: history.notifications });
assert.equal(visible.includes(secretUser), false);
assert.equal(visible.includes(dedupeKey), false);
assert.equal(visible.includes("vision-feedback:"), false);
assert.equal(visible.includes("acceptedByPushProviders"), false);
assert.equal(visible.includes("mystery_internal_event"), false);
assert.equal(visible.includes("\"userId\""), false);

const accepted = history.pastoral.find(entry => entry.title === "Suggestion accepted");
assert.ok(accepted);
assert.equal(accepted?.lines.includes(suggestion), true);
assert.equal(accepted?.lines.some(line => line.includes("Pastor Kwame")), true);
assert.equal(accepted?.lines.some(line => line.includes("Pastor Ama")), true);
assert.equal(accepted?.suggestionId, "comment-1");
assert.equal(accepted?.linkLabel, "View suggestion");

const reminder = history.notifications.find(entry => entry.title === "Deadline reminder");
assert.ok(reminder);
assert.equal(reminder?.lines.some(line => line.includes("4 reviewers")), true);
assert.equal(reminder?.lines.some(line => line.includes("No failures reported.")), true);
assert.equal(reminder?.lines.some(line => line.includes("52")), false);

const feedback = history.notifications.find(entry => entry.title === "Feedback notification");
assert.equal(feedback?.href, "/leadership/vision/plan-1?comment=comment-1");
assert.equal(feedback?.lines.some(line => line.includes("Pastor Kwame")), true);

const invited = history.pastoral.find(entry => entry.title === "Reviewer invited");
assert.equal(invited?.lines.join(" ").includes(secretUser), false);
assert.equal(history.pastoral.some(entry => entry.title === "Leadership update"), true);

const now = new Date("2026-12-04T18:00:00.000Z");
const selected = selectCurrentDeviceRegistrations([
  { platform: "android", updatedAt: "2026-08-22T00:00:00.000Z", token: "old-a" },
  { platform: "android", updatedAt: "2026-12-03T00:00:00.000Z", token: "new-a" },
  { platform: "android", updatedAt: "2026-12-04T00:00:00.000Z", token: "new-b" },
  { platform: "ios", updatedAt: "2026-09-15T00:00:00.000Z", token: "only-ios" },
], 30, now);
assert.deepEqual(selected.map(item => item.token).sort(), ["new-a", "new-b", "only-ios"]);

const hub = readFileSync("src/components/vision/VisionCenterHub.tsx", "utf8");
const route = readFileSync("src/app/api/vision/plans/route.ts", "utf8");
assert.match(hub, /VisionApprovalHistory/);
assert.doesNotMatch(hub, /entry\.detail/);
assert.match(route, /audits: isOwner \?/);

console.log("Vision history checks passed.");

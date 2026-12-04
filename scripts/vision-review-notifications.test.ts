import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  VISION_REVIEW_REMINDER_BODY,
  VISION_REVIEW_REMINDER_TITLE,
  classifyVisionPush,
  dueVisionReviewReminderSlots,
  outstandingReviewerIds,
  reviewerHasSubmitted,
  visionCommentHref,
  visionDeadlineInboxKey,
  visionFeedbackInboxKey,
  visionFeedbackNotification,
  visionFeedbackRecipients,
  visionManualReminderSlot,
  visionPushAttemptLimitReached,
} from "../src/lib/vision-review-notifications";

const privateSuggestion = "Move the March retreat to the second weekend and raise the budget.";

assert.equal(VISION_REVIEW_REMINDER_TITLE, "2027 Vision Review — Deadline Reminder");
assert.equal(
  VISION_REVIEW_REMINDER_BODY,
  "Please complete your review and submit your suggestions for our 2027 Vision by Sunday, December 6, 2026. Your input is important as we prepare for our Year of Expansion.",
);
assert.equal(VISION_REVIEW_REMINDER_BODY.includes(privateSuggestion), false);

const beforeSaturday = new Date("2026-12-05T15:59:00.000Z");
const saturday = new Date("2026-12-05T16:00:00.000Z");
const sunday = new Date("2026-12-06T15:00:00.000Z");
const afterDeadline = new Date("2026-12-07T07:00:00.000Z");

assert.deepEqual(dueVisionReviewReminderSlots(new Date("2026-12-03T18:00:00.000Z")), ["initial"]);
assert.deepEqual(dueVisionReviewReminderSlots(beforeSaturday), ["initial"]);
assert.deepEqual(dueVisionReviewReminderSlots(saturday), ["initial", "2026-12-05-0900-mst"]);
assert.deepEqual(dueVisionReviewReminderSlots(sunday), ["initial", "2026-12-05-0900-mst", "2026-12-06-0800-mst"]);
assert.deepEqual(dueVisionReviewReminderSlots(afterDeadline), []);

const saturdayDenver = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver",
  weekday: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
}).format(saturday);
const sundayDenver = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Denver",
  weekday: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
}).format(sunday);
assert.match(saturdayDenver, /Saturday/);
assert.match(saturdayDenver, /09:00/);
assert.match(sundayDenver, /Sunday/);
assert.match(sundayDenver, /08:00/);
assert.equal(visionManualReminderSlot(saturday), "manual:2026-12-05");

const authors = new Set(["reviewer-done"]);
const outstanding = outstandingReviewerIds({
  ownerId: "pastor",
  assignments: [
    { userId: "pastor", status: "assigned" },
    { userId: "reviewer-done", status: "assigned" },
    { userId: "reviewer-submitted", status: "assigned", submittedAt: "2026-12-02T00:00:00.000Z" },
    { userId: "reviewer-open", status: "assigned" },
    { userId: "reviewer-open", status: "assigned" },
  ],
  commentAuthorIds: authors,
});
assert.deepEqual(outstanding, ["reviewer-open"]);
assert.equal(reviewerHasSubmitted({ userId: "reviewer-done", status: "assigned" }, authors), true);
assert.equal(reviewerHasSubmitted({ userId: "reviewer-open", status: "submitted" }, new Set()), true);

assert.deepEqual(visionFeedbackRecipients({ authorId: "reviewer-open", ownerId: "pastor", seniorPastorUserId: "pastor" }), ["pastor"]);
assert.deepEqual(visionFeedbackRecipients({ authorId: "pastor", ownerId: "pastor", seniorPastorUserId: "pastor" }), []);

const feedback = visionFeedbackNotification("Pastor Ama", "2027 Master Vision");
assert.equal(feedback.title, "2027 Vision feedback");
assert.equal(feedback.body, "Pastor Ama submitted feedback on 2027 Master Vision.");
assert.equal(feedback.body.includes(privateSuggestion), false);
assert.equal(visionFeedbackInboxKey("comment-1", "pastor"), "vision-feedback:comment-1:pastor");
assert.equal(visionDeadlineInboxKey("plan-1", "initial", "reviewer-open"), "vision-deadline:plan-1:initial:reviewer-open");
assert.equal(visionCommentHref("plan 1", "comment 1"), "/leadership/vision/plan%201?comment=comment%201");

assert.deepEqual(classifyVisionPush({
  sent: 1, deliveredUsers: 1, failedUsers: 0, errors: [], configured: true, skippedPrefUsers: 0, skippedNoDeviceUsers: 0,
}), { outcome: "accepted", terminal: true });
assert.equal(classifyVisionPush({
  sent: 0, deliveredUsers: 0, failedUsers: 1, errors: ["temporary"], configured: true, skippedPrefUsers: 0, skippedNoDeviceUsers: 0,
}).terminal, false);
assert.equal(classifyVisionPush({
  sent: 0, deliveredUsers: 0, failedUsers: 0, errors: [], configured: true, skippedPrefUsers: 0, skippedNoDeviceUsers: 1,
}).outcome, "no_device");
assert.equal(visionPushAttemptLimitReached(3), true);

const server = readFileSync("src/lib/vision-review-notifications-server.ts", "utf8");
const route = readFileSync("src/app/api/vision/plans/route.ts", "utf8");
const hub = readFileSync("src/components/vision/VisionCenterHub.tsx", "utf8");
const cron = readFileSync("vercel.json", "utf8");
assert.equal(server.includes("comment.body"), false);
assert.equal(server.includes("assignment.proposal"), false);
assert.match(route, /notifyVisionFeedbackSubmitted/);
assert.match(route, /remind-outstanding-reviewers/);
assert.doesNotMatch(route, /all currently assigned/);
assert.match(hub, /Send Reminder/);
assert.match(hub, /Outstanding reviews/);
assert.match(hub, /vision-comment-/);
assert.match(cron, /\/api\/cron\/vision-review-reminders/);
assert.match(cron, /0 16 5 12 \*/);
assert.match(cron, /0 15 6 12 \*/);

console.log("Vision review notification checks passed.");

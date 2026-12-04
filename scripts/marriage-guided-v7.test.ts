import assert from "node:assert/strict";
import {
  buildCoupleNextStep,
  buildGuidedCounselingBoard,
  comparisonTone,
  feedbackPreviewForPartner,
} from "../src/lib/marriage-guided-workflow";
import type { MarriageCounselorCommandCenterCouple } from "../src/lib/marriage-counselor-command-center-types";

function couple(partial: Partial<MarriageCounselorCommandCenterCouple> & { journeyId: string }): MarriageCounselorCommandCenterCouple {
  return {
    coupleNames: partial.coupleNames ?? "Alex and Blair",
    programType: "premarital",
    journeyStatus: partial.journeyStatus ?? "active",
    cardStatus: partial.cardStatus ?? "active",
    currentSessionTitle: partial.currentSessionTitle ?? "Foundations of Marriage",
    progressLabel: partial.progressLabel ?? "In progress",
    progressRatio: 0.2,
    nextAppointmentAt: null,
    nextAppointmentTitle: null,
    homeworkSummary: partial.homeworkSummary ?? "None",
    homeworkAwaitingReviewCount: partial.homeworkAwaitingReviewCount ?? 0,
    lastActivityAt: partial.lastActivityAt ?? "2026-12-01T00:00:00.000Z",
    hasUpcomingAppointment: false,
    journeyId: partial.journeyId,
  };
}

const board = buildGuidedCounselingBoard({
  couples: [
    couple({ journeyId: "older", lastActivityAt: "2026-12-01T00:00:00.000Z" }),
    couple({ journeyId: "newer", lastActivityAt: "2026-12-03T00:00:00.000Z" }),
    couple({ journeyId: "done", journeyStatus: "completed", cardStatus: "completed" }),
    couple({ journeyId: "waiting" }),
  ],
  actions: [],
  reviews: [
    {
      journeyId: "older",
      sessionKey: "session-1-foundations",
      sessionTitle: "Foundations of Marriage",
      workflowStatus: "ready_for_review",
      readyForReviewAt: "2026-12-01T12:00:00.000Z",
    },
    {
      journeyId: "newer",
      sessionKey: "session-2-knowing-yourself",
      sessionTitle: "Knowing Yourself",
      workflowStatus: "ready_for_review",
      readyForReviewAt: "2026-12-03T12:00:00.000Z",
    },
    {
      journeyId: "waiting",
      sessionKey: "session-1-foundations",
      sessionTitle: "Foundations of Marriage",
      workflowStatus: "awaiting_partners",
      readyForReviewAt: null,
    },
  ],
});

const reviewQueue = board.queues.find((queue) => queue.id === "assessments_awaiting_review");
assert.ok(reviewQueue);
assert.deepEqual(
  reviewQueue.tasks.map((task) => task.journeyId),
  ["older", "newer"],
  "older submissions come first",
);
assert.equal(reviewQueue.tasks[0]?.primaryLabel, "Review assessment");
assert.equal(board.queues.find((queue) => queue.id === "waiting_for_partner")?.tasks[0]?.journeyId, "waiting");
assert.equal(board.queues.find((queue) => queue.id === "completed")?.tasks[0]?.journeyId, "done");
assert.equal(comparisonTone("different").label, "Answers differ");
assert.doesNotMatch(comparisonTone("different").label, /problem/i);

const preview = feedbackPreviewForPartner(
  {
    sharedFeedback: "Keep praying together.",
    counselorInternalNotes: "Do not send this private note.",
    partnerSpecific: { "partner-a": "A private word for Alex.", "partner-b": "Only for Blair." },
  },
  "partner-a",
);
assert.match(preview.shared, /Keep praying together/);
assert.equal(preview.individual, "A private word for Alex.");
assert.equal(preview.includesPrivateNotes, false);
assert.doesNotMatch(`${preview.shared} ${preview.individual}`, /Do not send this private note|Only for Blair/);

const homeworkFirst = buildCoupleNextStep({
  consented: true,
  partnerJoined: true,
  sessionTitle: "Communication",
  yourStatus: "Submitted",
  partnerStatus: "Submitted",
  counselorStatus: "Feedback sent",
  homeworkTitle: "Listening practice",
  homeworkHref: "/marriage/homework/hw-1",
  feedbackHref: "/marriage/feedback",
  continueHref: "/marriage/module/mod-1",
});
assert.equal(homeworkFirst.actionHref, "/marriage/homework/hw-1");

const waitingPartner = buildCoupleNextStep({
  consented: true,
  partnerJoined: false,
  sessionTitle: "Foundations of Marriage",
  yourStatus: "In progress",
  partnerStatus: null,
  counselorStatus: null,
  homeworkTitle: null,
  homeworkHref: null,
  feedbackHref: null,
  continueHref: "/marriage/module/mod-1",
});
assert.equal(waitingPartner.actionHref, null);
assert.match(waitingPartner.detail, /invitation code/);

const lesson = buildCoupleNextStep({
  consented: true,
  partnerJoined: true,
  sessionTitle: "Communication",
  yourStatus: "In progress",
  partnerStatus: "Not started",
  counselorStatus: null,
  homeworkTitle: null,
  homeworkHref: null,
  feedbackHref: null,
  continueHref: "/marriage/module/mod-1",
});
assert.equal(lesson.actionLabel, "Continue lesson");
assert.match(lesson.detail, /cannot see your answers/);

console.log("marriage-guided-v7.test.ts: OK");

import type {
  MarriageCounselorCommandCenterAction,
  MarriageCounselorCommandCenterCouple,
} from "@/lib/marriage-counselor-command-center-types";
import type { MarriageCounselorStructuredFeedback } from "@/lib/marriage-self-paced-types";

export const GUIDED_QUEUE_ORDER = [
  "assessments_awaiting_review",
  "homework_awaiting_review",
  "feedback_awaiting_action",
  "waiting_for_partner",
  "waiting_for_homework",
  "ready_to_advance",
  "completed",
] as const;

export type GuidedQueueId = (typeof GUIDED_QUEUE_ORDER)[number];

export const GUIDED_QUEUE_TITLES: Record<GuidedQueueId, string> = {
  assessments_awaiting_review: "Assessments awaiting review",
  homework_awaiting_review: "Homework awaiting review",
  feedback_awaiting_action: "Feedback awaiting you",
  waiting_for_partner: "Waiting for a partner",
  waiting_for_homework: "Waiting for couple homework",
  ready_to_advance: "Ready to advance",
  completed: "Completed journeys",
};

export type GuidedReviewSnapshot = {
  journeyId: string;
  sessionKey: string;
  sessionTitle: string;
  workflowStatus: string;
  readyForReviewAt?: string | null;
};

export type GuidedCoupleTask = {
  id: string;
  journeyId: string;
  coupleNames: string;
  queue: GuidedQueueId;
  sessionTitle: string;
  assessmentStatus: string;
  outstanding: string;
  lastActivityAt: string | null;
  sortAt: string | null;
  urgency: number;
  primaryLabel: string;
  primaryHref: string;
};

export type GuidedCounselingBoard = {
  queues: Array<{ id: GuidedQueueId; title: string; tasks: GuidedCoupleTask[] }>;
};

const REVIEW_RANK: Record<string, number> = {
  ready_for_review: 10,
  feedback_draft: 20,
  homework_review: 30,
  clarification_open: 40,
  pastoral_follow_up: 45,
  awaiting_partners: 50,
  feedback_published: 60,
  assigned: 80,
};

export function comparisonTone(category: string): { label: string; tone: "aligned" | "different" | "discuss" } {
  if (category === "aligned") return { label: "Answers agree", tone: "aligned" };
  if (category === "needs_conversation") return { label: "Worth discussing", tone: "discuss" };
  if (category === "different") return { label: "Answers differ", tone: "different" };
  return { label: "Waiting for both answers", tone: "discuss" };
}

export function feedbackPreviewForPartner(
  feedback: MarriageCounselorStructuredFeedback,
  partnerId: string,
) {
  const specific = feedback.partnerSpecific?.[partnerId]?.trim() || "";
  return {
    shared: [
      feedback.sharedFeedback,
      feedback.strengths,
      feedback.concerns,
      feedback.discussionTopics,
      feedback.biblicalGuidance,
      feedback.practicalExercises,
      feedback.jointRecommendations,
      feedback.finalComments,
    ]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join("\n\n"),
    individual: specific,
    includesPrivateNotes: false,
  };
}

export function guidedReviewAction(input: {
  workflowStatus: string;
  hasDraft: boolean;
  homeworkWaiting: boolean;
}) {
  if (input.workflowStatus === "homework_review" || input.homeworkWaiting && input.workflowStatus === "feedback_published") {
    return { label: "Review homework", action: "open_homework" as const };
  }
  if (input.workflowStatus === "feedback_draft" || (input.hasDraft && input.workflowStatus === "ready_for_review")) {
    return { label: "Preview and send feedback", action: "publish" as const };
  }
  if (input.workflowStatus === "ready_for_review" || input.workflowStatus === "clarification_open") {
    return { label: "Save review progress", action: "save_draft" as const };
  }
  if (input.workflowStatus === "feedback_published") {
    return { label: "Approve this session", action: "approve" as const };
  }
  return { label: "Save review progress", action: "save_draft" as const };
}

function reviewHref(journeyId: string, sessionKey: string) {
  return `/marriage/counselor/review/${journeyId}/${encodeURIComponent(sessionKey)}`;
}

function taskFromReview(
  couple: MarriageCounselorCommandCenterCouple,
  review: GuidedReviewSnapshot,
): GuidedCoupleTask | null {
  const base = {
    id: `${couple.journeyId}:${review.sessionKey}`,
    journeyId: couple.journeyId,
    coupleNames: couple.coupleNames,
    sessionTitle: review.sessionTitle || couple.currentSessionTitle || "Current session",
    lastActivityAt: couple.lastActivityAt,
    sortAt: review.readyForReviewAt ?? couple.lastActivityAt,
  };
  switch (review.workflowStatus) {
    case "ready_for_review":
      return {
        ...base,
        queue: "assessments_awaiting_review",
        assessmentStatus: "Both partners submitted",
        outstanding: "You need to review the assessment",
        urgency: REVIEW_RANK.ready_for_review,
        primaryLabel: "Review assessment",
        primaryHref: reviewHref(couple.journeyId, review.sessionKey),
      };
    case "feedback_draft":
      return {
        ...base,
        queue: "feedback_awaiting_action",
        assessmentStatus: "Review started",
        outstanding: "Feedback is still a draft",
        urgency: REVIEW_RANK.feedback_draft,
        primaryLabel: "Finish feedback",
        primaryHref: reviewHref(couple.journeyId, review.sessionKey),
      };
    case "homework_review":
      return {
        ...base,
        queue: "homework_awaiting_review",
        assessmentStatus: "Homework submitted",
        outstanding: "Homework is waiting for your review",
        urgency: REVIEW_RANK.homework_review,
        primaryLabel: "Review homework",
        primaryHref: `/marriage/counselor/journey/${couple.journeyId}/homework`,
      };
    case "clarification_open":
    case "pastoral_follow_up":
      return {
        ...base,
        queue: "feedback_awaiting_action",
        assessmentStatus: "Discussion open",
        outstanding: "The couple is waiting on your reply",
        urgency: REVIEW_RANK[review.workflowStatus] ?? 40,
        primaryLabel: "Continue the conversation",
        primaryHref: reviewHref(couple.journeyId, review.sessionKey),
      };
    case "awaiting_partners":
      return {
        ...base,
        queue: "waiting_for_partner",
        assessmentStatus: "One partner still needs to submit",
        outstanding: "Waiting for the other partner",
        urgency: REVIEW_RANK.awaiting_partners,
        primaryLabel: "See who is still working",
        primaryHref: reviewHref(couple.journeyId, review.sessionKey),
      };
    case "feedback_published":
      if (couple.homeworkAwaitingReviewCount > 0) {
        return {
          ...base,
          queue: "homework_awaiting_review",
          assessmentStatus: "Feedback sent",
          outstanding: "Submitted homework still needs review",
          urgency: REVIEW_RANK.homework_review,
          primaryLabel: "Review homework",
          primaryHref: `/marriage/counselor/journey/${couple.journeyId}/homework`,
        };
      }
      return {
        ...base,
        queue: "ready_to_advance",
        assessmentStatus: "Feedback sent",
        outstanding: "You can approve the session when you are satisfied",
        urgency: REVIEW_RANK.feedback_published,
        primaryLabel: "Approve session",
        primaryHref: reviewHref(couple.journeyId, review.sessionKey),
      };
    default:
      return null;
  }
}

function taskFromAction(
  couple: MarriageCounselorCommandCenterCouple,
  action: MarriageCounselorCommandCenterAction,
): GuidedCoupleTask {
  const href = action.href;
  const common = {
    id: action.id,
    journeyId: couple.journeyId,
    coupleNames: couple.coupleNames,
    sessionTitle: couple.currentSessionTitle || action.detail || "Current session",
    lastActivityAt: couple.lastActivityAt,
    sortAt: action.dueAt ?? couple.lastActivityAt,
    primaryHref: href,
  };
  switch (action.kind) {
    case "homework_review":
      return {
        ...common,
        queue: "homework_awaiting_review",
        assessmentStatus: couple.progressLabel,
        outstanding: action.title,
        urgency: 30,
        primaryLabel: "Review homework",
      };
    case "revision_pending":
      return {
        ...common,
        queue: "assessments_awaiting_review",
        assessmentStatus: "Revision requested",
        outstanding: action.detail || action.title,
        urgency: 15,
        primaryLabel: "Open the assessment",
      };
    case "assignment_overdue":
      return {
        ...common,
        queue: "waiting_for_homework",
        assessmentStatus: couple.progressLabel,
        outstanding: action.detail || "Homework is overdue",
        urgency: 55,
        primaryLabel: "See the assignment",
      };
    default:
      return {
        ...common,
        queue: "feedback_awaiting_action",
        assessmentStatus: couple.progressLabel,
        outstanding: action.title,
        urgency: action.priority + 40,
        primaryLabel: "Open follow-up",
      };
  }
}

export function buildGuidedCounselingBoard(input: {
  couples: MarriageCounselorCommandCenterCouple[];
  actions: MarriageCounselorCommandCenterAction[];
  reviews: GuidedReviewSnapshot[];
}): GuidedCounselingBoard {
  const tasks: GuidedCoupleTask[] = [];
  for (const couple of input.couples) {
    if (couple.cardStatus === "completed" || couple.journeyStatus === "completed") {
      tasks.push({
        id: `${couple.journeyId}:completed`,
        journeyId: couple.journeyId,
        coupleNames: couple.coupleNames,
        queue: "completed",
        sessionTitle: couple.currentSessionTitle || "Completed",
        assessmentStatus: "Journey complete",
        outstanding: "No counselor action",
        lastActivityAt: couple.lastActivityAt,
        sortAt: couple.lastActivityAt,
        urgency: 100,
        primaryLabel: "Open record",
        primaryHref: `/marriage/counselor/journey/${couple.journeyId}`,
      });
      continue;
    }
    const reviews = input.reviews
      .filter((review) => review.journeyId === couple.journeyId && review.workflowStatus !== "approved")
      .sort((a, b) => (REVIEW_RANK[a.workflowStatus] ?? 90) - (REVIEW_RANK[b.workflowStatus] ?? 90));
    const fromReview = reviews.map((review) => taskFromReview(couple, review)).find(Boolean);
    if (fromReview) {
      tasks.push(fromReview);
      continue;
    }
    const action = input.actions
      .filter((item) => item.journeyId === couple.journeyId)
      .sort((a, b) => a.priority - b.priority)[0];
    if (action) {
      tasks.push(taskFromAction(couple, action));
      continue;
    }
    if (couple.homeworkAwaitingReviewCount > 0) {
      tasks.push({
        id: `${couple.journeyId}:homework`,
        journeyId: couple.journeyId,
        coupleNames: couple.coupleNames,
        queue: "homework_awaiting_review",
        sessionTitle: couple.currentSessionTitle || "Current session",
        assessmentStatus: couple.progressLabel,
        outstanding: couple.homeworkSummary,
        lastActivityAt: couple.lastActivityAt,
        sortAt: couple.lastActivityAt,
        urgency: 30,
        primaryLabel: "Review homework",
        primaryHref: `/marriage/counselor/journey/${couple.journeyId}/homework`,
      });
    }
  }

  tasks.sort((a, b) => a.urgency - b.urgency || (a.sortAt ?? "").localeCompare(b.sortAt ?? ""));
  return {
    queues: GUIDED_QUEUE_ORDER.map((id) => ({
      id,
      title: GUIDED_QUEUE_TITLES[id],
      tasks: tasks.filter((task) => task.queue === id),
    })).filter((queue) => queue.tasks.length > 0),
  };
}

export type CoupleNextStep = {
  headline: string;
  detail: string;
  you: string;
  partner: string;
  counselor: string;
  actionLabel: string | null;
  actionHref: string | null;
};

export function buildCoupleNextStep(input: {
  consented: boolean;
  partnerJoined: boolean;
  sessionTitle: string | null;
  yourStatus: string | null;
  partnerStatus: string | null;
  counselorStatus: string | null;
  homeworkTitle: string | null;
  homeworkHref: string | null;
  feedbackHref: string | null;
  continueHref: string | null;
}): CoupleNextStep {
  const session = input.sessionTitle || "Your current session";
  const you = input.yourStatus || "Not started";
  const partner = input.partnerJoined ? input.partnerStatus || "Not started" : "Not joined yet";
  const counselor = input.counselorStatus || "No review yet";
  if (!input.consented) {
    return {
      headline: "Record your consent",
      detail: "Counseling stays closed until you agree to how answers are shared.",
      you: "Consent needed",
      partner,
      counselor,
      actionLabel: "Review consent",
      actionHref: "/marriage/consent",
    };
  }
  if (!input.partnerJoined) {
    return {
      headline: "Waiting for your partner",
      detail: `${session} opens for both of you after your partner joins with their own login. Share the invitation code on this page.`,
      you,
      partner: "Invitation not accepted",
      counselor,
      actionLabel: null,
      actionHref: null,
    };
  }
  if (input.homeworkHref && input.homeworkTitle) {
    return {
      headline: input.homeworkTitle,
      detail: "Your counselor released homework for this session. Your answers stay private until you submit.",
      you,
      partner,
      counselor,
      actionLabel: "Open homework",
      actionHref: input.homeworkHref,
    };
  }
  if (input.feedbackHref) {
    return {
      headline: "Feedback is ready",
      detail: "Your counselor sent guidance for this session. Private notes stay with the counselor.",
      you,
      partner,
      counselor: "Feedback available",
      actionLabel: "Read feedback",
      actionHref: input.feedbackHref,
    };
  }
  if (input.continueHref) {
    return {
      headline: session,
      detail: "Continue the lesson at your own pace. Your partner cannot see your answers.",
      you,
      partner,
      counselor,
      actionLabel: "Continue lesson",
      actionHref: input.continueHref,
    };
  }
  return {
    headline: "You are caught up",
    detail: counselor === "No review yet"
      ? "Your counselor will review when both of you have submitted."
      : "There is nothing else for you to do right now.",
    you,
    partner,
    counselor,
    actionLabel: null,
    actionHref: null,
  };
}

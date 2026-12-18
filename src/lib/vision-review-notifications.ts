/**
 * Pure rules for 2027 Vision review alerts.
 * Notification copy names the reviewer and document only. It never includes suggestion text.
 */

export const VISION_REVIEW_REMINDER_TITLE = "2027 Vision Review — Deadline Reminder";
export const VISION_REVIEW_REMINDER_BODY =
  "Please complete your review and submit your suggestions for our 2027 Vision by Sunday, December 6, 2026. Your input is important as we prepare for our Year of Expansion.";

/** Saturday, December 5, 2026, 9:00 AM MST (America/Denver, UTC-7). */
export const VISION_REVIEW_SATURDAY_REMINDER_MS = Date.parse("2026-12-05T16:00:00.000Z");
/** Sunday, December 6, 2026, 8:00 AM MST. */
export const VISION_REVIEW_SUNDAY_REMINDER_MS = Date.parse("2026-12-06T15:00:00.000Z");
/** Stop scheduled reminders after midnight MST on December 7. */
export const VISION_REVIEW_REMINDER_CUTOFF_MS = Date.parse("2026-12-07T07:00:00.000Z");

export const VISION_REVIEW_REMINDER_SLOTS = [
  { key: "initial", notBeforeMs: Date.parse("2026-12-03T00:00:00.000Z") },
  { key: "2026-12-05-0900-mst", notBeforeMs: VISION_REVIEW_SATURDAY_REMINDER_MS },
  { key: "2026-12-06-0800-mst", notBeforeMs: VISION_REVIEW_SUNDAY_REMINDER_MS },
] as const;

export type VisionReviewReminderSlot = (typeof VISION_REVIEW_REMINDER_SLOTS)[number]["key"];

export type VisionPushSnapshot = {
  sent: number;
  deliveredUsers: number;
  failedUsers: number;
  errors: string[];
  configured: boolean;
  skippedPrefUsers: number;
  skippedNoDeviceUsers: number;
};

export type VisionPushOutcome = "accepted" | "retry" | "unconfigured" | "preference" | "no_device" | "inbox-only";

export function visionFeedbackInboxKey(commentId: string, userId: string) {
  return `vision-feedback:${commentId}:${userId}`;
}

export function visionSubmissionInboxKey(assignmentId: string, userId: string) {
  return `vision-submission:${assignmentId}:${userId}`;
}

export function visionDeadlineInboxKey(planId: string, slot: string, userId: string) {
  return `vision-deadline:${planId}:${slot}:${userId}`;
}

export function visionCommentHref(planId: string, commentId: string) {
  return "/leadership/vision/" + encodeURIComponent(planId) + "?comment=" + encodeURIComponent(commentId);
}

export function visionSubmissionHref(planId: string, reviewerUserId: string) {
  return "/leadership/vision/" + encodeURIComponent(planId) + "?assignment=" + encodeURIComponent(reviewerUserId);
}

export function visionPlanHref(planId: string) {
  return "/leadership/vision/" + encodeURIComponent(planId);
}

export function visionFeedbackRecipients(input: {
  authorId: string;
  ownerId: string;
  seniorPastorUserId?: string | null;
}) {
  return [...new Set([input.ownerId, input.seniorPastorUserId || ""].filter(id => Boolean(id) && id !== input.authorId))];
}

/** Only users with current document access receive new shared discussion alerts. */
export function visionDiscussionRecipients(input: {
  authorId: string;
  seniorPastorUserId?: string | null;
  assignedUserIds: readonly string[];
}) {
  return [...new Set([input.seniorPastorUserId || "", ...input.assignedUserIds]
    .filter(id => Boolean(id) && id !== input.authorId))];
}

export function visionFeedbackNotification(reviewerName: string, documentTitle: string) {
  const name = reviewerName.replace(/\s+/g, " ").trim().slice(0, 80) || "A reviewer";
  const documentTitleText = documentTitle.replace(/\s+/g, " ").trim().slice(0, 120) || "a 2027 vision";
  return {
    title: "2027 Vision feedback",
    body: `${name} submitted feedback on ${documentTitleText}.`,
  };
}

export function reviewerHasSubmitted(
  assignment: { userId: string; submittedAt?: Date | string | null; status?: string | null },
  commentAuthorIds: ReadonlySet<string>,
) {
  return Boolean(assignment.submittedAt) || assignment.status === "submitted" || commentAuthorIds.has(assignment.userId);
}

export function outstandingReviewerIds(input: {
  ownerId: string;
  assignments: { userId: string; submittedAt?: Date | string | null; status?: string | null }[];
  commentAuthorIds: Iterable<string>;
}) {
  const authors = input.commentAuthorIds instanceof Set ? input.commentAuthorIds : new Set(input.commentAuthorIds);
  const seen = new Set<string>();
  const outstanding: string[] = [];
  for (const assignment of input.assignments) {
    if (!assignment.userId || assignment.userId === input.ownerId || seen.has(assignment.userId)) continue;
    seen.add(assignment.userId);
    if (!reviewerHasSubmitted(assignment, authors)) outstanding.push(assignment.userId);
  }
  return outstanding;
}

export function dueVisionReviewReminderSlots(now: Date) {
  if (now.getTime() >= VISION_REVIEW_REMINDER_CUTOFF_MS) return [];
  return VISION_REVIEW_REMINDER_SLOTS.filter(slot => now.getTime() >= slot.notBeforeMs).map(slot => slot.key);
}

export function visionManualReminderSlot(now: Date) {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return `manual:${day}`;
}

export function classifyVisionPush(delivery: VisionPushSnapshot): { outcome: VisionPushOutcome; terminal: boolean } {
  if (delivery.sent > 0 || delivery.deliveredUsers > 0) return { outcome: "accepted", terminal: true };
  if (!delivery.configured) return { outcome: "unconfigured", terminal: false };
  if (delivery.failedUsers > 0 || delivery.errors.length > 0) return { outcome: "retry", terminal: false };
  if (delivery.skippedPrefUsers > 0) return { outcome: "preference", terminal: true };
  if (delivery.skippedNoDeviceUsers > 0) return { outcome: "no_device", terminal: true };
  return { outcome: "retry", terminal: false };
}

export function visionPushAttemptLimitReached(attempts: number) {
  return attempts >= 3;
}

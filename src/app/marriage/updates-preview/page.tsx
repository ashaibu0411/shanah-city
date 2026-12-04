import { notFound } from "next/navigation";
import { MarriagePrepNotificationCenter } from "@/components/marriage/MarriagePrepNotificationCenter";
import type { MarriagePrepNotificationListView } from "@/lib/marriage-prep-notification-types";

const fixture: MarriagePrepNotificationListView = {
  unreadCount: 4,
  items: [
    {
      id: "preview-submitted",
      userId: "preview-counselor",
      journeyId: "preview-journey",
      kind: "counselor_assessment_submitted",
      referenceKey: "mod-06-faith:preview-partner",
      title: "Assessment submitted",
      body: "A partner submitted a module assessment for your review. Answers are not included in this alert.",
      actionPath: "/marriage/counselor/review/preview-journey/session-1-foundations#assessment-mod-06-faith",
      readAt: null,
      createdAt: "2026-12-03T18:00:00.000Z",
    },
    {
      id: "preview-joint",
      userId: "preview-counselor",
      journeyId: "preview-journey",
      kind: "counselor_assessment_both_submitted",
      referenceKey: "mod-06-faith",
      title: "Assessment ready for joint review",
      body: "Both partners submitted this module assessment. It is ready for joint review. Answers are not included in this alert.",
      actionPath: "/marriage/counselor/review/preview-journey/session-1-foundations#assessment-mod-06-faith",
      readAt: null,
      createdAt: "2026-12-03T18:05:00.000Z",
    },
    {
      id: "preview-appointment",
      userId: "preview-counselor",
      journeyId: "preview-journey",
      kind: "counselor_appointment_upcoming",
      referenceKey: "session-preview",
      title: "Upcoming counseling appointment",
      body: "A Marriage Prep appointment is on the schedule. Open the hub for the time and location.",
      actionPath: "/marriage/counselor/journey/preview-journey",
      readAt: null,
      createdAt: "2026-12-03T15:00:00.000Z",
    },
    {
      id: "preview-feedback",
      userId: "preview-counselor",
      journeyId: "preview-journey",
      kind: "counselor_homework_review_pending",
      referenceKey: "homework-preview",
      title: "Homework awaiting review",
      body: "Submitted homework is waiting for counselor review and feedback.",
      actionPath: "/marriage/counselor/journey/preview-journey/homework",
      readAt: null,
      createdAt: "2026-12-03T14:00:00.000Z",
    },
    {
      id: "preview-read",
      userId: "preview-counselor",
      journeyId: "preview-journey",
      kind: "counselor_homework_submitted",
      referenceKey: "homework:preview",
      title: "Homework submitted",
      body: "A partner submitted Marriage Prep homework. Open the homework workspace to review when ready.",
      actionPath: "/marriage/counselor/journey/preview-journey/homework",
      readAt: "2026-12-03T17:00:00.000Z",
      createdAt: "2026-12-03T16:40:00.000Z",
    },
  ],
};

export default function MarriageUpdatesPreviewPage() {
  if (process.env.MARRIAGE_UPDATES_PREVIEW !== "1") notFound();
  return (
    <div className="px-4 pt-4">
      <MarriagePrepNotificationCenter
        defaultOpen
        buttonLabel="Updates"
        panelLabel="Your updates"
        fixture={fixture}
      />
    </div>
  );
}

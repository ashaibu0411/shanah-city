import { notFound } from "next/navigation";
import { VisionApprovalHistory } from "@/components/vision/VisionApprovalHistory";

const secretUser = "user_preview_hidden";

export default function VisionHistoryPreviewPage() {
  if (process.env.VISION_HISTORY_PREVIEW !== "1") notFound();
  return (
    <div className="mx-auto w-full max-w-[760px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-600 dark:bg-slate-800">
        <h1 className="text-2xl font-extrabold text-slate-950 dark:text-white">2027 Master Vision</h1>
        <VisionApprovalHistory
          people={[{ id: "pastor-1", name: "Pastor Ama" }]}
          comments={[{
            id: "comment-1",
            authorName: "Pastor Kwame",
            body: "Add a Wednesday prayer night before the outreach month.",
            decidedAt: "2026-12-04T18:30:00.000Z",
            decidedById: "pastor-1",
          }]}
          audits={[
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
                key: "vision-deadline:plan:initial:" + secretUser,
                userId: secretUser,
                eligible: 4,
                deliveredUsers: 4,
                acceptedByPushProviders: 52,
                failedUsers: 0,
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
                body: "Pastor Kwame submitted feedback on 2027 Master Vision.",
                href: "/leadership/vision/plan-1?comment=comment-1",
                outcome: "accepted",
              }),
            },
          ]}
        />
        <article id="vision-comment-comment-1" className="mt-8 scroll-mt-28 rounded-2xl border border-slate-200 p-4 dark:border-slate-600">
          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">Pastor Kwame · suggestion</p>
          <p className="mt-2 text-base text-slate-900 dark:text-slate-100">Add a Wednesday prayer night before the outreach month.</p>
        </article>
      </section>
    </div>
  );
}

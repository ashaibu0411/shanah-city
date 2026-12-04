"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { marriagePremium } from "@/components/marriage/marriage-counseling-premium";
import {
  comparisonTone,
  feedbackPreviewForPartner,
  guidedReviewAction,
} from "@/lib/marriage-guided-workflow";
import type { MarriageCounselorStructuredFeedback } from "@/lib/marriage-self-paced-types";
import { readJsonResponse } from "@/lib/read-json-response";

const EMPTY_FEEDBACK: MarriageCounselorStructuredFeedback = {
  strengths: "",
  concerns: "",
  discussionTopics: "",
  biblicalGuidance: "",
  practicalExercises: "",
  individualRecommendations: "",
  jointRecommendations: "",
  homeworkNotes: "",
  finalComments: "",
  sharedFeedback: "",
  counselorInternalNotes: "",
  partnerSpecific: {},
  reviewedPrompts: [],
};

type Workspace = {
  sessionTitle: string;
  enrichment: boolean;
  review?: { workflowStatus: string } | null;
  partners: Array<{ id: string; name: string }>;
  guidance: {
    purpose: string;
    discussionQuestions: string[];
    scriptures: string[];
    homeworkTemplates: Array<{ key: string; title: string }>;
  } | null;
  moduleBlocks: Array<{
    moduleId: string;
    title: string;
    partnerA: { name: string; submitted: boolean };
    partnerB: { name: string; submitted: boolean };
    comparisons: Array<{
      prompt: string;
      category: string;
      partnerADisplay: string;
      partnerBDisplay: string;
    }>;
    comparisonWithheld?: boolean;
  }>;
  authorizedAnswers: Array<{
    moduleId: string;
    prompt: string;
    userName: string;
    withheld: boolean;
    answer?: string;
  }>;
  clarifications: Array<{ authorRole: string; body: string; createdAt: string }>;
  sessionHomework: Array<{
    id: string;
    title: string;
    status: string;
    partners: Array<{ name: string; reviewStatus: string; submittedAt: string | null }>;
  }>;
  premaritalProgress: { sessionsCompleted: number; sessionsTotal: number; currentSessionKey: string | null } | null;
  homeworkAssignPath: string;
  meetingPath: string;
};

function statusSentence(status: string) {
  switch (status) {
    case "ready_for_review":
      return "Ready for your review";
    case "feedback_draft":
      return "Your review is in progress";
    case "feedback_published":
      return "Feedback is with the couple";
    case "homework_review":
      return "Homework is waiting for you";
    case "awaiting_partners":
      return "Waiting for a partner to submit";
    case "clarification_open":
      return "Further discussion is open";
    case "approved":
      return "This session is complete";
    default:
      return status ? status.replace(/_/g, " ") : "Loading";
  }
}

export function MarriageCounselorSessionReviewClient({
  journeyId,
  sessionKey,
}: {
  journeyId: string;
  sessionKey: string;
}) {
  const [feedback, setFeedback] = useState<MarriageCounselorStructuredFeedback>(EMPTY_FEEDBACK);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [clarify, setClarify] = useState("");
  const [previewFor, setPreviewFor] = useState<string>("both");

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/marriage/counselor/self-paced?journeyId=${encodeURIComponent(journeyId)}&sessionKey=${encodeURIComponent(sessionKey)}`,
      { cache: "no-store" },
    );
    const data = await readJsonResponse<{
      review?: { workflowStatus: string; feedbackDraft?: MarriageCounselorStructuredFeedback | null };
      workspace?: Workspace;
      error?: string;
    }>(res);
    if (!res.ok) {
      setError(data.error ?? "Could not load session.");
      return;
    }
    setStatus(data.review?.workflowStatus ?? "");
    if (data.review?.feedbackDraft) setFeedback({ ...EMPTY_FEEDBACK, ...data.review.feedbackDraft });
    if (data.workspace) setWorkspace(data.workspace);
  }, [journeyId, sessionKey]);

  useEffect(() => {
    void load();
  }, [load]);

  async function post(action: string, extra?: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    const res = await fetch("/api/marriage/counselor/self-paced", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, journeyId, sessionKey, feedback, ...extra }),
    });
    const data = await readJsonResponse<{ error?: string }>(res);
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Request failed.");
      return;
    }
    setNotice(action === "publish_feedback" ? "Feedback sent." : action === "approve_session" ? "Session approved." : "Review progress saved.");
    await load();
  }

  async function startHomework(templateKey: string) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/marriage/counselor/homework", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ journeyId, sessionId: sessionKey, templateKey }),
    });
    const data = await readJsonResponse<{ error?: string; homework?: { id: string } }>(res);
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Could not start homework.");
      return;
    }
    setNotice("Homework draft saved. Release it only if this couple needs it.");
    await load();
  }

  function toggleReviewed(prompt: string) {
    setFeedback((current) => {
      const reviewed = new Set(current.reviewedPrompts ?? []);
      if (reviewed.has(prompt)) reviewed.delete(prompt);
      else reviewed.add(prompt);
      return { ...current, reviewedPrompts: [...reviewed] };
    });
  }

  const homeworkWaiting = (workspace?.sessionHomework ?? []).some((item) =>
    item.partners.some((partner) => partner.submittedAt && partner.reviewStatus !== "approved"),
  );
  const next = guidedReviewAction({
    workflowStatus: status,
    hasDraft: Boolean(feedback.sharedFeedback?.trim() || feedback.strengths?.trim()),
    homeworkWaiting,
  });
  const previewPartner = workspace?.partners.find((partner) => partner.id === previewFor) ?? null;
  const preview = useMemo(() => {
    if (!previewPartner) return null;
    return feedbackPreviewForPartner(feedback, previewPartner.id);
  }, [feedback, previewPartner]);

  const bothNames = workspace?.moduleBlocks[0]
    ? `${workspace.moduleBlocks[0].partnerA.name} and ${workspace.moduleBlocks[0].partnerB.name}`
    : workspace?.partners.map((partner) => partner.name).join(" and ") || "Both partners";

  return (
    <div className={marriagePremium.counselorDashboardPage}>
      <div className={`${marriagePremium.counselorDashboardInset} space-y-8`}>
        <header>
          <Link href="/marriage/counselor" className="text-base font-semibold text-clay-800 dark:text-clay-300">
            Back to your tasks
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">{workspace?.sessionTitle ?? "Session review"}</h1>
          <p className="mt-2 text-base leading-relaxed text-night-800 dark:text-sand-200">
            {statusSentence(status)}
            {workspace?.premaritalProgress
              ? `. ${workspace.premaritalProgress.sessionsCompleted} of ${workspace.premaritalProgress.sessionsTotal} counselor meetings are complete.`
              : ""}
          </p>
          <p className="mt-2 text-base leading-relaxed text-night-800 dark:text-sand-200">
            Self-paced lessons stay open. Approving this session records the counselor meeting. It does not hide lessons the couple already has.
          </p>
        </header>

        <section aria-labelledby="review-summary">
          <h2 id="review-summary" className="text-lg font-semibold">Summary</h2>
          {workspace?.guidance ? (
            <p className="mt-2 text-base leading-relaxed">{workspace.guidance.purpose}</p>
          ) : null}
          <ul className="mt-3 space-y-2 text-base">
            {(workspace?.moduleBlocks ?? []).map((mod) => (
              <li key={mod.moduleId}>
                {mod.title}: {mod.partnerA.name} {mod.partnerA.submitted ? "submitted" : "still working"}, {mod.partnerB.name}{" "}
                {mod.partnerB.submitted ? "submitted" : "still working"}.
              </li>
            ))}
            {(workspace?.sessionHomework ?? []).map((item) => (
              <li key={item.id}>
                Homework “{item.title}” is {item.status}.{" "}
                {item.partners.map((partner) => `${partner.name}: ${partner.reviewStatus.replace(/_/g, " ")}`).join(". ")}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="review-answers">
          <h2 id="review-answers" className="text-lg font-semibold">Answers and comparison</h2>
          <p className="mt-2 text-base leading-relaxed text-night-800 dark:text-sand-200">
            Different answers are a topic to discuss. They are not a score, and they do not decide whether a couple should marry.
          </p>
          {(workspace?.moduleBlocks ?? []).map((mod) => (
            <div key={mod.moduleId} id={`assessment-${mod.moduleId}`} className="mt-6">
              <h3 className="text-base font-semibold">{mod.title}</h3>
              {mod.comparisons.length === 0 ? (
                <p className="mt-2 text-base">
                  {mod.comparisonWithheld
                    ? "Side-by-side answers stay hidden until this couple agrees to share them with you. Submission status above does not include their words."
                    : "Comparison appears after both partners submit."}
                </p>
              ) : (
                <ul className="mt-3 space-y-4">
                  {mod.comparisons.map((item) => {
                    const tone = comparisonTone(item.category);
                    const reviewed = (feedback.reviewedPrompts ?? []).includes(item.prompt);
                    return (
                      <li key={item.prompt} className="border-t border-night-900/10 pt-4 dark:border-white/10">
                        <p className="font-semibold">{item.prompt}</p>
                        <p className="mt-1 text-sm text-night-700 dark:text-sand-300">{tone.label}</p>
                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                          <p className="text-base leading-relaxed">
                            <span className="font-semibold">{mod.partnerA.name}. </span>
                            {item.partnerADisplay || "No shared answer"}
                          </p>
                          <p className="text-base leading-relaxed">
                            <span className="font-semibold">{mod.partnerB.name}. </span>
                            {item.partnerBDisplay || "No shared answer"}
                          </p>
                        </div>
                        <label className="mt-3 flex min-h-[44px] items-center gap-2 text-base">
                          <input
                            type="checkbox"
                            checked={reviewed}
                            onChange={() => toggleReviewed(item.prompt)}
                          />
                          Mark reviewed
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
          {(workspace?.authorizedAnswers?.length ?? 0) > 0 ? (
            <details className="mt-6">
              <summary className="cursor-pointer text-base font-semibold">Answers only you can see</summary>
              <ul className="mt-3 space-y-3">
                {workspace?.authorizedAnswers.map((answer) => (
                  <li key={`${answer.moduleId}-${answer.userName}-${answer.prompt}`}>
                    <p className="font-semibold">{answer.prompt}</p>
                    <p className="text-base">
                      {answer.userName}: {answer.withheld ? "Withheld" : answer.answer || "No answer"}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>

        <section aria-labelledby="review-next" className="space-y-4">
          <h2 id="review-next" className="text-lg font-semibold">Feedback and next steps</h2>
          {workspace?.guidance ? (
            <details>
              <summary className="cursor-pointer text-base font-semibold">Discussion help from this session</summary>
              <div className="mt-3 space-y-3 text-base leading-relaxed">
                {workspace.guidance.scriptures.length > 0 ? (
                  <p>Scripture: {workspace.guidance.scriptures.join(", ")}</p>
                ) : null}
                <ul className="list-disc space-y-2 pl-5">
                  {workspace.guidance.discussionQuestions.map((question) => (
                    <li key={question}>{question}</li>
                  ))}
                </ul>
                <p>Suggested wording stays yours to edit. Nothing here is sent until you preview it and choose to send.</p>
              </div>
            </details>
          ) : null}

          <label className="block text-base">
            <span className="font-semibold">Encouragement for both partners</span>
            <textarea
              className="mt-1 min-h-[88px] w-full rounded-lg border border-stone-200 p-3 text-base dark:border-white/10 dark:bg-night-900"
              value={feedback.strengths ?? ""}
              onChange={(event) => setFeedback((current) => ({ ...current, strengths: event.target.value }))}
            />
          </label>
          <label className="block text-base">
            <span className="font-semibold">Topics to discuss together</span>
            <textarea
              className="mt-1 min-h-[88px] w-full rounded-lg border border-stone-200 p-3 text-base dark:border-white/10 dark:bg-night-900"
              value={feedback.discussionTopics ?? ""}
              onChange={(event) => setFeedback((current) => ({ ...current, discussionTopics: event.target.value }))}
            />
          </label>
          <label className="block text-base">
            <span className="font-semibold">Biblical guidance</span>
            <textarea
              className="mt-1 min-h-[88px] w-full rounded-lg border border-stone-200 p-3 text-base dark:border-white/10 dark:bg-night-900"
              value={feedback.biblicalGuidance ?? ""}
              onChange={(event) => setFeedback((current) => ({ ...current, biblicalGuidance: event.target.value }))}
            />
          </label>
          <label className="block text-base">
            <span className="font-semibold">Practical next steps for both</span>
            <textarea
              className="mt-1 min-h-[88px] w-full rounded-lg border border-stone-200 p-3 text-base dark:border-white/10 dark:bg-night-900"
              value={feedback.sharedFeedback ?? ""}
              onChange={(event) => setFeedback((current) => ({ ...current, sharedFeedback: event.target.value }))}
            />
          </label>
          {(workspace?.partners ?? []).map((partner) => (
            <label key={partner.id} className="block text-base">
              <span className="font-semibold">Only {partner.name} will see this</span>
              <textarea
                className="mt-1 min-h-[88px] w-full rounded-lg border border-stone-200 p-3 text-base dark:border-white/10 dark:bg-night-900"
                value={feedback.partnerSpecific?.[partner.id] ?? ""}
                onChange={(event) =>
                  setFeedback((current) => ({
                    ...current,
                    partnerSpecific: { ...current.partnerSpecific, [partner.id]: event.target.value },
                  }))
                }
              />
            </label>
          ))}
          <label className="block text-base">
            <span className="font-semibold">Private notes</span>
            <span className="mt-1 block text-night-700 dark:text-sand-300">The couple never sees this.</span>
            <textarea
              className="mt-1 min-h-[88px] w-full rounded-lg border border-stone-200 p-3 text-base dark:border-white/10 dark:bg-night-900"
              value={feedback.counselorInternalNotes ?? ""}
              onChange={(event) => setFeedback((current) => ({ ...current, counselorInternalNotes: event.target.value }))}
            />
          </label>

          <div className="border-t border-night-900/10 pt-4 dark:border-white/10">
            <p className="font-semibold">Preview</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={marriagePremium.secondaryCta} onClick={() => setPreviewFor("both")}>
                Both
              </button>
              {(workspace?.partners ?? []).map((partner) => (
                <button key={partner.id} type="button" className={marriagePremium.secondaryCta} onClick={() => setPreviewFor(partner.id)}>
                  {partner.name}
                </button>
              ))}
            </div>
            <div className="mt-3 text-base leading-relaxed">
              {previewFor === "both" || !preview ? (
                <>
                  <p className="font-semibold">{bothNames}</p>
                  <p className="mt-2 whitespace-pre-wrap">
                    {[feedback.strengths, feedback.discussionTopics, feedback.biblicalGuidance, feedback.sharedFeedback]
                      .map((part) => part?.trim())
                      .filter(Boolean)
                      .join("\n\n") || "Nothing shared yet."}
                  </p>
                  <p className="mt-3 text-night-700 dark:text-sand-300">Individual notes and your private notes are hidden in this view.</p>
                </>
              ) : (
                <>
                  <p className="font-semibold">{previewPartner?.name}</p>
                  <p className="mt-2 whitespace-pre-wrap">{preview.shared || "Nothing shared yet."}</p>
                  {preview.individual ? <p className="mt-3 whitespace-pre-wrap">For you only: {preview.individual}</p> : null}
                  <p className="mt-3 text-night-700 dark:text-sand-300">Your private notes are not included.</p>
                </>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <p className="font-semibold">Homework</p>
            <p className="text-base leading-relaxed">Homework is optional. Start a draft from this session, then release it only if you want the couple to complete it.</p>
            {(workspace?.guidance?.homeworkTemplates ?? []).map((template) => (
              <button
                key={template.key}
                type="button"
                className={marriagePremium.secondaryCta}
                disabled={busy}
                onClick={() => void startHomework(template.key)}
              >
                Start “{template.title}”
              </button>
            ))}
            <Link href={workspace?.homeworkAssignPath ?? "/marriage/counselor"} className="inline-flex min-h-[44px] items-center text-base font-semibold text-clay-800 underline dark:text-clay-300">
              Open homework to release, accept, or request a revision
            </Link>
          </div>

          <label className="block text-base">
            <span className="font-semibold">Ask for more conversation</span>
            <textarea
              className="mt-1 min-h-[88px] w-full rounded-lg border border-stone-200 p-3 text-base dark:border-white/10 dark:bg-night-900"
              value={clarify}
              onChange={(event) => setClarify(event.target.value)}
            />
          </label>
          <button type="button" className={marriagePremium.secondaryCta} disabled={busy || !clarify.trim()} onClick={() => void post("post_clarification", { body: clarify })}>
            Request discussion
          </button>
          {workspace?.meetingPath ? (
            <Link href={workspace.meetingPath} className={`${marriagePremium.secondaryCta} inline-flex`}>
              Schedule a meeting
            </Link>
          ) : null}

          {error ? <p className="text-base text-red-800 dark:text-red-300">{error}</p> : null}
          {notice ? <p className="text-base">{notice}</p> : null}

          <div className="flex flex-wrap gap-3">
            {next.action === "open_homework" ? (
              <Link href={workspace?.homeworkAssignPath ?? "/marriage/counselor"} className={marriagePremium.primaryCta}>
                {next.label}
              </Link>
            ) : (
              <button
                type="button"
                className={marriagePremium.primaryCta}
                disabled={busy}
                onClick={() => void post(next.action === "approve" ? "approve_session" : next.action === "publish" ? "publish_feedback" : "save_feedback_draft")}
              >
                {next.label}
              </button>
            )}
            <button type="button" className={marriagePremium.secondaryCta} disabled={busy} onClick={() => void post("save_feedback_draft")}>
              Save draft
            </button>
            {status === "feedback_published" || status === "approved" ? (
              <button type="button" className={marriagePremium.secondaryCta} disabled={busy} onClick={() => void post("save_feedback_draft")}>
                Reopen this review
              </button>
            ) : (
              <button type="button" className={marriagePremium.secondaryCta} disabled={busy} onClick={() => void post("publish_feedback")}>
                Send feedback
              </button>
            )}
            {status !== "approved" ? (
              <button type="button" className={marriagePremium.secondaryCta} disabled={busy} onClick={() => void post("approve_session")}>
                Approve this session
              </button>
            ) : null}
          </div>
          {(workspace?.clarifications.length ?? 0) > 0 ? (
            <ul className="space-y-2 text-base">
              {workspace?.clarifications.map((message, index) => (
                <li key={`${message.createdAt}-${index}`}>
                  <span className="font-semibold capitalize">{message.authorRole}. </span>
                  {message.body}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>
    </div>
  );
}

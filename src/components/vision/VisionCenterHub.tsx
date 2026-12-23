"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type TextareaHTMLAttributes } from "react";
import { VisionDocument } from "@/components/vision/VisionDocument";
import { VisionAccountabilityOverview, VisionMilestonePanel, VisionMyUpcoming } from "@/components/vision/VisionMilestonePanel";
import { MyLeadershipDashboard } from "@/components/vision/MyLeadershipDashboard";
import { MenLegacyScorecard } from "@/components/vision/MenLegacyScorecard";
import { TransformedWomenScorecard } from "@/components/vision/TransformedWomenScorecard";
import { MinistryGrowthScorecard } from "@/components/vision/MinistryGrowthScorecard";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { VisionShareButton } from "@/components/vision/VisionShareButton";
import { VisionMinistryReporting } from "@/components/vision/VisionMinistryReporting";
import { reviewerHasSubmitted } from "@/lib/vision-review-notifications";
import { VisionReviewerMinutes } from "@/components/vision/VisionReviewerMinutes";
import { VisionApprovalHistory } from "@/components/vision/VisionApprovalHistory";
import { VisionExecutiveOverview } from "@/components/vision/VisionExecutiveOverview";
import "./vision-center.css";

type Assignment = {
  id: string; userId: string; status: string; deadline?: string | null;
  acknowledgedAt?: string | null; capacity?: string | null;
  proposal?: string | null; supportNeeds?: string | null; submittedAt?: string | null;
};
type Comment = { id: string; authorId?: string; authorName: string; kind: string; sectionKey: string; body: string; referenceUrl?: string | null; decision: string; decisionNote?: string | null; decidedAt?: string | null; decidedById?: string | null; createdAt: string };
type InboxFeedback = Comment & { authorId: string; planId: string; plan: { title: string } };
type AuditEvent = { id: string; actorId: string; action: string; detail?: string | null; createdAt: string };
type Plan = { id: string; createdById?: string; title: string; ministryKey: string; summary: string; content: string; status: string; version: number; assignments: Assignment[]; comments?: Comment[]; audits?: AuditEvent[]; _count?: { comments: number } };
type Ministry = { key: string; title: string };
type Leader = { id: string; name: string };
type SearchMember = Leader & { email: string };
type Result = { error?: string; plan?: Plan; plans?: Plan[]; ministries?: Ministry[]; isOwner?: boolean; leaders?: Leader[]; pastoralReviewers?: Leader[]; memberResults?: SearchMember[]; assignedCount?: number };

function GrowingVisionTextarea({ value, className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = Math.max(180, element.scrollHeight + 2) + "px";
  }, [value]);
  return <textarea {...props} ref={ref} value={value} rows={6} data-no-autogrow className={className + " resize-none overflow-hidden"} style={{ ...props.style, overflowY: "hidden", minHeight: "180px", maxHeight: "none" }}/>;
}

const field = "w-full min-w-0 rounded-xl border border-slate-300 dark:border-slate-500 bg-white dark:bg-slate-800 px-4 py-3.5 text-base font-medium leading-relaxed text-slate-900 dark:text-slate-100 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
const button = "min-h-11 rounded-lg bg-[var(--premium-navy)] px-4 py-2.5 text-base font-semibold leading-snug text-white dark:bg-slate-200 dark:text-slate-900 disabled:opacity-50";
const secondary = "rounded-xl border border-slate-300 dark:border-slate-500 bg-white dark:bg-slate-800 px-5 py-3 text-base font-bold leading-snug text-slate-900 dark:text-slate-100 disabled:opacity-50";
const panel = "vision-panel min-w-0 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 p-4 sm:p-6";

async function request(method: string, data: Record<string, unknown>): Promise<Result> {
  const response = await fetch("/api/vision/plans", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const json = (await response.json().catch(() => ({}))) as Result;
  if (!response.ok) throw new Error(json.error || "Could not save changes.");
  return json;
}

export type VisionCenterView = "visions" | "feedback" | "accountability" | "reports";

function feedbackSectionName(key: string) {
  if (key === "general") return "General feedback";
  if (key.startsWith("calendar:")) return key.slice("calendar:".length) + " 2027 calendar";
  return key;
}

function FeedbackRowContent({ comment, expanded = false, showSection = false }: { comment: Comment; expanded?: boolean; showSection?: boolean }) {
  const initials = comment.authorName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(name => name[0]).join("").toUpperCase();
  return <>
    <span className="vision-feedback-avatar" aria-hidden="true">{initials || "?"}</span>
    <span className="vision-feedback-copy">
      <span className="vision-feedback-meta"><strong>{comment.authorName}</strong><time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver" })}</time></span>
      <span className={"vision-feedback-body" + (expanded ? " vision-feedback-body-full" : "")}>{comment.body}</span>
      {showSection && <span className="vision-feedback-topic">{feedbackSectionName(comment.sectionKey)}</span>}
    </span>
    <span className="vision-feedback-end"><span className="vision-feedback-status" data-status={comment.kind === "question" ? "question" : comment.decision}>{comment.kind === "question" ? "Question" : comment.decision}</span><span className={"vision-feedback-chevron" + (expanded ? " is-open" : "")} aria-hidden="true"/></span>
  </>;
}

export function VisionCenterHub({ owner, planId, view = "visions", discussion = false, commentId = "" }: { owner: boolean; planId?: string; view?: VisionCenterView; discussion?: boolean; commentId?: string }) {
  const router = useRouter();
  const detailPath = planId ? "/leadership/vision/" + encodeURIComponent(planId) : "";
  const [discussionSearch, setDiscussionSearch] = useState("");
  const [discussionFilter, setDiscussionFilter] = useState("all");
  const [showComposer, setShowComposer] = useState(false);
  const [replyToId, setReplyToId] = useState("");
  const activeView = !owner && view === "feedback" ? "visions" : view;
  const [loading, setLoading] = useState(true);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [feedbackSearch, setFeedbackSearch] = useState("");
  const [feedbackInbox, setFeedbackInbox] = useState<InboxFeedback[]>([]);
  const [feedbackFilter, setFeedbackFilter] = useState("all");
  const [groupOverrides, setGroupOverrides] = useState<Record<string, boolean>>({});
  const [expandedDiscussion, setExpandedDiscussion] = useState(commentId);
  const [feedbackError, setFeedbackError] = useState("");
  const [focusedComment, setFocusedComment] = useState(commentId);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [visionSearch, setVisionSearch] = useState("");
  const [visionStatus, setVisionStatus] = useState("all");
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [pastoralReviewers, setPastoralReviewers] = useState<Leader[]>([]);
  const [selected, setSelected] = useState<Plan | null>(null);
  const [ministryKey, setMinistryKey] = useState("churchwide");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [assignUserId, setAssignUserId] = useState("");
  const [memberQuery, setMemberQuery] = useState("");
  const [memberResults, setMemberResults] = useState<SearchMember[]>([]);
  const [selectedMember, setSelectedMember] = useState<SearchMember | null>(null);
  const [memberSearchError, setMemberSearchError] = useState("");
  const [memberSearching, setMemberSearching] = useState(false);
  const [deadline, setDeadline] = useState("");
  const [bulkDeadline, setBulkDeadline] = useState("");
  const [capacity, setCapacity] = useState("with_support");
  const [proposal, setProposal] = useState("");
  const [supportNeeds, setSupportNeeds] = useState("");
  const [commentKind, setCommentKind] = useState("question");
  const [commentText, setCommentText] = useState("");
  const commentFormRef = useRef<HTMLFormElement>(null);
  const [designLink, setDesignLink] = useState("");
  const [sectionKey, setSectionKey] = useState("general");
  const [feedbackNote, setFeedbackNote] = useState("");
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [editingVision, setEditingVision] = useState(false);
  const [showSectionTools, setShowSectionTools] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async (id?: string) => {
    const response = await fetch("/api/vision/plans", { cache: "no-store" });
    if (!response.ok) throw new Error("Cannot load private vision plans.");
    const data = (await response.json()) as Result;
    setPlans(data.plans || []);
    setMinistries(data.ministries || []);
    setLeaders(data.leaders || []);
    setPastoralReviewers(data.pastoralReviewers || []);
    if (id) {
      const detail = await fetch("/api/vision/plans?planId=" + encodeURIComponent(id) + (commentId ? "&comment=" + encodeURIComponent(commentId) : ""), { cache: "no-store" });
      if (!detail.ok) throw new Error("Unable to open this assignment.");
      const plan = ((await detail.json()) as Result).plan || null;
      setSelected(plan);
      if (plan) {
        setEditingVision(false);
        setShowSectionTools(false);
        setSummary(plan.summary); setContent(plan.content);
        const own = plan.assignments[0];
        setCapacity(own?.capacity || "with_support");
        setProposal(own?.proposal || "");
        setSupportNeeds(own?.supportNeeds || "");
      }
    }
  }, [commentId]);

  useEffect(() => {
    setLoading(true);
    void refresh(planId).catch(e => setError(e instanceof Error ? e.message : String(e))).finally(() => setLoading(false));
  }, [refresh, planId]);

  useEffect(() => {
    if (!owner || planId) return;
    const controller = new AbortController();
    setFeedbackLoading(true);
    setFeedbackError("");
    fetch("/api/vision/plans?feedbackInbox=1", { cache: "no-store", signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error("Unable to load feedback."); return response.json(); })
      .then(data => { if (!controller.signal.aborted) setFeedbackInbox(data.feedback || []); })
      .catch(() => { if (!controller.signal.aborted) setFeedbackError("Unable to load feedback. Refresh to retry."); })
      .finally(() => { if (!controller.signal.aborted) setFeedbackLoading(false); });
    return () => controller.abort();
  }, [owner, planId, activeView]);
  useEffect(() => {
    setFocusedComment(commentId);
    setExpandedDiscussion(commentId);
    setDiscussionSearch("");
    setDiscussionFilter("all");
  }, [commentId, planId]);
  useEffect(() => {
    if (!selected || selected.id !== planId || discussion) return;
    const assignmentId = new URLSearchParams(window.location.search).get("assignment");
    if (assignmentId) document.getElementById("vision-assignment-" + assignmentId)?.scrollIntoView({ block: "start" });
  }, [selected?.id, selected?.assignments.length, planId, discussion]);
  useEffect(() => {
    if (discussion && showComposer) commentFormRef.current?.scrollIntoView({ block: "start" });
  }, [discussion, showComposer, replyToId]);
  useEffect(() => {
    if (!owner || !planId || memberQuery.trim().length < 2 || selectedMember) {
      setMemberResults([]);
      setMemberSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setMemberSearching(true);
      setMemberSearchError("");
      try {
        const response = await fetch("/api/vision/plans?memberSearch=" + encodeURIComponent(memberQuery.trim()), {
          signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error("Member directory search is unavailable.");
        const data = (await response.json()) as Result;
        if (!controller.signal.aborted) setMemberResults(data.memberResults || []);
      } catch (e) {
        if (!controller.signal.aborted) setMemberSearchError(e instanceof Error ? e.message : "Search failed.");
      } finally {
        if (!controller.signal.aborted) setMemberSearching(false);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [owner, planId, memberQuery, selectedMember]);

  async function run(method: string, data: Record<string, unknown>, reloadId?: string): Promise<boolean> {
    setBusy(true); setError(""); setNotice("");
    try {
      await request(method, data);
      await refresh(reloadId);
      setNotice("Saved.");
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save."); return false; }
    finally { setBusy(false); }
  }

  const myAssignment = selected?.assignments?.[0];
  const readingReview = !owner && selected?.status !== "approved";
  async function submitCompleteReview() {
    if (!selected || !myAssignment || busy || !proposal.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      // The submit label explicitly confirms reading; preserve the existing server acknowledgement gate.
      if (!myAssignment.acknowledgedAt) await request("PATCH", { action: "acknowledge", planId: selected.id });
      await request("PATCH", { action: "submit", planId: selected.id, capacity, proposal, supportNeeds });
      await refresh(selected.id);
      setNotice("Your complete review has been submitted for pastoral review.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to submit your review."); }
    finally { setBusy(false); }
  }
  const pendingFeedback = feedbackInbox.filter(c => c.kind === "idea" && c.decision === "pending").length;
  const feedbackByPlan = new Map<string, { title: string; ministry: string; entries: InboxFeedback[] }>();
  for (const c of feedbackInbox) {
    const matchesFilter = feedbackFilter === "all" || (feedbackFilter === "question" ? c.kind === "question" : c.kind === "idea" && (feedbackFilter === "pending" ? c.decision === "pending" : c.decision !== "pending"));
    const plan = plans.find(p => p.id === c.planId);
    const ministry = ministries.find(m => m.key === plan?.ministryKey)?.title || c.plan.title.replace(/^2027\s+/i, "").replace(/\s*[—–·-]?\s*vision(?:\s.*)?$/i, "").trim() || c.plan.title;
    const matchesSearch = `${c.authorName} ${c.plan.title} ${ministry} ${feedbackSectionName(c.sectionKey)} ${c.body}`.toLowerCase().includes(feedbackSearch.trim().toLowerCase());
    if (!matchesFilter || !matchesSearch) continue;
    const group = feedbackByPlan.get(c.planId) || { title: c.plan.title, ministry, entries: [] };
    group.entries.push(c);
    feedbackByPlan.set(c.planId, group);
  }
  const indexViews: Array<{ id: VisionCenterView; label: string }> = [
    { id: "visions", label: "Visions" },
    ...(owner ? [{ id: "feedback" as const, label: "Feedback" }] : []),
    { id: "accountability", label: owner ? "Accountability" : "My responsibilities" },
    { id: "reports", label: "Reports" },
  ];
  const visiblePlans = [...plans].sort((a, b) => Number(b.ministryKey === "churchwide") - Number(a.ministryKey === "churchwide")).filter(plan =>
    (visionStatus === "all" || plan.status === visionStatus) &&
    `${plan.title} ${plan.summary} ${plan.ministryKey}`.toLowerCase().includes(visionSearch.trim().toLowerCase())
  );
  const awaitingResponse = plans.filter(plan => plan.status !== "approved" && plan.assignments.some(a => !a.submittedAt)).length;
  const approvedPlans = plans.filter(plan => plan.status === "approved").length;
  const selectedSubmitted = selected?.assignments.filter(a => Boolean(a.submittedAt)).length ?? 0;
  const selectedPending = (selected?.assignments.length ?? 0) - selectedSubmitted;
  const selectedFeedback = selected?.comments?.filter(c => c.kind === "idea" && c.decision === "pending").length ?? 0;
  const churchwideReview = selected?.ministryKey === "churchwide";
  const feedbackAuthors = new Set((selected?.comments || []).map(comment => comment.authorId).filter((id): id is string => Boolean(id)));
  const invitedReviewers = (selected?.assignments || []).filter(assignment => assignment.userId !== selected?.createdById);
  const submittedReviewers = invitedReviewers.filter(assignment => reviewerHasSubmitted(assignment, feedbackAuthors));
  const outstandingReviewers = invitedReviewers.filter(assignment => !reviewerHasSubmitted(assignment, feedbackAuthors));
  const lastReminder = (selected?.audits || []).find(event => event.action === "vision-review-reminder" || event.action === "pastoral-notification-resent");
  let reminderDelivery = "No delivery recorded";
  if (lastReminder?.detail) {
    try {
      const detail = JSON.parse(lastReminder.detail) as Record<string, unknown>;
      const targeted = Number(detail.eligible ?? detail.targeted ?? 0);
      const accepted = Number(detail.acceptedByPushProviders ?? 0);
      const failed = Number(detail.failedUsers ?? 0);
      const noDevice = Number(detail.skippedNoDeviceUsers ?? 0);
      const preferences = Number(detail.skippedPrefUsers ?? 0);
      reminderDelivery = `Targeted ${targeted} · Push accepted ${accepted} · No device ${noDevice} · Notifications off ${preferences} · Failed ${failed}`;
    } catch {
      reminderDelivery = "Delivery recorded";
    }
  }
  const formatDeadline = (value?: string | null) => value
    ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : "Not set";
  function suggestFor(section: string) {
    setSectionKey(section.slice(0, 100));
    setCommentKind("idea");
    // Keep a pastor's unfinished note intact when jumping between sections.
    setReplyToId("");
    setShowComposer(true);
    router.push(detailPath + "?view=discussion");
  }
  const discussionComments = [...(selected?.comments || [])].sort((a, b) =>
    Number(b.id === focusedComment) - Number(a.id === focusedComment) ||
    Date.parse(b.createdAt) - Date.parse(a.createdAt)
  ).filter(c =>
    (discussionFilter === "all" || (discussionFilter === "question" ? c.kind === "question" : c.kind === "idea" && (discussionFilter === "pending" ? c.decision === "pending" : discussionFilter === "reviewed" ? c.decision !== "pending" : true))) &&
    `${c.authorName} ${feedbackSectionName(c.sectionKey)} ${c.body}`.toLowerCase().includes(discussionSearch.trim().toLowerCase())
  );
  function startReply(c: Comment) {
    setSectionKey(c.sectionKey);
    setCommentKind("question");
    setCommentText(old => old || ("Reply to " + c.authorName + ": "));
    setReplyToId(c.id);
    setExpandedDiscussion(c.id);
    setShowComposer(true);
  }
  const feedbackForm = selected && showComposer ? (
                <form ref={commentFormRef} className="scroll-mt-28 space-y-5 border-t border-slate-200 dark:border-slate-600 pt-7" onSubmit={async e => { e.preventDefault(); const saved = await run("POST", { action: "comment", planId: selected.id, body: commentText, kind: commentKind, sectionKey, referenceUrl: designLink }, selected.id); if (saved) { setCommentText(""); setDesignLink(""); setShowComposer(false); setReplyToId(""); setDiscussionSearch(""); setDiscussionFilter("all"); setFocusedComment(""); } }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3>{replyToId ? "Respond to feedback" : "Add feedback"}</h3>
                    <button type="button" className={secondary} onClick={() => { setShowComposer(false); setReplyToId(""); }}>Close</button>
                  </div>
                  <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
                    <label className="block space-y-2 text-base font-bold text-slate-900 dark:text-slate-100">Type of feedback<select className={field} value={commentKind} onChange={e => setCommentKind(e.target.value)}><option value="question">Question</option><option value="idea">Correction, addition or suggestion</option></select></label>
                    <label className="block space-y-2 text-base font-bold text-slate-900 dark:text-slate-100">Which section or month?
                      <select className={field} value={sectionKey} onChange={e => setSectionKey(e.target.value)}>
                        <option value="general">General / whole vision</option>
                        {Array.from(new Set(selected.content.split("\n").map(line => line.trim()).filter(line => /^[A-Z][A-Z0-9 ·—–&:,'()\/\-]+$/.test(line) && line.length < 100))).map(s => <option key={s} value={s}>{s}</option>)}
                        {selected.ministryKey === "churchwide" && ["January","February","March","April","May","June","July","August","September","October","November","December"].map(month => <option key={month} value={"calendar:" + month}>{month} 2027 calendar</option>)}
                        {!selected.content.split("\n").some(line => line.trim() === sectionKey) && sectionKey !== "general" && !sectionKey.startsWith("calendar:") && <option value={sectionKey}>{sectionKey}</option>}
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-2 text-base font-bold text-slate-900 dark:text-slate-100">Your detailed feedback<GrowingVisionTextarea className={field + " font-normal leading-[1.8]"} value={commentText} onChange={e => setCommentText(e.target.value)} placeholder={replyToId ? "Write your response…" : "Share a question, suggestion or correction…"} required maxLength={8000}/></label>
                  <input type="url" className={field} value={designLink} onChange={e => setDesignLink(e.target.value)} aria-label="Optional reference link" placeholder="Optional reference link (HTTPS)" maxLength={1000}/>
                  <button className={button} disabled={busy || !commentText.trim()}>Post feedback</button>
                </form>
  ) : null;
  return (
    <div className="directory-page vision-center-readable w-full min-w-0 space-y-4 pb-24 font-sans text-slate-900 dark:text-slate-100">
      {!planId && <>
        <header className="vision-heading">
          <p className="vision-kicker">Shanah City · Private leadership</p>
          <h1 className="font-display">2027 Vision Center</h1>
          <p>Year of Expansion</p>
          <p className="vision-heading-meta">Expansion · Establishment · Excellence · Community Impact</p>
          <p className="vision-heading-meta">{owner ? "Senior Pastor workspace" : "My assigned ministry visions"}</p>
        </header>
        <nav aria-label="Vision Center sections" className="vision-index-nav">
          {indexViews.map(item => <Link key={item.id}
            aria-current={activeView === item.id ? "page" : undefined}
            className="vision-index-link"
            href={item.id === "visions" ? "/leadership/vision" : "/leadership/vision?view=" + item.id}>
            {item.label}{item.id === "feedback" && !feedbackLoading && !feedbackError && pendingFeedback > 0 ? <span className="vision-nav-count" aria-label={pendingFeedback + " pending suggestions"}>{pendingFeedback}</span> : null}
          </Link>)}
        </nav>
        <Link href="/leadership/vision/workspaces" className="flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-3 text-center font-semibold dark:border-slate-500 dark:bg-slate-800">Ministry workspaces →</Link>
        {owner && <Link href="/leadership/vision/meeting" className="flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-3 text-center font-semibold dark:border-slate-500 dark:bg-slate-800">Ministry discussion &amp; 2027 calendar →</Link>}
        <VisionExecutiveOverview
          owner={owner}
          activeView={activeView}
          counts={{
            plans: plans.length,
            approved: approvedPlans,
            awaitingResponse,
            pendingFeedback,
          }}
        />
      </>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {notice && <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">{notice}</p>}
      <div className="space-y-5">
        {!planId && owner && activeView === "feedback" && <section className={panel + " vision-feedback-inbox space-y-3"} id="feedback-inbox">
          <h2>Leadership feedback</h2>
          {!feedbackLoading && !feedbackError && <p className="vision-muted">{feedbackInbox.length} recent entries · {pendingFeedback} pending suggestions</p>}
          <label className="sr-only" htmlFor="vision-inbox-search">Search feedback</label>
          <input id="vision-inbox-search" type="search" className="vision-feedback-search" value={feedbackSearch} onChange={e => { setFeedbackSearch(e.target.value); setGroupOverrides({}); }} placeholder="Search feedback" />
          <div className="vision-feedback-filters" role="group" aria-label="Filter feedback">
            {([["all", "All"], ["pending", "Pending"], ["question", "Questions"], ["reviewed", "Reviewed"]] as const).map(([value, label]) =>
              <button type="button" key={value} aria-pressed={feedbackFilter === value} onClick={() => { setFeedbackFilter(value); setGroupOverrides({}); }}>{label}</button>)}
          </div>
          {feedbackLoading && <p role="status">Loading feedback…</p>}
          {feedbackError && <p role="alert">{feedbackError}</p>}
          {!feedbackLoading && !feedbackError && feedbackByPlan.size === 0 && <p role="status">No feedback matches your filters.</p>}
          {!feedbackLoading && !feedbackError && Array.from(feedbackByPlan, ([id, group], index) => {
            const open = groupOverrides[id] ?? (index === 0 || Boolean(feedbackSearch.trim()) || feedbackFilter !== "all");
            const pending = group.entries.filter(c => c.kind === "idea" && c.decision === "pending").length;
            return <div key={id} className="vision-feedback-group min-w-0">
              <h3><button type="button" className="vision-feedback-group-toggle" aria-expanded={open} aria-controls={"vision-inbox-group-" + id} title={group.title} onClick={() => setGroupOverrides(old => ({ ...old, [id]: !open }))}>
                <span className="min-w-0"><span className="block break-words">{group.ministry}</span><span className="vision-feedback-topic">{group.entries.length} {group.entries.length === 1 ? "entry" : "entries"}{pending > 0 ? " · " + pending + " pending" : ""}</span></span>
                <span className={"vision-feedback-chevron" + (open ? " is-open" : "")} aria-hidden="true"/>
              </button></h3>
              <div id={"vision-inbox-group-" + id} hidden={!open}>
                {Array.from(group.entries.reduce((reviewers, c) => {
                  // Use the stable reviewer ID, not a potentially shared display name.
                  const key = c.authorId || c.id;
                  const entries = reviewers.get(key) ?? [];
                  entries.push(c);
                  reviewers.set(key, entries);
                  return reviewers;
                }, new Map<string, InboxFeedback[]>()), ([reviewerId, entries]) =>
                  <VisionReviewerMinutes key={reviewerId} planId={id} name={entries[0].authorName} comments={entries}/>)}
                <Link className="vision-minutes-meeting-link" href={"/leadership/vision/meeting?" + new URLSearchParams({ ministry: plans.find(p => p.id === id)?.ministryKey ?? "", plan: id }).toString() + "#ministry-feedback"}>Read complete ministry reviews</Link>
              </div>
            </div>;
          })}
        </section>}
        {!planId && activeView === "accountability" && (owner ? <VisionAccountabilityOverview /> : <MyLeadershipDashboard plans={plans} />)}
        {!planId && activeView === "accountability" && <VisionMyUpcoming />}
        {!planId && activeView === "reports" && <div id="vision-reporting" className="scroll-mt-24"><VisionMinistryReporting owner={owner} /></div>}
        {!planId && activeView === "visions" && <section aria-label="Ministry vision directory" id="vision-directory" className={panel + " scroll-mt-24 space-y-5"}>
          <h2>Ministry visions & proposals</h2>
          <p className="vision-muted">Select a vision to read or review it.</p>
          {!loading && !error && <div className="vision-metric-list" aria-label="Vision center overview">
            <span><strong>{plans.length}</strong> visions</span>
            <span><strong>{approvedPlans}</strong> approved</span>
            <span><strong>{awaitingResponse}</strong> awaiting responses</span>
          </div>}
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="flex-1 text-sm font-bold text-slate-700 dark:text-slate-200">Find a ministry
              <input type="search" className={field + " mt-2"} placeholder="Search visions or ministries" value={visionSearch} onChange={e => setVisionSearch(e.target.value)} />
            </label>
            <label className="text-sm font-bold text-slate-700 dark:text-slate-200 sm:w-52">Filter by status
              <select className={field + " mt-2"} value={visionStatus} onChange={e => setVisionStatus(e.target.value)}>
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="assigned">Assigned</option>
                <option value="submitted">Submitted</option>
                <option value="approved">Approved</option>
              </select>
            </label>
          </div>
          {!loading && visiblePlans.length === 0 && plans.length > 0 && <p role="status" className="rounded-xl bg-slate-50 dark:bg-slate-800 p-5 text-base font-semibold text-slate-700 dark:text-slate-200">No visions match your search. Clear the search or select All statuses.</p>}
          {loading && <p role="status">Loading visions…</p>}
          {!loading && !error && plans.length === 0 && <p>No visions assigned yet.</p>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visiblePlans.map(plan => (
            <div key={plan.id} className="min-w-0">
            <Link href={"/leadership/vision/" + encodeURIComponent(plan.id)}
              className="vision-plan-link min-w-0 w-full text-left">
              <span className="block break-words text-base font-semibold leading-snug text-slate-950 dark:text-white">{plan.title}</span>
              <span className="mt-2 inline-block rounded-md bg-slate-100 dark:bg-slate-700 px-2 py-1 text-sm font-medium capitalize text-slate-800 dark:text-slate-100">{plan.status.replaceAll("_", " ")}</span>
              <span className="mt-2 block text-sm leading-relaxed text-slate-600 dark:text-slate-300">{plan.summary.length > 145 ? plan.summary.slice(0, 142) + "…" : plan.summary}</span>
              <span className="mt-2 block text-sm font-medium text-slate-700 dark:text-slate-200">{plan.assignments.length} leader {plan.assignments.length === 1 ? "assignment" : "assignments"} · {plan.assignments.filter(a => a.submittedAt).length} responses submitted</span>
              <span className="mt-2 inline-flex items-center vision-action">Read vision →</span>
            </Link>
            <Link href={"/leadership/vision/" + encodeURIComponent(plan.id) + "?view=discussion"} className="vision-action flex min-h-11 items-center px-3">Discussion ({plan._count?.comments ?? 0}) →</Link>
            </div>
          ))}
          </div>
          {owner && <p className="border-t pt-4 text-sm font-medium text-slate-600 dark:text-slate-300">New plans are private drafts, never public calendar events.</p>}
        </section>}
        <div className="min-w-0 space-y-8">
          {planId && !selected && <Link href="/leadership/vision" className="vision-back inline-flex min-h-11 items-center">← Back to all ministry visions</Link>}
          {planId && !selected && !error && <div role="status" className={panel + " text-lg font-semibold text-slate-700 dark:text-slate-200"}>Opening ministry vision…</div>}
          {owner && !planId && activeView === "visions" && !loading && !error && !selected && ministries.some(m => m.key !== "teens" && !plans.some(p => p.ministryKey === m.key)) && <button type="button" className={button} disabled={busy} onClick={() => void run("POST", { action: "initialize-2027" })}>Load missing private 2027 working drafts</button>}
          {owner && !planId && activeView === "visions" && !loading && !error && !selected && (
            <details className="vision-create"><summary>Create a ministry vision</summary>
            <form className={panel + " space-y-4"} onSubmit={(event: FormEvent) => { event.preventDefault(); void run("POST", { action: "create", ministryKey, summary, content }); }}>
              <h2>Create private draft</h2>
              <select aria-label="Ministry" className={field} value={ministryKey} onChange={e => setMinistryKey(e.target.value)}>
                {ministries.map(m => <option value={m.key} key={m.key}>{m.title}</option>)}
              </select>
              <label className="block text-base font-bold">Vision summary<input className={field + " mt-2"} value={summary} onChange={e => setSummary(e.target.value)} maxLength={1000}/></label>
              <label className="block text-base font-bold">Pastoral direction<GrowingVisionTextarea className={field + " mt-2 font-normal leading-[1.65]"} value={content} onChange={e => setContent(e.target.value)} required maxLength={20000}/></label>
              <button className={button} disabled={busy}>Create private draft</button>
            </form></details>
          )}
          {planId && selected && (
            <>
              <section className={panel + " space-y-5"}>
                <Link href="/leadership/vision" className="vision-back inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline">← Back to all ministry visions</Link>
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-5">
                  <h1 className="vision-detail-title min-w-0 break-words text-slate-950 dark:text-white">{selected.title}</h1>
                  <span className="rounded-full bg-slate-100 px-4 py-2 text-sm font-bold capitalize text-slate-700 dark:text-slate-200">{selected.status.replaceAll("_", " ")}</span>
                </div>
                <nav aria-label="Vision document views" className="vision-index-nav">
                  <Link href={detailPath} aria-current={!discussion ? "page" : undefined} className="vision-index-link">Vision document</Link>
                  <Link href={detailPath + "?view=discussion"} aria-current={discussion ? "page" : undefined} className="vision-index-link">Discussion ({selected.comments?.length ?? 0})</Link>
                </nav>
                {!discussion && <>
                <p className="max-w-3xl text-base font-normal leading-[1.65] text-slate-700 dark:text-slate-200">{selected.summary}</p>
                {!readingReview && <div className="vision-metric-tiles grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3" aria-label="This vision at a glance">
                  <div className="rounded-2xl bg-blue-50 p-4">
                    <p className="text-sm font-bold text-blue-900">Assigned reviewers</p>
                    <p className="mt-1 text-2xl font-extrabold text-blue-950">{selected.assignments.length}</p>
                  </div>
                  <div className="rounded-2xl bg-emerald-50 p-4">
                    <p className="text-sm font-bold text-emerald-900">Submitted responses</p>
                    <p className="mt-1 text-2xl font-extrabold text-emerald-950">{selectedSubmitted}</p>
                  </div>
                  <div className="rounded-2xl bg-amber-50 p-4">
                    <p className="text-sm font-bold text-amber-900">{owner ? selected.status === "approved" ? "Implementation readiness" : "Pending responses" : "Pending suggestions"}</p>
                    <p className="mt-1 text-2xl font-extrabold text-amber-950">{owner ? selected.status === "approved" ? selected.assignments.filter(a => !a.acknowledgedAt).length : selectedPending : selectedFeedback}</p>
                  </div>
                </div>}
                {!readingReview && <nav aria-label="On this vision page" className="flex flex-wrap gap-2 border-t border-slate-100 pt-5">
                  <a href="#vision-direction" className="inline-flex min-h-[44px] items-center rounded-full border border-blue-200 bg-blue-50 px-4 text-sm font-bold text-blue-800 hover:bg-blue-100">Read vision</a>
                  {selected.status === "approved" && <a href="#vision-response" className="inline-flex min-h-[44px] items-center rounded-full border border-blue-200 bg-blue-50 px-4 text-sm font-bold text-blue-800">Acknowledge vision</a>}
                  {selected.status === "approved" && <a href="#vision-accountability" className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 dark:border-slate-600 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:bg-slate-800">2027 tasks</a>}
                  <a href="#vision-reporting" className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 dark:border-slate-600 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:bg-slate-800">Monthly reports</a>
                  <a href="#vision-response" className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 dark:border-slate-600 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:bg-slate-800">{owner ? "Leader submissions" : "My response"}</a>
                  <Link href={detailPath + "?view=discussion"} className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 dark:border-slate-600 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:bg-slate-800">Questions & feedback</Link>
                </nav>}
                {!readingReview && <VisionShareButton
                  planId={selected.id}
                  planTitle={selected.title}
                  canInvite={owner && selected.status !== "approved"}
                  assignedIds={selected.assignments.map(a => a.userId)}
                  onInvited={() => refresh(selected.id)}
                  onNotice={setNotice}
                  onError={setError}
                />}
                {owner && selected.status !== "approved" && !editingVision ? <button type="button" className={secondary} onClick={() => setEditingVision(true)}>Edit pastoral direction</button> : null}
                {owner && selected.status !== "approved" && editingVision ? (
                  <form className="space-y-5 rounded-2xl border border-blue-100 bg-blue-50/40 dark:bg-slate-800 p-5 sm:p-7" onSubmit={e => { e.preventDefault(); void run("PATCH", { action: "update-plan", planId: selected.id, summary, content }, selected.id); }}>
                    <label className="block text-base font-bold">Summary<input className={field + " mt-1"} value={summary} onChange={e => setSummary(e.target.value)}/></label>
                    <label className="block text-base font-bold">Detailed direction<GrowingVisionTextarea className={field + " mt-2 font-normal leading-[1.8]"} value={content} onChange={e => setContent(e.target.value)} maxLength={20000}/></label>
                    <div className="flex flex-wrap gap-3"><button className={button} disabled={busy}>Save vision revision</button><button type="button" className={secondary} onClick={() => setEditingVision(false)}>Cancel editing</button></div>
                  </form>
                ) : <div id="vision-direction" aria-label="Complete proposed vision" className="reading-page w-full min-w-0 scroll-mt-24 border-t border-slate-200 pt-8 dark:border-slate-600">
                  {owner && <button type="button" className={secondary + " mb-5"} aria-expanded={showSectionTools} onClick={() => setShowSectionTools(value => !value)}>{showSectionTools ? "Hide section feedback tools" : "Show section feedback tools"}</button>}
                  <VisionDocument content={selected.content} onSuggest={owner && showSectionTools ? suggestFor : undefined} />
                </div>}
                <p className="border-t border-slate-100 pt-5 text-sm font-semibold text-slate-500 dark:text-slate-300">Version {selected.version} · Private leadership material</p>
                </>}
              </section>
              {!discussion && <>
              {readingReview && myAssignment && <section id="vision-response" className={panel + " scroll-mt-24 space-y-5"} aria-label="Complete vision review">
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-slate-950 dark:text-white">Your complete review</h2>
                  <p className="text-base leading-relaxed text-slate-700 dark:text-slate-200">Having read the proposed vision, write your suggestions, corrections, additions and recommendations in one document. Use a heading or topic reference for each point.</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">Review deadline: {formatDeadline(myAssignment.deadline)}.</p>
                  {myAssignment.submittedAt && <p role="status" className="font-semibold text-emerald-700 dark:text-emerald-300">Review submitted. You can read your response or submit a revised version below.</p>}
                </div>
                <label className="block font-semibold text-slate-900 dark:text-slate-100">Your suggestions and recommendations
                  <GrowingVisionTextarea className={field + " mt-2 font-normal leading-[1.8]"} value={proposal} onChange={e => setProposal(e.target.value)} placeholder={"Topic or heading\nYour suggestions, reasons and recommended action…\n\nNext topic…"} maxLength={12000}/>
                </label>
                <p className="text-sm text-slate-600 dark:text-slate-300 text-right">{proposal.length.toLocaleString("en-US")} / 12,000</p>
                <details className="rounded-lg border border-slate-200 p-4 dark:border-slate-600">
                  <summary className="cursor-pointer font-semibold">Delivery capacity and support (optional)</summary>
                  <label className="mt-4 block font-semibold">Delivery capacity<select className={field + " mt-2"} value={capacity} onChange={e => setCapacity(e.target.value)}><option value="full">Can deliver</option><option value="with_support">Can deliver with support</option><option value="revised">Recommend revised approach</option></select></label>
                  <label className="mt-4 block font-semibold">Resources, risks or help needed<GrowingVisionTextarea className={field + " mt-2 font-normal"} value={supportNeeds} onChange={e => setSupportNeeds(e.target.value)} maxLength={5000}/></label>
                </details>
                <div className="flex flex-wrap gap-3">
                  <button type="button" className={secondary} disabled={busy || Boolean(myAssignment.submittedAt)} onClick={() => void run("PATCH", { action: "save-response", planId: selected.id, capacity, proposal, supportNeeds }, selected.id)}>Save draft</button>
                  <button type="button" className="min-h-11 rounded-lg bg-[#FFE58F] px-5 py-3 font-bold text-[#29251F] disabled:opacity-50" disabled={busy || !proposal.trim()} onClick={() => void submitCompleteReview()}>I have read and submit review</button>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">Your complete response goes to the Senior Pastor for review. Existing discussion remains available separately.</p>
                {notice && <p role="status" className="text-sm font-semibold text-slate-700 dark:text-slate-200">{notice}</p>}
                {error && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">{error}</p>}
              </section>}
              {readingReview && <VisionShareButton planId={selected.id} planTitle={selected.title} assignedIds={selected.assignments.map(a => a.userId)} onNotice={setNotice} onError={setError}/>}
              {selected.ministryKey === "men" && <MenLegacyScorecard />}
              {selected.ministryKey === "women" && <TransformedWomenScorecard />}
              {(["worship", "young-adults", "kids"] as const).includes(selected.ministryKey as "worship" | "young-adults" | "kids") && <MinistryGrowthScorecard ministry={selected.ministryKey as "worship" | "young-adults" | "kids"} />}
              {selected.status === "approved" && <div id="vision-accountability" className="scroll-mt-24"><VisionMilestonePanel planId={selected.id} owner={owner} leaders={leaders} assignedLeaderIds={selected.assignments.map(a => a.userId)} /></div>}
              <div id="vision-reporting" className="scroll-mt-24"><VisionMinistryReporting owner={owner} ministryKey={selected.ministryKey} /></div>
              {owner ? (
                <section id="vision-response" className={panel + " scroll-mt-24 space-y-4"}>
                  <h3 className="text-2xl font-extrabold text-slate-950 dark:text-white">{selected.ministryKey === "churchwide" ? "Pastoral review invitations" : selected.status === "approved" ? "Implementation leaders" : "Assigned leaders"}</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4"><p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{churchwideReview ? "Invited reviewers" : "Assigned"}</p><p className="text-2xl font-extrabold text-slate-950 dark:text-white">{churchwideReview ? invitedReviewers.length : selected.assignments.length}</p></div>
                    <div className="rounded-xl bg-emerald-50 p-4"><p className="text-sm font-semibold text-emerald-800">{churchwideReview ? "Submitted feedback" : "Responded"}</p><p className="text-2xl font-extrabold text-emerald-950">{churchwideReview ? submittedReviewers.length : selectedSubmitted}</p></div>
                    <div className="rounded-xl bg-amber-50 p-4"><p className="text-sm font-semibold text-amber-900">{churchwideReview ? "Outstanding reviews" : selected.status === "approved" ? "Awaiting acknowledgement" : "Awaiting response"}</p><p className="text-2xl font-extrabold text-amber-950">{churchwideReview ? outstandingReviewers.length : selected.status === "approved" ? selected.assignments.filter(a => !a.acknowledgedAt).length : selectedPending}</p></div>
                  </div>
                  {churchwideReview && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-800">
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Last reminder sent: {lastReminder ? new Date(lastReminder.createdAt).toLocaleString() : "No reminder sent yet"}</p>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Notification delivery: {reminderDelivery}</p>
                      <button type="button" className={button} disabled={busy || outstandingReviewers.length === 0} onClick={async () => {
                        if (!window.confirm("Send the deadline reminder only to reviewers who have not submitted feedback?")) return;
                        setBusy(true); setError(""); setNotice("");
                        try {
                          const result = await request("POST", { action: "remind-outstanding-reviewers", planId: selected.id }) as Result & {
                            eligible?: number; sentInbox?: number; alreadySent?: number; acceptedByPushProviders?: number;
                            skippedNoDeviceUsers?: number; skippedPrefUsers?: number; failedUsers?: number;
                            configured?: boolean; errors?: string[];
                          };
                          const summary = `Outstanding reviewers ${result.eligible ?? 0} · Inbox ${result.sentInbox ?? 0} · Already sent ${result.alreadySent ?? 0} · Push accepted ${result.acceptedByPushProviders ?? 0} · No device ${result.skippedNoDeviceUsers ?? 0} · Notifications off ${result.skippedPrefUsers ?? 0} · Failed ${result.failedUsers ?? 0}.`;
                          if ((result.sentInbox ?? 0) > 0 && (!result.configured || !(result.acceptedByPushProviders ?? 0))) {
                            setError(summary + (result.errors?.length ? " " + result.errors.join(" · ") : " The in-app reminder is saved. Check Push notifications in each reviewer's Profile."));
                          } else {
                            setNotice(summary + " Provider acceptance does not guarantee a visible phone alert.");
                          }
                          await refresh(selected.id);
                        } catch (e) { setError(e instanceof Error ? e.message : "Could not send reminders."); }
                        finally { setBusy(false); }
                      }}>Send Reminder</button>
                    </div>
                  )}
                  {selected.ministryKey === "churchwide" && selected.status !== "approved" && (
                    <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-5">
                      <p className="text-base leading-relaxed text-slate-800 dark:text-slate-100">Invite every pastor registered in Shanah City's pastoral-role directory to review this proposal privately, submit corrections and comment on specific calendar months. You can also assign additional pastors individually below if they aren't in that directory.</p>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Registered pastoral reviewers: {pastoralReviewers.length ? pastoralReviewers.map(p => p.name).join(", ") : "No additional pastoral reviewers found in the role directory."}</p>
                      <button type="button" className={button} disabled={busy || !pastoralReviewers.length} onClick={() => void run("POST", { action: "assign-pastoral-team", planId: selected.id, deadline: bulkDeadline || undefined }, selected.id)}>Share privately with registered pastoral team</button>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Use <strong>Share Vision</strong> above to send the canonical review link after pastors are assigned. Send Reminder reaches only reviewers who have not submitted feedback.</p>
                    </div>
                  )}
                  {selected.status !== "approved" && (
                    <div className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-700 dark:bg-slate-800">
                      <h4 className="text-xl font-extrabold text-slate-950 dark:text-white">Review deadlines</h4>
                      <p className="text-base leading-[1.7] text-slate-700 dark:text-slate-200">Set one due date for everyone assigned to this proposal. New invitations can use the same date. You can extend it later without losing any responses.</p>
                      <label className="block space-y-2 text-base font-bold text-slate-900 dark:text-white">
                        Deadline for all invited reviewers
                        <input type="date" className={field} value={bulkDeadline} min={new Date().toISOString().slice(0,10)} onChange={e => { setBulkDeadline(e.target.value); setDeadline(e.target.value); }} />
                      </label>
                      <div className="flex flex-wrap gap-3">
                        <button type="button" className={button} disabled={busy || !bulkDeadline || !selected.assignments.length} onClick={() => void run("POST", { action: "set-review-deadline", planId: selected.id, deadline: bulkDeadline }, selected.id)}>Apply deadline to all {selected.assignments.length} reviewers</button>
                      </div>
                      <p className="text-sm leading-[1.6] text-slate-600 dark:text-slate-300">Deadline changes are visible to assigned reviewers. This date is informational and does not automatically lock their submissions.</p>
                    </div>
                  )}
                  {selected.assignments.length === 0 && <p className="text-base font-medium text-slate-600 dark:text-slate-300">No leaders assigned yet.</p>}
                  {selected.assignments.map(a => (
                    <div key={a.id} id={"vision-assignment-" + a.userId} className="scroll-mt-28 min-w-0 space-y-3 break-words rounded-2xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-5 text-base leading-relaxed">
                      <p className="text-lg font-extrabold text-slate-950 dark:text-white">{leaders.find(l => l.id === a.userId)?.name || "Assigned member"}</p>
                      <p className="text-sm font-semibold capitalize text-slate-600 dark:text-slate-300">{a.status.replaceAll("_"," ")} · {a.deadline ? "Due " + formatDeadline(a.deadline) : "No deadline set"}</p>
                      <div className="flex flex-wrap gap-2">
                        <span className={"rounded-full px-3 py-1 text-sm font-bold " + (a.acknowledgedAt ? "bg-blue-100 text-blue-900" : "bg-slate-200 text-slate-800 dark:text-slate-100")}>{a.acknowledgedAt ? "Vision read" : "Awaiting acknowledgement"}</span>
                        <span className={"rounded-full px-3 py-1 text-sm font-bold " + (a.submittedAt ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-950")}>{a.submittedAt ? "Review submitted" : "Awaiting proposal"}</span>
                      </div>
                      {a.proposal && <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-600"><h4 className="font-semibold">{a.submittedAt ? "Complete submitted review" : "Draft response"}</h4><VisionDocument content={a.proposal}/></div>}
                      {a.capacity && <p><strong>Capacity: </strong>{a.capacity}</p>}
                      {a.supportNeeds && <p><strong>Support needed: </strong>{a.supportNeeds}</p>}
                    </div>
                  ))}
                  <form className="space-y-5" onSubmit={async e => {
                    e.preventDefault();
                    if (!assignUserId) return;
                    const saved = await run("POST", { action: "assign", planId: selected.id, userId: assignUserId, deadline }, selected.id);
                    if (saved) { setAssignUserId(""); setSelectedMember(null); setMemberQuery(""); setMemberResults([]); }
                  }}>
                    <div className="space-y-2">
                      <label htmlFor="vision-member-search" className="block text-base font-bold text-slate-900 dark:text-slate-100">Search all registered church members</label>
                      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">Find any pastor or ministry leader by name or email. Review access is private and given only to people you invite.</p>
                      <input id="vision-member-search" type="search" autoComplete="off" className={field} value={memberQuery}
                        onChange={e => { setMemberQuery(e.target.value); setAssignUserId(""); setSelectedMember(null); setMemberResults([]); }}
                        placeholder="Type at least 2 letters of a name or email…" />
                      {memberSearching && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">Searching registered members…</p>}
                      {memberSearchError && <p role="alert" className="text-sm font-semibold text-red-700">{memberSearchError}</p>}
                      {selectedMember ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-300 bg-blue-50 p-4">
                        <p className="min-w-0 break-words font-bold text-blue-950">Selected: {selectedMember.name} <span className="block text-sm font-normal">{selectedMember.email}</span></p>
                        <button type="button" className={secondary} onClick={() => { setAssignUserId(""); setSelectedMember(null); setMemberQuery(""); }}>Change</button>
                      </div> : memberQuery.trim().length >= 2 && !memberSearching && !memberSearchError && memberResults.length === 0
                        ? <p className="text-sm text-slate-600 dark:text-slate-300">No matching registered members. Try another name or email.</p> : null}
                      {!selectedMember && memberResults.length > 0 && <div role="listbox" aria-label="Matching church members" className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 p-1">
                        {memberResults.map(member => <button key={member.id} type="button" role="option" aria-selected={false}
                          className="flex w-full min-w-0 flex-col gap-1 rounded-lg px-4 py-3 text-left hover:bg-blue-50 focus-visible:bg-blue-50"
                          onClick={() => { setSelectedMember(member); setAssignUserId(member.id); setMemberQuery(member.name); setMemberResults([]); }}>
                          <span className="break-words text-base font-bold text-slate-950 dark:text-white">{member.name}</span>
                          <span className="break-all text-sm text-slate-600 dark:text-slate-300">{member.email}</span>
                        </button>)}
                      </div>}
                    </div>
                    <label className="block text-base font-bold text-slate-900 dark:text-slate-100">{selected.status === "approved" ? "Implementation check-in deadline (optional)" : "Review deadline"}<input type="date" className={field + " mt-1"} value={deadline} onChange={e => setDeadline(e.target.value)}/></label>
                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{selected.status === "approved" ? "Assign an implementation leader without reopening the approved plan. Then assign specific tasks and deadlines in Monthly responsibilities & reminders." : "Invite this leader to review the working vision and submit their proposed contribution."}</p>
                    <button className={button} disabled={busy || !assignUserId}>{selected.status === "approved" ? "Assign implementation leader" : "Invite selected member privately"}</button>
                  </form>
                  <div className="border-t border-slate-200 dark:border-slate-600 pt-7">
                    <label className="block text-base font-bold text-slate-900 dark:text-slate-100">Pastoral review note<textarea className={field + " mt-2 min-h-[160px] resize-y"} value={feedbackNote} onChange={e => setFeedbackNote(e.target.value)} maxLength={1000}/></label>
                    {selected.status !== "approved" && <div className="mt-3 flex flex-wrap gap-2">
                      <button className={secondary} type="button" disabled={busy} onClick={() => void run("PATCH", { action: "request-revision", planId: selected.id, note: feedbackNote }, selected.id)}>Request revision</button>
                      <button className={button} type="button" disabled={busy} onClick={() => void run("PATCH", { action: "approve", planId: selected.id, note: feedbackNote }, selected.id)}>Approve plan</button>
                    </div>}
                  </div>
                  {(selected.audits?.length ?? 0) > 0 && (
                    <VisionApprovalHistory
                      audits={selected.audits ?? []}
                      comments={selected.comments ?? []}
                      people={leaders}
                      onViewSuggestion={commentId => {
                        setFocusedComment(commentId);
                        document.getElementById("vision-comment-" + commentId)?.scrollIntoView({ block: "start", behavior: "smooth" });
                      }}
                    />
                  )}
                </section>
              ) : myAssignment && selected.status === "approved" ? (
                <section id="vision-response" className={panel + " scroll-mt-24 space-y-5"}>
                  <h3 className="text-2xl font-extrabold text-slate-950 dark:text-white">My implementation commitment</h3>
                  <p className="text-base leading-relaxed text-slate-700 dark:text-slate-200">This annual vision has been approved by pastoral leadership. Read the direction above and acknowledge your responsibility for helping implement it. There is no new proposal required.</p>
                  <p className={"text-base font-bold " + (myAssignment.acknowledgedAt ? "text-emerald-800" : "text-amber-900")}>{myAssignment.acknowledgedAt ? "Vision acknowledged — ready for implementation" : "Awaiting your acknowledgement"}</p>
                  {!myAssignment.acknowledgedAt && <button type="button" className={button} disabled={busy} onClick={() => void run("PATCH", { action: "acknowledge", planId: selected.id }, selected.id)}>I have read and accept this vision</button>}
                  <p className="text-sm text-slate-600 dark:text-slate-300">Your assigned implementation tasks appear in Monthly responsibilities & reminders. Submit progress through your ministry monthly report.</p>
                  <a href="#vision-accountability" className={secondary}>View my implementation responsibilities</a>
                </section>
              ) : null}
              </>}
              {discussion && <section id="vision-feedback" className={panel + " vision-discussion scroll-mt-24 space-y-3"}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2>Questions &amp; suggestions</h2>
                  <button type="button" className={button} onClick={() => { setReplyToId(""); setShowComposer(true); }}>Add feedback</button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="sr-only" htmlFor="vision-discussion-search">Search discussion</label>
                  <input id="vision-discussion-search" type="search" className="vision-feedback-search" value={discussionSearch} onChange={e => { setDiscussionSearch(e.target.value); setReplyToId(""); }} placeholder="Search discussion" />
                  <select aria-label="Filter discussion" className="vision-feedback-search" value={discussionFilter} onChange={e => { setDiscussionFilter(e.target.value); setReplyToId(""); }}>
                    <option value="all">All feedback</option><option value="question">Questions</option><option value="suggestion">Suggestions</option><option value="pending">Pending suggestions</option><option value="reviewed">Reviewed suggestions</option>
                  </select>
                </div>
                {showComposer && !replyToId && feedbackForm}
                {commentId && !selected.comments?.some(c => c.id === commentId) && <p role="status" className="vision-muted">This feedback is no longer available. You can still read the discussion.</p>}
                {discussionComments.length === 0 && <p role="status" className="vision-muted">{selected.comments?.length ? "No feedback matches your search." : "No discussion yet."}</p>}
                {discussionComments.map(c => {
                  const open = expandedDiscussion === c.id;
                  return <article key={c.id} id={"vision-comment-" + c.id} className={"vision-discussion-item scroll-mt-28 min-w-0 break-words " + (focusedComment === c.id && open ? "vision-discussion-selected" : "")}>
                  {focusedComment === c.id && open && <p className="vision-feedback-topic px-2 pt-1">Selected feedback</p>}
                  <button type="button" aria-expanded={open} aria-controls={"vision-feedback-detail-" + c.id} className="vision-feedback-row vision-feedback-disclosure" onClick={() => setExpandedDiscussion(open ? "" : c.id)}>
                    <FeedbackRowContent comment={c} expanded={open} showSection/>
                  </button>
                  {open && <div id={"vision-feedback-detail-" + c.id} className="vision-feedback-detail space-y-2">
                  {c.referenceUrl && <a href={c.referenceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block break-all text-base font-bold text-blue-700 dark:text-blue-300 underline">Open creative reference</a>}
                  {c.kind === "idea" && <p className="mt-3 break-words text-base font-bold capitalize text-slate-700 dark:text-slate-200">Pastoral decision: {c.decision}{c.decisionNote ? " — " + c.decisionNote : ""}</p>}
                  {owner && c.kind === "idea" && <div className="mt-3 space-y-2">
                    <details>
                      <summary className="vision-action min-h-11 cursor-pointer py-2">Add decision note (optional)</summary>
                      <label className="block text-sm font-semibold">Note for {c.authorName}
                        <textarea className={field + " mt-1"} rows={2} maxLength={1000} value={decisionNotes[c.id] ?? ""} onChange={e => setDecisionNotes(old => ({ ...old, [c.id]: e.target.value }))} />
                      </label>
                    </details>
                    <div className="flex flex-wrap gap-2">
                    {(["accepted", "deferred", "declined"] as const).map(decision => (
                      <button key={decision} type="button" disabled={busy} className="rounded-xl border border-slate-300 dark:border-slate-500 bg-white dark:bg-slate-800 min-h-11 px-4 py-2 text-sm font-bold capitalize"
                        onClick={() => void run("PATCH", { action: "decide-comment", planId: selected.id, commentId: c.id, decision, note: decisionNotes[c.id] ?? "" }, selected.id)}>{decision}</button>
                    ))}
                    </div>
                  </div>}
                  <button type="button" className="vision-action min-h-11 px-1 text-left" onClick={() => startReply(c)}>Respond</button>
                  {showComposer && replyToId === c.id && feedbackForm}
                  </div>}
                </article>;
                })}

              </section>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

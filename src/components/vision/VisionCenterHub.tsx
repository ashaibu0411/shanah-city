"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type TextareaHTMLAttributes } from "react";
import { VisionDocument } from "@/components/vision/VisionDocument";
import { VisionAccountabilityOverview, VisionMilestonePanel, VisionMyUpcoming } from "@/components/vision/VisionMilestonePanel";
import { MyLeadershipDashboard } from "@/components/vision/MyLeadershipDashboard";
import { MenLegacyScorecard } from "@/components/vision/MenLegacyScorecard";
import { TransformedWomenScorecard } from "@/components/vision/TransformedWomenScorecard";
import { MinistryGrowthScorecard } from "@/components/vision/MinistryGrowthScorecard";
import Link from "next/link";
import { VisionShareButton } from "@/components/vision/VisionShareButton";
import { VisionMinistryReporting } from "@/components/vision/VisionMinistryReporting";
import { reviewerHasSubmitted } from "@/lib/vision-review-notifications";
import { VisionApprovalHistory } from "@/components/vision/VisionApprovalHistory";
import { MAX_VISION_INVITE_MEMBERS, toggleVisionInviteMember } from "@/lib/vision-invite-batch";
import "./vision-center.css";

type Assignment = {
  id: string; userId: string; status: string; deadline?: string | null;
  acknowledgedAt?: string | null; capacity?: string | null;
  proposal?: string | null; supportNeeds?: string | null; submittedAt?: string | null;
};
type Comment = { id: string; authorId?: string; authorName: string; kind: string; sectionKey: string; body: string; referenceUrl?: string | null; decision: string; decisionNote?: string | null; decidedAt?: string | null; decidedById?: string | null; createdAt: string };
type InboxFeedback = Comment & { planId: string; plan: { title: string } };
type AuditEvent = { id: string; actorId: string; action: string; detail?: string | null; createdAt: string };
type Plan = { id: string; createdById?: string; title: string; ministryKey: string; summary: string; content: string; status: string; version: number; assignments: Assignment[]; comments?: Comment[]; audits?: AuditEvent[]; _count?: { comments: number } };
type Ministry = { key: string; title: string };
type Leader = { id: string; name: string };
type SearchMember = Leader & { email: string };
type Result = { error?: string; plan?: Plan; plans?: Plan[]; ministries?: Ministry[]; isOwner?: boolean; leaders?: Leader[]; pastoralReviewers?: Leader[]; memberResults?: SearchMember[]; assignedMembers?: Leader[]; assignedCount?: number; alreadyAssignedCount?: number };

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

export function VisionCenterHub({ owner, planId, view = "visions" }: { owner: boolean; planId?: string; view?: VisionCenterView }) {
  const activeView = !owner && view === "feedback" ? "visions" : view;
  const [loading, setLoading] = useState(true);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [feedbackSearch, setFeedbackSearch] = useState("");
  const [feedbackInbox, setFeedbackInbox] = useState<InboxFeedback[]>([]);
  const [feedbackFilter, setFeedbackFilter] = useState("all");
  const [feedbackError, setFeedbackError] = useState("");
  const [focusedComment, setFocusedComment] = useState("");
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
  const [assignedMembers, setAssignedMembers] = useState<Leader[]>([]);
  const [inviteNotice, setInviteNotice] = useState("");
  const [inviteError, setInviteError] = useState("");
  const inviteInFlight = useRef(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [memberResults, setMemberResults] = useState<SearchMember[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<SearchMember[]>([]);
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
  const [busy, setBusy] = useState(false);
  const [editingVision, setEditingVision] = useState(false);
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
      const detail = await fetch("/api/vision/plans?planId=" + encodeURIComponent(id), { cache: "no-store" });
      if (!detail.ok) throw new Error("Unable to open this assignment.");
      const detailData = (await detail.json()) as Result;
      const plan = detailData.plan || null;
      setAssignedMembers(detailData.assignedMembers || []);
      setSelected(plan);
      if (plan) {
        setEditingVision(false);
        setSummary(plan.summary); setContent(plan.content);
        const own = plan.assignments[0];
        setCapacity(own?.capacity || "with_support");
        setProposal(own?.proposal || "");
        setSupportNeeds(own?.supportNeeds || "");
      }
    }
  }, []);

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
    if (!selected || selected.id !== planId) return;
    const params = new URLSearchParams(window.location.search);
    const commentId = params.get("comment");
    const assignmentId = params.get("assignment");
    if (commentId) {
      setFocusedComment(commentId);
      const target = document.getElementById("vision-comment-" + commentId);
      (target || document.getElementById("vision-feedback"))?.scrollIntoView({ block: "start", behavior: "smooth" });
      return;
    }
    if (assignmentId) {
      document.getElementById("vision-assignment-" + assignmentId)?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, [selected?.id, selected?.comments?.length, selected?.assignments.length, planId]);
  useEffect(() => {
    setSelectedMembers([]); setMemberQuery(""); setMemberResults([]);
    setMemberSearchError(""); setInviteNotice(""); setInviteError("");
  }, [planId]);

  useEffect(() => {
    if (!owner || !planId || memberQuery.trim().length < 2) {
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
  }, [owner, planId, memberQuery]);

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

  const assignmentPeople = [...new Map([...leaders, ...assignedMembers].map(person => [person.id, person])).values()];
  const assignedIds = new Set(selected?.assignments.map(assignment => assignment.userId));
  const myAssignment = selected?.assignments?.[0];
  const pendingFeedback = feedbackInbox.filter(c => c.kind === "idea" && c.decision === "pending").length;
  const feedbackByPlan = new Map<string, { title: string; entries: InboxFeedback[] }>();
  for (const c of feedbackInbox) {
    const matchesFilter = feedbackFilter === "all" || (feedbackFilter === "question" ? c.kind === "question" : c.kind === "idea" && (feedbackFilter === "pending" ? c.decision === "pending" : c.decision !== "pending"));
    const matchesSearch = `${c.authorName} ${c.plan.title} ${feedbackSectionName(c.sectionKey)} ${c.body}`.toLowerCase().includes(feedbackSearch.trim().toLowerCase());
    if (!matchesFilter || !matchesSearch) continue;
    const group = feedbackByPlan.get(c.planId) || { title: c.plan.title, entries: [] };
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
    commentFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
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
      </>}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {notice && <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">{notice}</p>}
      <div className="space-y-5">
        {!planId && owner && activeView === "feedback" && <section className={panel + " space-y-4"} id="feedback-inbox">
          <h2>Leadership feedback</h2>
          {!feedbackLoading && !feedbackError && <p className="vision-muted">{pendingFeedback} pending suggestions among the latest {feedbackInbox.length} feedback entries.</p>}
          <label className="block text-sm font-semibold">Search feedback
            <input type="search" className={field + " mt-1"} value={feedbackSearch} onChange={e => setFeedbackSearch(e.target.value)} placeholder="Pastor, vision, topic or comment" />
          </label>
          <select aria-label="Filter feedback" className={field} value={feedbackFilter} onChange={e => setFeedbackFilter(e.target.value)}>
            <option value="all">All feedback</option><option value="pending">Pending suggestions</option><option value="question">Questions</option><option value="reviewed">Reviewed suggestions</option>
          </select>
          {feedbackLoading && <p role="status">Loading feedback…</p>}
          {feedbackError && <p role="alert">{feedbackError}</p>}
          {!feedbackLoading && !feedbackError && feedbackByPlan.size === 0 && <p role="status">No feedback matches your filters.</p>}
          {!feedbackLoading && !feedbackError && Array.from(feedbackByPlan, ([id, group]) => (
            <div key={id} className="vision-feedback-group min-w-0">
              <h3>{group.title}</h3>
              {group.entries.map(c => <Link key={c.id} href={"/leadership/vision/" + encodeURIComponent(c.planId) + "?comment=" + encodeURIComponent(c.id)} className="vision-feedback-row">
                <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                  <strong className="min-w-0 break-words">{c.authorName}</strong>
                  <span className="vision-muted capitalize">{c.kind === "idea" ? c.decision : "Question"}</span>
                </div>
                <p className="vision-muted">{feedbackSectionName(c.sectionKey)} · {new Date(c.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver" })}</p>
                <p className="line-clamp-2 whitespace-pre-wrap break-words">{c.body}</p>
                <span className="vision-action">Read & respond →</span>
              </Link>)}
            </div>
          ))}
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
            <Link href={"/leadership/vision/" + encodeURIComponent(plan.id)} key={plan.id}
              className="vision-plan-link min-w-0 w-full text-left">
              <span className="block break-words text-base font-semibold leading-snug text-slate-950 dark:text-white">{plan.title}</span>
              <span className="mt-2 inline-block rounded-md bg-slate-100 dark:bg-slate-700 px-2 py-1 text-sm font-medium capitalize text-slate-800 dark:text-slate-100">{plan.status.replaceAll("_", " ")}</span>
              <span className="mt-2 block text-sm leading-relaxed text-slate-600 dark:text-slate-300">{plan.summary.length > 145 ? plan.summary.slice(0, 142) + "…" : plan.summary}</span>
              <span className="mt-2 block text-sm font-medium text-slate-700 dark:text-slate-200">{plan.assignments.length} leader {plan.assignments.length === 1 ? "assignment" : "assignments"} · {plan.assignments.filter(a => a.submittedAt).length} responses submitted</span>
              <span className="mt-2 inline-flex items-center vision-action">Read vision →</span>
            </Link>
          ))}
          </div>
          {owner && <p className="border-t pt-4 text-sm font-medium text-slate-600 dark:text-slate-300">New plans are private drafts, never public calendar events.</p>}
        </section>}
        <div className="min-w-0 space-y-8">
          {planId && !selected && <Link href="/leadership/vision" className="vision-back inline-flex min-h-11 items-center">← Back to all ministry visions</Link>}
          {planId && !selected && !error && <div role="status" className={panel + " text-lg font-semibold text-slate-700 dark:text-slate-200"}>Opening ministry vision…</div>}
          {owner && !planId && activeView === "visions" && !loading && !error && !selected && ministries.some(m => !plans.some(p => p.ministryKey === m.key)) && <button type="button" className={button} disabled={busy} onClick={() => void run("POST", { action: "initialize-2027" })}>Load missing private 2027 working drafts</button>}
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
                <p className="max-w-3xl text-base font-normal leading-[1.65] text-slate-700 dark:text-slate-200">{selected.summary}</p>
                <div className="vision-metric-tiles grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3" aria-label="This vision at a glance">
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
                </div>
                <nav aria-label="On this vision page" className="flex flex-wrap gap-2 border-t border-slate-100 pt-5">
                  <a href="#vision-direction" className="inline-flex min-h-[44px] items-center rounded-full border border-blue-200 bg-blue-50 px-4 text-sm font-bold text-blue-800 hover:bg-blue-100">Read vision</a>
                  {selected.status === "approved" && <a href="#vision-response" className="inline-flex min-h-[44px] items-center rounded-full border border-blue-200 bg-blue-50 px-4 text-sm font-bold text-blue-800">Acknowledge vision</a>}
                  {selected.status === "approved" && <a href="#vision-accountability" className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 dark:border-slate-600 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:bg-slate-800">2027 tasks</a>}
                  <a href="#vision-reporting" className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 dark:border-slate-600 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:bg-slate-800">Monthly reports</a>
                  <a href="#vision-response" className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 dark:border-slate-600 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:bg-slate-800">{owner ? "Leader submissions" : "My response"}</a>
                  <a href="#vision-feedback" className="inline-flex min-h-[44px] items-center rounded-full border border-slate-200 dark:border-slate-600 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:bg-slate-800">Questions & feedback</a>
                </nav>
                <VisionShareButton
                  planId={selected.id}
                  planTitle={selected.title}
                  onNotice={setNotice}
                  onError={setError}
                />
                {owner && selected.status !== "approved" && !editingVision ? <button type="button" className={secondary} onClick={() => setEditingVision(true)}>Edit pastoral direction</button> : null}
                {owner && selected.status !== "approved" && editingVision ? (
                  <form className="space-y-5 rounded-2xl border border-blue-100 bg-blue-50/40 dark:bg-slate-800 p-5 sm:p-7" onSubmit={e => { e.preventDefault(); void run("PATCH", { action: "update-plan", planId: selected.id, summary, content }, selected.id); }}>
                    <label className="block text-base font-bold">Summary<input className={field + " mt-1"} value={summary} onChange={e => setSummary(e.target.value)}/></label>
                    <label className="block text-base font-bold">Detailed direction<GrowingVisionTextarea className={field + " mt-2 font-normal leading-[1.8]"} value={content} onChange={e => setContent(e.target.value)} maxLength={20000}/></label>
                    <div className="flex flex-wrap gap-3"><button className={button} disabled={busy}>Save vision revision</button><button type="button" className={secondary} onClick={() => setEditingVision(false)}>Cancel editing</button></div>
                  </form>
                ) : <div id="vision-direction" className="reading-page w-full min-w-0 scroll-mt-24 border-t border-slate-200 pt-8 dark:border-slate-600"><VisionDocument content={selected.content} onSuggest={suggestFor} /></div>}
                <p className="border-t border-slate-100 pt-5 text-sm font-semibold text-slate-500 dark:text-slate-300">Version {selected.version} · Private leadership material</p>
              </section>
              {selected.ministryKey === "men" && <MenLegacyScorecard />}
              {selected.ministryKey === "women" && <TransformedWomenScorecard />}
              {(["worship", "young-adults", "kids"] as const).includes(selected.ministryKey as "worship" | "young-adults" | "kids") && <MinistryGrowthScorecard ministry={selected.ministryKey as "worship" | "young-adults" | "kids"} />}
              {selected.status === "approved" && <div id="vision-accountability" className="scroll-mt-24"><VisionMilestonePanel planId={selected.id} owner={owner} leaders={assignmentPeople} assignedLeaderIds={selected.assignments.map(a => a.userId)} /></div>}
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
                      <p className="text-base leading-relaxed text-slate-800 dark:text-slate-100">Invite every pastor registered in Shanah City's pastoral-role directory to review this proposal privately, submit corrections and comment on specific calendar months. You can also select additional pastors below if they aren't in that directory.</p>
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
                  <form className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-600" aria-label="Invite members privately" onSubmit={async e => {
                    e.preventDefault();
                    if (!selectedMembers.length || busy || inviteInFlight.current) return;
                    inviteInFlight.current = true;
                    setBusy(true); setInviteNotice(""); setInviteError(""); setError(""); setNotice("");
                    try {
                      const result = await request("POST", { action: "assign-members", planId: selected.id, userIds: selectedMembers.map(member => member.id), deadline });
                      const count = result.assignedCount ?? 0;
                      const skipped = result.alreadyAssignedCount ?? 0;
                      setInviteNotice(
                        (count ? (selected.status === "approved" ? "Assigned " : "Invited ") + count + (count === 1 ? " member." : " members.") : "No new invitations needed.")
                        + (skipped ? " " + skipped + " already assigned; no duplicate invitation sent." : "")
                      );
                      setSelectedMembers([]); setMemberQuery(""); setMemberResults([]);
                      setMemberSearchError("");
                      try { await refresh(selected.id); }
                      catch { setInviteError("Invitations saved, but the reviewer list could not refresh. Reload to see the updated list."); }
                    } catch (e) {
                      setInviteError(e instanceof Error ? e.message : "Could not invite members. Your selection is kept; try again.");
                    } finally { inviteInFlight.current = false; setBusy(false); }
                  }}>
                    <h4 className="text-lg font-semibold text-slate-950 dark:text-white">{selected.status === "approved" ? "Assign implementation leaders" : "Invite reviewers"}</h4>
                    <fieldset disabled={busy} className="min-w-0 space-y-4">
                      <div className="space-y-2">
                        <label htmlFor="vision-member-search" className="block text-base font-semibold text-slate-900 dark:text-slate-100">Search all registered church members</label>
                        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">Search by name or email, select members, then search for more. Access is private.</p>
                        <input id="vision-member-search" type="search" autoComplete="off" className={field} value={memberQuery}
                          onChange={e => { const query = e.target.value; setMemberQuery(query); setMemberResults([]); setMemberSearchError(""); setMemberSearching(query.trim().length >= 2); }}
                          onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
                          placeholder="Type at least 2 letters of a name or email…" />
                        {memberSearching && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">Searching registered members…</p>}
                        {memberSearchError && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">{memberSearchError}</p>}
                        {memberQuery.trim().length >= 2 && !memberSearching && !memberSearchError && memberResults.length === 0 &&
                          <p className="text-sm text-slate-600 dark:text-slate-300">No matching registered members. Try another name or email.</p>}
                        {memberResults.length > 0 && <div role="group" aria-label="Matching church members" className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-600 dark:border-slate-600 dark:bg-slate-800">
                          {memberResults.map(member => {
                            const alreadyAssigned = assignedIds.has(member.id);
                            const checked = selectedMembers.some(item => item.id === member.id);
                            return <label key={member.id} className={"flex min-h-11 min-w-0 items-center gap-3 px-3 py-2.5 " + (alreadyAssigned ? "opacity-70" : "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700")}>
                              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#10264a] focus-visible:ring-2 focus-visible:ring-[var(--premium-gold)]" checked={alreadyAssigned || checked}
                                disabled={alreadyAssigned || (!checked && selectedMembers.length >= MAX_VISION_INVITE_MEMBERS)}
                                onChange={() => setSelectedMembers(current => toggleVisionInviteMember(current, member))}/>
                              <span className="min-w-0 flex-1">
                                <span className="block break-words text-base font-semibold text-slate-950 dark:text-white">{member.name}</span>
                                <span className="block break-all text-sm text-slate-600 dark:text-slate-300">{member.email}</span>
                                {alreadyAssigned && <span className="block text-sm font-semibold text-slate-600 dark:text-slate-300">Already invited</span>}
                              </span>
                            </label>;
                          })}
                        </div>}
                      </div>
                      <div className="space-y-2">
                        <p aria-live="polite" className="font-semibold text-slate-900 dark:text-white">{selectedMembers.length} selected</p>
                        {selectedMembers.length > 0 && <ul aria-label="Selected members" className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-600 dark:border-slate-600">
                          {selectedMembers.map(member => <li key={member.id} className="flex min-w-0 items-center justify-between gap-2">
                            <span className="min-w-0 break-words text-sm font-medium text-slate-900 dark:text-white">{member.name}<span className="block break-all font-normal text-slate-600 dark:text-slate-300">{member.email}</span></span>
                            <button type="button" className="vision-action min-h-11 shrink-0 px-2" aria-label={"Remove " + member.name} onClick={() => setSelectedMembers(current => current.filter(item => item.id !== member.id))}>Remove</button>
                          </li>)}
                        </ul>}
                        {selectedMembers.length >= MAX_VISION_INVITE_MEMBERS && <p className="text-sm text-slate-600 dark:text-slate-300">50 members per invitation batch. Invite this group before selecting more.</p>}
                      </div>
                      <label className="block text-base font-semibold text-slate-900 dark:text-slate-100">{selected.status === "approved" ? "Implementation check-in deadline (optional)" : "Review deadline for selected members (optional)"}
                        <input type="date" className={field + " mt-1"} value={deadline} onChange={e => setDeadline(e.target.value)}/>
                      </label>
                      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">Existing reviewers' deadlines and responses stay unchanged.</p>
                      <button type="submit" className={button + " w-full sm:w-auto"} disabled={busy || !selectedMembers.length}>{busy && inviteInFlight.current ? "Saving invitations…" : (selected.status === "approved" ? "Assign " : "Invite ") + selectedMembers.length + (selectedMembers.length === 1 ? " member" : " members") + (selected.status === "approved" ? "" : " privately")}</button>
                    </fieldset>
                    {inviteNotice && <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100">{inviteNotice}</p>}
                    {inviteError && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">{inviteError}</p>}
                  </form>
                  {selected.assignments.length === 0 && <p className="text-base font-medium text-slate-600 dark:text-slate-300">No leaders assigned yet.</p>}
                  {selected.assignments.map(a => (
                    <div key={a.id} id={"vision-assignment-" + a.userId} className="scroll-mt-28 min-w-0 space-y-3 break-words rounded-2xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-5 text-base leading-relaxed">
                      <p className="text-lg font-extrabold text-slate-950 dark:text-white">{assignmentPeople.find(l => l.id === a.userId)?.name || "Member account unavailable"}</p>
                      <p className="text-sm font-semibold capitalize text-slate-600 dark:text-slate-300">{a.status.replaceAll("_"," ")} · {a.deadline ? "Due " + formatDeadline(a.deadline) : "No deadline set"}</p>
                      <div className="flex flex-wrap gap-2">
                        <span className={"rounded-full px-3 py-1 text-sm font-bold " + (a.acknowledgedAt ? "bg-blue-100 text-blue-900" : "bg-slate-200 text-slate-800 dark:text-slate-100")}>{a.acknowledgedAt ? "Vision read" : "Awaiting acknowledgement"}</span>
                        <span className={"rounded-full px-3 py-1 text-sm font-bold " + (a.submittedAt ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-950")}>{a.submittedAt ? "Review submitted" : "Awaiting proposal"}</span>
                      </div>
                      {a.proposal && <p className="whitespace-pre-wrap break-words pt-2 leading-[1.8]"><strong>Proposal: </strong>{a.proposal}</p>}
                      {a.capacity && <p><strong>Capacity: </strong>{a.capacity}</p>}
                      {a.supportNeeds && <p><strong>Support needed: </strong>{a.supportNeeds}</p>}
                    </div>
                  ))}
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
                      people={assignmentPeople}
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
              ) : myAssignment && selected.status !== "approved" ? (
                <section id="vision-response" className={panel + " scroll-mt-24 space-y-5"}>
                  <h3 className="text-2xl font-extrabold text-slate-950 dark:text-white">{selected.ministryKey === "churchwide" ? "Your pastoral assessment of this proposal" : "My response"}</h3>
                  <div className="grid gap-3 sm:grid-cols-3" aria-label="Your review progress">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4">
                      <p className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-300">Step 1 · Read</p>
                      <p className="mt-1 font-bold text-slate-900 dark:text-slate-100">{myAssignment.acknowledgedAt ? "Acknowledged" : "Not yet acknowledged"}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4">
                      <p className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-300">Step 2 · Respond</p>
                      <p className="mt-1 font-bold text-slate-900 dark:text-slate-100">{myAssignment.proposal?.trim() ? "Draft available" : "Write your response"}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4">
                      <p className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-300">Step 3 · Submit</p>
                      <p className="mt-1 font-bold text-slate-900 dark:text-slate-100">{myAssignment.submittedAt ? "Submitted" : "Awaiting submission"}</p>
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Review deadline: {formatDeadline(myAssignment.deadline)}. Save your draft as often as needed before submitting.</p>
                  <p className="text-base font-bold capitalize text-slate-700 dark:text-slate-200">{myAssignment.status.replaceAll("_", " ")}</p>
                  {!myAssignment.acknowledgedAt && <button type="button" className={secondary} disabled={busy} onClick={() => void run("PATCH", { action: "acknowledge", planId: selected.id }, selected.id)}>I have read the vision</button>}
                  <label className="block text-base font-bold text-slate-900 dark:text-slate-100">Delivery capacity<select className={field + " mt-2"} value={capacity} onChange={e => setCapacity(e.target.value)}><option value="full">Can deliver</option><option value="with_support">Can deliver with support</option><option value="revised">Recommend revised approach</option></select></label>
                  <label className="block text-base font-bold text-slate-900 dark:text-slate-100">{selected.ministryKey === "churchwide" ? "My full pastoral review, corrections and additions" : "My proposal and creative ideas"}<GrowingVisionTextarea className={field + " mt-2"} value={proposal} onChange={e => setProposal(e.target.value)} placeholder="What do you affirm? What would you change or add? What is achievable? What leadership, budget or preparation would it require?" maxLength={12000}/></label>
                  <label className="block text-base font-bold text-slate-900 dark:text-slate-100">Resources, risks or help needed<GrowingVisionTextarea className={field + " mt-2"} value={supportNeeds} onChange={e => setSupportNeeds(e.target.value)} maxLength={5000}/></label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={secondary} disabled={busy} onClick={() => void run("PATCH", { action: "save-response", planId: selected.id, capacity, proposal, supportNeeds }, selected.id)}>Save draft</button>
                    <button type="button" className={button} disabled={busy || !proposal.trim()} onClick={() => void run("PATCH", { action: "submit", planId: selected.id, capacity, proposal, supportNeeds }, selected.id)}>Submit for pastoral review</button>
                  </div>
                </section>
              ) : null}
              <section id="vision-feedback" className={panel + " scroll-mt-24 space-y-4"}>
                <h3 className="text-2xl font-extrabold text-slate-950 dark:text-white">{selected.ministryKey === "churchwide" ? "Pastoral corrections, additions & calendar feedback" : "Questions, suggestions & corrections"}</h3>
                <p className="text-base leading-relaxed text-slate-700 dark:text-slate-200">Select a specific section or calendar month, explain what should change and why, and submit your recommendation. You can comment as many times as needed. The Senior Pastor reviews every suggestion before revising the vision.</p>
                {selected.comments?.length === 0 && <p className="text-base font-medium text-slate-600 dark:text-slate-300">No discussion yet.</p>}
                {selected.comments?.map(c => <article key={c.id} id={"vision-comment-" + c.id} className={"scroll-mt-28 min-w-0 space-y-3 break-words rounded-2xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 p-5 sm:p-7 " + (focusedComment === c.id ? "ring-4 ring-blue-500" : "")}>
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-300">{c.authorName} · {c.kind === "idea" ? "Suggestion" : "Question"} · {feedbackSectionName(c.sectionKey)} · {new Date(c.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver" })}</p>
                  <button type="button" className={secondary} onClick={() => { setSectionKey(c.sectionKey); setCommentKind("question"); setCommentText(old => old || ("Reply to " + c.authorName + ": ")); commentFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Respond</button>
                  <p className="mt-3 whitespace-pre-wrap break-words text-[17px] leading-[1.8] text-slate-900 dark:text-slate-100">{c.body}</p>
                  {c.referenceUrl && <a href={c.referenceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block break-all text-base font-bold text-blue-700 underline">Open creative reference</a>}
                  {c.kind === "idea" && <p className="mt-3 break-words text-base font-bold capitalize text-blue-800">Pastoral decision: {c.decision}{c.decisionNote ? " — " + c.decisionNote : ""}</p>}
                  {owner && c.kind === "idea" && <div className="mt-3 flex flex-wrap gap-2">
                    {(["accepted", "deferred", "declined"] as const).map(decision => (
                      <button key={decision} type="button" disabled={busy} className="rounded-xl border border-slate-300 dark:border-slate-500 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-bold capitalize"
                        onClick={() => void run("PATCH", { action: "decide-comment", planId: selected.id, commentId: c.id, decision, note: feedbackNote }, selected.id)}>{decision}</button>
                    ))}
                  </div>}
                </article>)}
                <form ref={commentFormRef} className="scroll-mt-28 space-y-5 border-t border-slate-200 dark:border-slate-600 pt-7" onSubmit={async e => { e.preventDefault(); const saved = await run("POST", { action: "comment", planId: selected.id, body: commentText, kind: commentKind, sectionKey, referenceUrl: designLink }, selected.id); if (saved) { setCommentText(""); setDesignLink(""); } }}>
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
                  <label className="block space-y-2 text-base font-bold text-slate-900 dark:text-slate-100">Your detailed feedback<GrowingVisionTextarea className={field + " font-normal leading-[1.8]"} value={commentText} onChange={e => setCommentText(e.target.value)} placeholder="What do you recommend? Why? Is it achievable? Suggest dates, budget, responsible leaders, changes or alternatives here. The text area grows as you write." required maxLength={8000}/></label>
                  <input type="url" className={field} value={designLink} onChange={e => setDesignLink(e.target.value)} placeholder="Optional HTTPS design link (Canva, Figma, mood board...)" maxLength={1000}/>
                  <button className={button} disabled={busy || !commentText.trim()}>Submit feedback to pastoral review</button>
                </form>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

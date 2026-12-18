import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getVisionActor, VISION_MINISTRIES } from "@/lib/vision-center-access-server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { canManageChurchEvents } from "@/lib/group-permissions-server";
import { getGroups } from "@/lib/group-server";
import { isGroupMember } from "@/lib/group-admin-utils";
import { isPrivateChurchCalendarEvent } from "@/lib/calendar-utils";
import { reviewerHasSubmitted, visionCommentHref, visionPlanHref, visionSubmissionHref } from "@/lib/vision-review-notifications";
import { VISION_MONTHS, visionMonth, visionMonthExcerpts, visionMonthFeedback, explicitVisionDates, calendarPlanningDates, sameDayPlanningChecks, type PlanningDateRow } from "@/lib/vision-meeting-calendar";
import "@/components/vision/vision-center.css";

export const dynamic = "force-dynamic";

const panel = "vision-panel min-w-0 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 p-4 sm:p-6";
const field = "w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100";
const link = "font-semibold underline underline-offset-4";
const muted = "text-sm text-slate-600 dark:text-slate-300";
const label = (key: string) => VISION_MINISTRIES.find(m => m.key === key)?.title.replace(/^2027 /, "").replace(/ Vision & Leadership Plan$/, "").replace(/ Master Vision — Pastoral Review Proposal$/, "wide") ?? key;
const dateLabel = (date: Date) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver" }).format(date);
const submitted = (a: { submittedAt: Date | null; status: string }) => Boolean(a.submittedAt) || a.status === "submitted";

export default async function VisionMeetingPage({ searchParams }: { searchParams: Promise<{ ministry?: string; month?: string }> }) {
  const { user, isOwner } = await getVisionActor();
  if (!user) redirect("/sign-in?next=/leadership/vision/meeting");
  if (!isOwner) notFound();
  const query = await searchParams;
  const month = visionMonth(query.month);
  const plans = await prisma.visionPlan.findMany({
    where: { year: 2027 },
    orderBy: { title: "asc" },
    include: { assignments: { orderBy: { createdAt: "asc" } }, comments: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  });
  const selected = plans.find(p => p.ministryKey === query.ministry) ?? plans.find(p => p.ministryKey === "churchwide") ?? plans[0];
  const selectedAssignments = selected?.assignments ?? [];
  const selectedComments = selected?.comments ?? [];
  const people = [...new Set([...selectedAssignments.map(a => a.userId), ...selectedComments.map(c => c.authorId)])];
  const users = await prisma.user.findMany({ where: { id: { in: people } }, select: { id: true, name: true, displayName: true } });
  const names = new Map(users.map(u => [u.id, u.displayName || u.name]));
  for (const c of selectedComments) if (!names.has(c.authorId)) names.set(c.authorId, c.authorName);
  const authors = new Set(selectedComments.map(c => c.authorId));
  const waiting = selectedAssignments.filter(a => a.userId !== user.id && !reviewerHasSubmitted(a, authors));
  const monthGroups = plans.map(plan => ({
    plan,
    excerpts: visionMonthExcerpts(plan.content, month),
    suggestions: plan.comments.filter(c => visionMonthFeedback(c.sectionKey, c.body, month)),
    proposals: plan.assignments.filter(a => submitted(a) && a.proposal && visionMonthExcerpts(a.proposal, month).length),
  })).filter(g => g.excerpts.length || g.suggestions.length || g.proposals.length);
  const events = await (async () => {
    try {
      const admin = await canManageAsAdmin(user);
      const church = await canManageChurchEvents(user);
      const groupIds = admin ? [] : (await getGroups()).filter(g => isGroupMember(g, user.id)).map(g => g.id);
      return await prisma.churchEvent.findMany({
        where: { archived: false, ...(admin ? {} : { OR: [{ groupId: null, ...(church ? {} : { published: true }) }, { groupId: { in: groupIds }, published: true }] }) },
        select: { id: true, title: true, date: true, time: true, startsOn: true, endsOn: true, recurringWeekday: true, recurringMonthDay: true, published: true },
        orderBy: { title: "asc" },
      });
    } catch { return null; }
  })();
  const bookings = (events ?? []).map(e => ({ ...e, title: isPrivateChurchCalendarEvent(e) ? "Private calendar hold" : e.title, dates: calendarPlanningDates(e, month) })).filter(e => e.dates.length);
  const unresolvedBookings = (events ?? []).filter(e => !e.startsOn && !e.endsOn && !VISION_MONTHS.some(m => calendarPlanningDates(e, m).length));
  const dateRows: PlanningDateRow[] = [];
  for (const { plan, excerpts, suggestions, proposals } of monthGroups) {
    for (const entry of [...excerpts, ...suggestions.map(c => ({ text: c.body, dates: explicitVisionDates(c.body, month) })), ...proposals.flatMap(a => visionMonthExcerpts(a.proposal!, month))]) {
      for (const date of entry.dates) dateRows.push({ id: plan.id, source: "plan:" + plan.id, label: label(plan.ministryKey) + " (vision reference)", date });
    }
  }
  for (const event of bookings) for (const date of event.dates) dateRows.push({ id: event.id, source: "event:" + event.id, label: event.title + (event.published ? " (published)" : " (unpublished)"), date, time: event.time });
  const overlaps = sameDayPlanningChecks(dateRows);
  const href = (m: string) => "/leadership/vision/meeting?" + new URLSearchParams({ ministry: selected?.ministryKey ?? "", month: m }).toString() + "#monthly-calendar";
  return <main className="directory-page vision-center-readable w-full min-w-0 space-y-4 pb-24 font-sans text-slate-900 dark:text-slate-100">
    <Link className="inline-flex min-h-11 items-center font-semibold" href="/leadership/vision">← Vision Center</Link>
    <header className="vision-heading">
      <p className="vision-kicker">Senior Pastor workspace</p>
      <h1 className="font-display">2027 ministry discussion &amp; calendar</h1>
      <p>Year of Expansion</p>
    </header>
    <nav className="vision-index-nav" aria-label="Meeting sections">
      <a className="vision-index-link" href="#ministry-feedback">Ministry feedback</a>
      <a className="vision-index-link" href="#monthly-calendar">Monthly coordination</a>
    </nav>
    <section id="ministry-feedback" className={panel + " scroll-mt-24 space-y-4"}>
      <h2>Ministry feedback</h2>
      <form method="get" action="/leadership/vision/meeting" className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex-1 font-semibold">Choose a ministry
          <select className={field} name="ministry" defaultValue={selected?.ministryKey ?? ""}>
            {!plans.length && <option value="">No ministry plans</option>}
            {plans.map(p => <option key={p.id} value={p.ministryKey}>{label(p.ministryKey)}</option>)}
          </select>
        </label>
        <input type="hidden" name="month" value={month} />
        <button className="min-h-11 rounded-lg bg-[#10264a] px-5 py-2 font-semibold text-white" type="submit">View feedback</button>
      </form>
      {selected ? <>
        <div className="border-y border-slate-200 py-3 dark:border-slate-600">
          <h3 className="font-semibold">{selected.title}</h3>
          <p className={muted}>{selectedComments.length} comments • {selectedAssignments.filter(submitted).length} submitted reviews • {waiting.length} awaiting response</p>
          <Link className={link} href={visionPlanHref(selected.id)}>Open vision and make decisions</Link>
        </div>
        {waiting.length > 0 && <p className={muted}>Awaiting: {waiting.map(a => names.get(a.userId) ?? "Assigned reviewer").join(", ")}</p>}
        {!people.some(id => selectedComments.some(c => c.authorId === id) || selectedAssignments.some(a => a.userId === id && submitted(a))) && <p>No feedback submitted yet.</p>}
        {people.filter(id => selectedComments.some(c => c.authorId === id) || selectedAssignments.some(a => a.userId === id && submitted(a))).sort((a,b) => (names.get(a) ?? "").localeCompare(names.get(b) ?? "")).map(id => <article key={id} className="space-y-3 border-b border-slate-200 pb-5 dark:border-slate-600">
          <h3 className="text-lg font-bold">{names.get(id) ?? "Reviewer"}</h3>
          {selectedAssignments.filter(a => a.userId === id && submitted(a)).map(a => <div key={a.id} className="space-y-2">
            <h4 className="font-semibold">Submitted leader review{a.submittedAt ? " — " + dateLabel(a.submittedAt) : ""}</h4>
            {([["Capacity", a.capacity], ["Proposals", a.proposal], ["Support needed", a.supportNeeds]] as const).filter(([,value]) => value).map(([title,value]) => <div key={title}><p className="font-medium">{title}</p><p className="whitespace-pre-wrap break-words">{value}</p></div>)}
            <Link className={link} href={visionSubmissionHref(selected.id,id)}>Open original review</Link>
          </div>)}
          {selectedComments.filter(c => c.authorId === id).map(c => <div key={c.id} className="space-y-1 border-t border-slate-200 pt-3 dark:border-slate-600">
            <p className={muted}>{c.kind === "idea" ? "Suggestion" : "Question"} — {c.sectionKey === "general" ? "General" : c.sectionKey} — {dateLabel(c.createdAt)}</p>
            <p className="whitespace-pre-wrap break-words">{c.body}</p>
            <p className={muted}>Decision: {c.decision}{c.decisionNote ? " — " + c.decisionNote : ""}</p>
            <Link className={link} href={visionCommentHref(selected.id,c.id)}>Open discussion</Link>
          </div>)}
        </article>)}
      </> : <p>No 2027 vision plans have been created yet.</p>}
    </section>
    <section id="monthly-calendar" className={panel + " scroll-mt-24 space-y-5"}>
      <h2>Monthly coordination</h2>
      <p className={muted}>Compare proposed ministry activities, feedback and calendar bookings. Dates in vision documents are not bookings.</p>
      <nav className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="2027 months">
        {VISION_MONTHS.map(m => <Link key={m} href={href(m)} aria-current={month === m ? "page" : undefined} className={"min-h-11 rounded-lg border px-2 py-3 text-center text-sm font-semibold " + (month === m ? "bg-[#10264a] text-white border-[#10264a]" : "border-slate-300 dark:border-slate-500")}>{m}</Link>)}
      </nav>
      <h3 className="text-xl font-bold">{month} 2027</h3>
      {events === null && <p role="alert" className="font-semibold">Calendar unavailable. Date clashes cannot be fully checked.</p>}
      <div className="border-y border-slate-200 py-3 dark:border-slate-600">
        <h4 className="font-bold">Dates to coordinate ({overlaps.length})</h4>
        <p className={muted}>Same-day references need review; they may be the same event or happen at different times.</p>
        {overlaps.length ? <ul className="space-y-2 pt-2">{overlaps.map(o => <li key={o.date}><strong>{o.date}</strong><ul className="list-disc pl-5">{o.rows.map(r => <li key={r.source}>{r.label}{r.time ? " — " + r.time : ""}</li>)}</ul></li>)}</ul> : <p>No same-day references found in the available dated information.</p>}
      </div>
      <h4 className="font-bold">Ministry plans and date suggestions</h4>
      {!monthGroups.length && <p>No explicit references to {month} found in the stored vision plans or submitted feedback.</p>}
      {monthGroups.map(g => <article key={g.plan.id} className="space-y-2 border-b border-slate-200 pb-4 dark:border-slate-600">
        <h5 className="font-semibold">{label(g.plan.ministryKey)} <span className={muted}>({g.plan.status})</span></h5>
        {g.excerpts.map(e => <p key={e.text} className="whitespace-pre-wrap break-words">{e.text}</p>)}
        {g.suggestions.map(c => <div key={c.id}><p className={muted}>{c.authorName} — feedback ({c.decision})</p><p className="whitespace-pre-wrap break-words">{c.body}</p></div>)}
        {g.proposals.map(a => <div key={a.id}><p className={muted}>Submitted leader proposal (date reference)</p>{visionMonthExcerpts(a.proposal!, month).map(e => <p key={e.text} className="whitespace-pre-wrap break-words">{e.text}</p>)}</div>)}
        <Link className={link} href={visionPlanHref(g.plan.id)}>Open ministry plan</Link>
      </article>)}
      <h4 className="font-bold">Calendar bookings and holds</h4>
      {events !== null && !bookings.length && <p>No dated calendar entries matched this month.</p>}
      {bookings.map(e => <article key={e.id} className="border-b border-slate-200 pb-3 dark:border-slate-600">
        <p className="font-semibold">{e.title} <span className={muted}>({e.published ? "published" : "unpublished"})</span></p>
        <p className="break-words">{e.dates.join(", ")}{e.time ? " — " + e.time : ""}</p>
      </article>)}
      {unresolvedBookings.length > 0 && <details><summary className="font-semibold">Calendar entries without a recognized date ({unresolvedBookings.length})</summary><ul className="list-disc pl-5">{unresolvedBookings.map(e => <li key={e.id}>{isPrivateChurchCalendarEvent(e) ? "Private calendar hold" : e.title + " — " + e.date}</li>)}</ul></details>}
      <details><summary className="font-semibold">Ministries without a specific {month} reference</summary><ul className="list-disc pl-5">{plans.filter(p => !monthGroups.some(g => g.plan.id === p.id)).map(p => <li key={p.id}><Link href={visionPlanHref(p.id)} className={link}>{label(p.ministryKey)}</Link></li>)}</ul><p className={muted}>Recurring duties, undated activities, volunteer availability and outside commitments still require discussion.</p></details>
      <p className={muted}>This view is read-only. Confirm final dates, times, shared facilities and volunteer capacity before scheduling or publishing any event.</p>
    </section>
  </main>;
}

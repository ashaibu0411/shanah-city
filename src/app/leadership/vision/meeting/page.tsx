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
import { VISION_MONTHS, visionMonth, visionMonthExcerpts, visionMonthFeedback, explicitVisionDates, calendarPlanningDates, monthlyPlanningAgenda, planningDateLabel, planningWeeklyLimit, explicitPlanningTimeRange, recurringVisionGatheringExcerpts, type MonthlyPlanningItem } from "@/lib/vision-meeting-calendar";
import "@/components/vision/vision-center.css";

export const dynamic = "force-dynamic";

const panel = "vision-panel min-w-0 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 p-4 sm:p-6";
const field = "w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100";
const link = "font-semibold underline underline-offset-4";
const muted = "text-sm text-slate-600 dark:text-slate-300";
const label = (key: string) => VISION_MINISTRIES.find(m => m.key === key)?.title.replace(/^2027 /, "").replace(/ Vision & Leadership Plan$/, "").replace(/ Master Vision — Pastoral Review Proposal$/, "wide") ?? key;
const dateLabel = (date: Date) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver" }).format(date);
const submitted = (a: { submittedAt: Date | null; status: string }) => Boolean(a.submittedAt) || a.status === "submitted";

function evidencePreview(text: string, limit = 160) {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length > limit ? normalized.slice(0, limit).trimEnd() + "…" : normalized;
}

function PlanningEvidence({ text }: { text: string }) {
  if (text.length <= 220) return <p className="whitespace-pre-wrap break-words">{text}</p>;
  return <details><summary className="cursor-pointer break-words font-medium">{evidencePreview(text, 180)} <span className={muted}>Read full reference</span></summary><p className="whitespace-pre-wrap break-words pt-2">{text}</p></details>;
}

export default async function VisionMeetingPage({ searchParams }: { searchParams: Promise<{ ministry?: string; month?: string; view?: string; limit?: string }> }) {
  const { user, isOwner } = await getVisionActor();
  if (!user) redirect("/sign-in?next=/leadership/vision/meeting");
  if (!isOwner) notFound();
  const query = await searchParams;
  const month = visionMonth(query.month);
  const weeklyLimit = planningWeeklyLimit(query.limit);
  const calendarOnly = query.view === "calendar";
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
        select: { id: true, title: true, date: true, time: true, location: true, startsOn: true, endsOn: true, recurringWeekday: true, recurringMonthDay: true, published: true },
        orderBy: { title: "asc" },
      });
    } catch { return null; }
  })();
  const bookings = (events ?? []).map(e => ({
    ...e, title: isPrivateChurchCalendarEvent(e) ? "Private calendar hold" : e.title,
    location: isPrivateChurchCalendarEvent(e) ? "" : e.location,
    dates: calendarPlanningDates(e, month),
  })).filter(e => e.dates.length);
  const unresolvedBookings = (events ?? []).filter(e => !e.startsOn && !e.endsOn && !VISION_MONTHS.some(m => calendarPlanningDates(e, m).length));
  const proposals = new Map<string, MonthlyPlanningItem>();
  const declined: MonthlyPlanningItem[] = [];
  const recurring = new Map<string, { ministry: string; text: string; href: string }>();
  for (const { plan, excerpts, suggestions, proposals: reviews } of monthGroups) {
    const add = (text: string, dates: string[], status: string, href: string, sourceId: string, isDeclined = false) => {
      const key = plan.id + ":" + text.toLowerCase().replace(/\s+/g, " ").trim();
      const time = dates.length === 1 && VISION_MONTHS.filter(m => explicitVisionDates(text, m).length).length === 1 ? explicitPlanningTimeRange(text)?.label : undefined;
      const item: MonthlyPlanningItem = { id: plan.id + ":" + sourceId, kind: "proposal", ministry: label(plan.ministryKey), label: status, text, dates, time, href, status };
      if (isDeclined) { declined.push(item); return; }
      if (!proposals.has(key)) proposals.set(key, item);
    };
    excerpts.forEach((e, index) => add(e.text, e.dates, "Vision proposal", visionPlanHref(plan.id), "vision-" + index));
    for (const c of suggestions) {
      const excerpts = visionMonthExcerpts(c.body, month);
      const relevant = c.sectionKey.toLowerCase() === "calendar:" + month.toLowerCase() ? [{ text: c.body, dates: explicitVisionDates(c.body, month) }] : excerpts;
      relevant.forEach((e,index) => add(e.text, e.dates, (c.kind === "idea" ? "Suggestion" : "Question") + " — " + c.authorName + " (" + c.decision + ")", visionCommentHref(plan.id,c.id), "comment-" + c.id + "-" + index, c.decision === "declined"));
    }
    for (const a of reviews) visionMonthExcerpts(a.proposal!, month).forEach((e,index) => add(e.text, e.dates, "Submitted leader proposal", visionSubmissionHref(plan.id,a.userId), "review-" + a.id + "-" + index));
  }
  for (const plan of plans) {
    const sources = [
      { text: plan.content, href: visionPlanHref(plan.id) },
      ...plan.comments.filter(c => c.decision !== "declined").map(c => ({ text: c.body, href: visionCommentHref(plan.id,c.id) })),
      ...plan.assignments.filter(a => submitted(a) && a.proposal).map(a => ({ text: a.proposal!, href: visionSubmissionHref(plan.id,a.userId) })),
    ];
    for (const source of sources) for (const text of recurringVisionGatheringExcerpts(source.text)) {
      const key = plan.id + ":" + text.toLowerCase().trim();
      if (!recurring.has(key)) recurring.set(key, { ministry: label(plan.ministryKey), text, href: source.href });
    }
  }
  const items: MonthlyPlanningItem[] = [
    ...proposals.values(),
    ...bookings.map(e => ({ id: "event:" + e.id, kind: "booking" as const, ministry: "Church calendar", label: e.title + (e.published ? " (published)" : " (unpublished)"), text: "", dates: e.dates, time: e.time, location: e.location, status: e.published ? "On calendar" : "Draft / hold" })),
  ];
  const agenda = monthlyPlanningAgenda(items, month, weeklyLimit);
  const activeWeeks = agenda.weeks.filter(w => w.overLimit);
  const href = (m: string) => "/leadership/vision/meeting?" + new URLSearchParams({ ministry: selected?.ministryKey ?? "", month: m, view: "calendar", limit: String(weeklyLimit) }).toString() + "#monthly-calendar";
  const feedbackHref = "/leadership/vision/meeting?" + new URLSearchParams({ ministry: selected?.ministryKey ?? "", month, limit: String(weeklyLimit) }).toString() + "#ministry-feedback";
  const capacityLabel = (value?: string | null) => ({ full: "Can deliver", with_support: "Needs support", revised: "Recommends revised approach" })[value as "full" | "with_support" | "revised"] || value || "Not stated";
  const capacityRows = monthGroups.flatMap(({plan}) => plan.assignments.filter(submitted).map(a => ({ id: a.id, ministry: label(plan.ministryKey), capacity: a.capacity, support: a.supportNeeds, href: visionSubmissionHref(plan.id, a.userId) })));
  return <main className="directory-page vision-center-readable w-full min-w-0 space-y-4 pb-24 font-sans text-slate-900 dark:text-slate-100">
    <Link className="inline-flex min-h-11 items-center font-semibold" href="/leadership/vision">← Vision Center</Link>
    <header className="vision-heading">
      <p className="vision-kicker">Senior Pastor workspace</p>
      <h1 className="font-display">2027 ministry discussion &amp; calendar</h1>
      <p>Year of Expansion</p>
    </header>
    <nav className="vision-index-nav" aria-label="Meeting sections">
      <Link className="vision-index-link" aria-current={!calendarOnly ? "page" : undefined} href={feedbackHref}>Ministry feedback</Link>
      <Link className="vision-index-link" aria-current={calendarOnly ? "page" : undefined} href={href(month)}>Monthly coordination</Link>
    </nav>
    {!calendarOnly && <section id="ministry-feedback" className={panel + " scroll-mt-24 space-y-4"}>
      <h2>Ministry feedback</h2>
      <form method="get" action="/leadership/vision/meeting" className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex-1 font-semibold">Choose a ministry
          <select className={field} name="ministry" defaultValue={selected?.ministryKey ?? ""}>
            {!plans.length && <option value="">No ministry plans</option>}
            {plans.map(p => <option key={p.id} value={p.ministryKey}>{label(p.ministryKey)}</option>)}
          </select>
        </label>
        <input type="hidden" name="month" value={month} />
        <input type="hidden" name="limit" value={weeklyLimit} />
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
    </section>}
    <section id="monthly-calendar" className={panel + " scroll-mt-24 space-y-5"}>
      <h2>Monthly coordination</h2>
      <p className={muted}>All ministries together. Compare proposed activities with the existing church calendar before committing dates.</p>
      <nav className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="2027 months">
        {VISION_MONTHS.map(m => <Link key={m} href={href(m)} aria-current={month === m ? "page" : undefined} className={"min-h-11 rounded-lg border px-2 py-3 text-center text-sm font-semibold " + (month === m ? "bg-[#10264a] text-white border-[#10264a]" : "border-slate-300 dark:border-slate-500")}>{m}</Link>)}
      </nav>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xl font-bold">{month} 2027</h3>
        <Link href="/calendar" className={link}>Open church calendar</Link>
      </div>
      <div className="vision-metric-list" aria-label="Monthly planning summary">
        <span>{events === null ? "Calendar unavailable" : <><strong>{agenda.bookings}</strong> calendar entries</>}</span>
        <span><strong>{agenda.datedProposals}</strong> dated proposal references</span>
        <span><strong>{agenda.undated.length}</strong> undated proposals / feedback</span>
        <span><strong>{agenda.checks.length}</strong> dates to coordinate</span>
      </div>
      {events === null && <p role="alert" className="font-semibold">Calendar unavailable. Date clashes cannot be fully checked.</p>}
      <section className="space-y-3 border-b border-slate-200 pb-4 dark:border-slate-600" aria-label="Weekly bandwidth review">
        <h4 className="font-bold">Weekly bandwidth review</h4>
        <p className={muted}>Existing calendar occurrences and proposed date references are counted separately. Multi-day activities occupy each dated day. Similar references may refer to the same event; confirm before counting them as separate commitments.</p>
        <form method="get" action="/leadership/vision/meeting#monthly-calendar" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="ministry" value={selected?.ministryKey ?? ""}/>
          <input type="hidden" name="month" value={month}/>
          <input type="hidden" name="view" value="calendar"/>
          <label className="font-semibold flex-1 min-w-0">Review limit: new proposed date references per week
            <select className={field + " mt-1"} name="limit" defaultValue={weeklyLimit}>{[1,2,3,4,5,6,7,8,9,10].map(n => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <button className="min-h-11 rounded-lg bg-[#10264a] px-4 py-2 font-semibold text-white">Apply limit</button>
        </form>
        <p className={muted}>Suggested starting limit: two added date references per Sunday–Saturday week. This is a planning aid, not a confirmed staffing limit. No capacity is automatically approved.</p>
        <p className="font-semibold">{activeWeeks.length ? activeWeeks.length + " week(s) above the selected limit — review before adding events." : "No week exceeds the selected dated-proposal limit."}</p>
        <div className="divide-y divide-slate-200 dark:divide-slate-600">
          {agenda.weeks.map(w => <div key={w.start} className="py-3">
            <p className="font-semibold">{planningDateLabel(w.start,false)} – {planningDateLabel(w.end,false)}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span>{events === null ? "Calendar unavailable" : w.bookings + " calendar occurrences"}</span>
              <span>{w.proposals} proposed date references</span>
              <span>{w.occupiedDays} days with known activity</span>
            </div>
            {w.overLimit && <p className="font-semibold text-amber-800 dark:text-amber-300">Above selected review limit</p>}
            {w.occupiedDays >= 5 && <p className={muted}>Five or more occupied days — check volunteer rest and shared resources.</p>}
          </div>)}
        </div>
        <p className={muted}>Undated requests, recurring duties without dates, external commitments, actual volunteer coverage, budget, room availability and setup/cleanup still need confirmation.</p>
      </section>
      <section className="space-y-3 border-b border-slate-200 pb-4 dark:border-slate-600" aria-label="Date clash checks">
        <h4 className="font-bold">Dates to coordinate ({agenda.checks.length})</h4>
        <p className={muted}>A same-day reference is not necessarily a clash. Explicit overlapping time ranges are flagged; missing or unclear times require discussion. Times are assumed Mountain Time unless a different zone is specified.</p>
        {agenda.checks.length ? <ul className="space-y-3">{agenda.checks.map(o => <li key={o.date} className="border-l-2 border-amber-600 pl-3"><strong>{planningDateLabel(o.date)}</strong>
          {o.timeOverlaps.length > 0 && <p className="font-semibold text-amber-800 dark:text-amber-300">Overlapping time ranges ({o.timeOverlaps.length})</p>}
          {o.timeOverlaps.map(pair => <p key={pair.first.id + ":" + pair.second.id} className={muted}>{pair.first.ministry}: {evidencePreview(pair.first.text || pair.first.label, 80)} / {pair.second.ministry}: {evidencePreview(pair.second.text || pair.second.label, 80)}</p>)}
          <ul className="list-disc pl-5">{o.rows.map(r => <li key={r.id}>{r.kind === "booking" ? r.label : r.ministry + " — " + evidencePreview(r.text)}{r.time ? " — " + r.time : ""}</li>)}</ul>
          <a className={link + " inline-flex min-h-11 items-center"} href={"#planning-day-" + o.date}>Review full date in agenda</a>
        </li>)}</ul> : <p>No same-day references found in available dated information. This does not guarantee availability.</p>}
      </section>
      <section className="space-y-3" aria-label="Combined monthly agenda">
        <h4 className="font-bold">Combined monthly agenda</h4>
        {!agenda.occupiedDays && <p>No dated references found for {month}.</p>}
        {agenda.weeks.filter(w => w.days.length).map(w => <details key={w.start} open className="border-b border-slate-200 pb-3 dark:border-slate-600">
          <summary className="cursor-pointer min-h-11 py-2 font-semibold">Week of {planningDateLabel(w.start,false)} – {planningDateLabel(w.end,false)}</summary>
          {w.days.map(day => <div key={day.date} id={"planning-day-" + day.date} className="scroll-mt-24 mt-2 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-600">
            <h5 className="font-semibold">{planningDateLabel(day.date)}</h5>
            {day.items.map(item => <article key={item.id} className="min-w-0 border-l-2 border-slate-300 pl-3 py-2 dark:border-slate-600">
              <p className={muted}>{item.kind === "booking" ? item.status : item.ministry + " — " + item.status}</p>
              {item.kind === "booking" ? <p className="font-medium break-words">{item.label}</p> : <PlanningEvidence text={item.text} />}
              <p className={muted}>{item.time || "Time to confirm"}{item.location ? " — " + item.location : ""}</p>
              {item.href && <Link className={link + " inline-flex min-h-11 items-center"} href={item.href}>View source</Link>}
            </article>)}
          </div>)}
        </details>)}
      </section>
      <section className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-600" aria-label="Undated proposed activities">
        <h4 className="font-bold">Needs a date ({agenda.undated.length})</h4>
        <p className={muted}>Month-specific proposals and feedback without an explicit date. Confirm event identity, owner and duration before placing these on the calendar.</p>
        {!agenda.undated.length && <p>No undated references found for this month.</p>}
        {agenda.undated.map(item => <article key={item.id} className="border-b border-slate-200 pb-3 space-y-1 dark:border-slate-600">
          <p className="font-semibold">{item.ministry}</p><p className={muted}>{item.status}</p>
          <PlanningEvidence text={item.text} />
          {item.href && <Link className={link + " inline-flex min-h-11 items-center"} href={item.href}>View source</Link>}
        </article>)}
      </section>
      <details className="border-t border-slate-200 pt-3 dark:border-slate-600"><summary className="min-h-11 cursor-pointer font-semibold">Recurring ministry commitments without confirmed dates ({recurring.size})</summary>
        <p className={muted}>Potential weekly or monthly gatherings mentioned in plans or feedback; these may already be on the calendar. Do not count them again without confirming.</p>
        {[...recurring.values()].map((item,index) => <article key={index} className="border-b border-slate-200 py-3 dark:border-slate-600"><p className="font-semibold">{item.ministry}</p><p className="whitespace-pre-wrap break-words">{item.text}</p><Link className={link} href={item.href}>View source</Link></article>)}
      </details>
      <details className="border-t border-slate-200 pt-3 dark:border-slate-600"><summary className="min-h-11 cursor-pointer font-semibold">Submitted ministry capacity &amp; support notes ({capacityRows.length})</summary>
        <p className={muted}>These are submitted annual review notes for ministries represented this month, not month-specific staffing confirmations.</p>
        {!capacityRows.length && <p>No submitted capacity notes for represented ministries.</p>}
        {capacityRows.map(row => <article key={row.id} className="border-b border-slate-200 py-3 dark:border-slate-600"><p className="font-semibold">{row.ministry}</p><p>{capacityLabel(row.capacity)}</p>{row.support && <p className="whitespace-pre-wrap break-words">{row.support}</p>}<Link className={link} href={row.href}>View submitted review</Link></article>)}
      </details>
      {declined.length > 0 && <details><summary className="min-h-11 cursor-pointer font-semibold">Declined feedback — excluded from workload ({declined.length})</summary>{declined.map(item => <article key={item.id} className="border-b border-slate-200 py-3 dark:border-slate-600"><p className="font-semibold">{item.ministry}</p><p className="whitespace-pre-wrap break-words">{item.text}</p>{item.href && <Link className={link} href={item.href}>View feedback</Link>}</article>)}</details>}
      {unresolvedBookings.length > 0 && <details><summary className="font-semibold">Calendar entries without a recognized date ({unresolvedBookings.length})</summary><ul className="list-disc pl-5">{unresolvedBookings.map(e => <li key={e.id}>{isPrivateChurchCalendarEvent(e) ? "Private calendar hold" : e.title + " — " + e.date}</li>)}</ul></details>}
      <details><summary className="font-semibold">Ministries without a specific {month} reference</summary><ul className="list-disc pl-5">{plans.filter(p => !monthGroups.some(g => g.plan.id === p.id)).map(p => <li key={p.id}><Link href={visionPlanHref(p.id)} className={link}>{label(p.ministryKey)}</Link></li>)}</ul><p className={muted}>No month-specific evidence found; confirm their recurring and unscheduled commitments.</p></details>
      <p className={muted}>Read-only planning view. Includes visible church calendar records (published and any authorized holds). Confirm exact dates, time zones, volunteer coverage, setup, facilities and budget before scheduling or publishing anything.</p>
    </section>
  </main>;
}

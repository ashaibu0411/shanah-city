"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { choirScheduleSetlistMonths } from "@/lib/choir-calendar-url";
import type { ChoirCalendarEvent, ChoirCalendarPagePayload } from "@/lib/choir-calendar-types";
import { getZonedDateParts } from "@/lib/denver-time";
import { worshipMemberServicePath } from "@/lib/worship-plan-links";

function monthLabel(month: string) {
  return new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function SetlistCard({ event }: { event: ChoirCalendarEvent }) {
  const date = new Date(`${event.dateKey}T12:00:00`);
  const isPublished = event.sourceType === "worship-plan";
  const href = isPublished && event.serviceDate && event.serviceTime
    ? worshipMemberServicePath({ serviceDate: event.serviceDate, serviceTime: event.serviceTime })
    : event.detailHref;
  return (
    <li className="choir-card p-3 sm:p-4">
      <details className="group">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-start gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--choir-heading)] [&::-webkit-details-marker]:hidden">
          <time dateTime={event.dateKey} className="choir-calendar-event-date flex min-h-[66px] w-[54px] shrink-0 flex-col items-center justify-center gap-[3px] rounded-xl border border-[var(--choir-border)] bg-[var(--choir-surface-soft)] px-1 py-1.5 leading-[1.1]">
            <span className="choir-calendar-event-month text-[10px] font-extrabold text-[var(--choir-muted)]">{date.toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</span>
            <span className="choir-calendar-event-day text-2xl font-extrabold text-[var(--choir-heading)]">{date.getDate()}</span>
            <span className="choir-calendar-event-dow text-[10px] font-bold text-[var(--choir-muted)]">{date.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()}</span>
          </time>
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold text-[var(--choir-heading)]">{event.title}</span>
            <span className="block text-sm text-[var(--choir-muted)]">{event.timeLabel}{isPublished ? ` · ${event.songCount ?? event.songTitles?.length ?? 0} songs` : ""}</span>
            {!isPublished && <span className="mt-1 block text-sm text-[var(--choir-muted)]">Set list not yet published.</span>}
            {event.personalRoleLabel && <span className="mt-1 block text-sm font-semibold text-[var(--choir-heading)]">Your role: {event.personalRoleLabel} · {event.personalStatus === "confirmed" ? "Confirmed" : "Assigned"}</span>}
            <span className="choir-setlist-manage-link mt-2 inline-block group-open:hidden">View scheduled service</span>
            <span className="choir-setlist-manage-link mt-2 hidden group-open:inline-block">Hide service details</span>
          </span>
          <span aria-hidden="true" className="mt-2 shrink-0 text-[var(--choir-muted)] transition-transform group-open:rotate-180 motion-reduce:transition-none">⌄</span>
        </summary>
        <div className="mt-3 space-y-4 border-t border-[var(--choir-border)] pt-3 sm:pl-[66px]">
          <div>
            <h4 className="text-sm font-semibold text-[var(--choir-heading)]">Who's leading</h4>
            {event.serviceLeaders?.length ? (
              <ul className="mt-2 space-y-2 text-sm text-[var(--choir-body)]">
                {event.serviceLeaders.map((leader, index) => <li key={index} className="break-words"><span className="font-semibold">{leader.name}</span> — {leader.role}</li>)}
              </ul>
            ) : <p className="mt-1 text-sm text-[var(--choir-muted)]">No service leaders listed.</p>}
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[var(--choir-heading)]">Song list</h4>
            {isPublished && event.songTitles?.length ? (
              <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-[var(--choir-body)]">
                {event.songTitles.map((title, index) => (
                  <li key={index} className="break-words">
                    <span>{title}</span>
                    {event.songLeaderNames?.[index] && <span className="block text-[var(--choir-muted)]">Led by {event.songLeaderNames[index]}</span>}
                  </li>
                ))}
              </ol>
            ) : <p className="mt-1 text-sm text-[var(--choir-muted)]">{isPublished ? "No songs listed yet." : "Songs will appear once the set list is published."}</p>}
          </div>
          {isPublished && <Link href={href} className="choir-setlist-manage-link inline-flex min-h-[44px] items-center">Open set list &amp; practice →</Link>}
        </div>
      </details>
    </li>
  );
}

export function ChoirScheduleSetlists({ groupId }: { groupId: string }) {
  const monthSelectId = useId();
  const [events, setEvents] = useState<ChoirCalendarEvent[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const { year, month, dateKey } = getZonedDateParts();
  const currentMonth = `${year}-${month}`;

  useEffect(() => {
    const controller = new AbortController();
    setEvents(null);
    setError(false);
    fetch(`/api/groups/choir-calendar?groupId=${encodeURIComponent(groupId)}`, {
      credentials: "include",
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const body: { payload?: ChoirCalendarPagePayload } = await response.json();
        if (!response.ok || !Array.isArray(body.payload?.events)) throw new Error("Calendar unavailable");
        if (!controller.signal.aborted) setEvents(body.payload.events);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [groupId, attempt]);

  const schedule = useMemo(() => choirScheduleSetlistMonths(events ?? [], currentMonth, dateKey), [events, currentMonth, dateKey]);
  const upcoming = useMemo(() => schedule.months.map(entry => ({ ...entry, events: entry.events.filter(event => event.dateKey >= dateKey) })).filter(entry => entry.events.length > 0), [schedule, dateKey]);
  const activeMonth = selectedMonth === "all" || schedule.months.some((entry) => entry.month === selectedMonth)
    ? selectedMonth
    : "upcoming";
  const visible = activeMonth === "upcoming" ? upcoming : activeMonth === "all" ? schedule.months : schedule.months.filter((entry) => entry.month === activeMonth);

  return (
    <section className="space-y-3" aria-labelledby="choir-schedule-setlists-heading">
      <div>
        <h2 id="choir-schedule-setlists-heading" className="font-display text-xl font-bold text-[var(--choir-heading)]">All set lists</h2>
        <p className="mt-1 text-sm text-[var(--choir-muted)]">Upcoming worship services and published set lists for the whole team. Browse earlier months when needed.</p>
      </div>
      {error ? (
        <div className="choir-card p-4">
          <p role="alert" className="text-sm text-[var(--choir-body)]">Could not load set lists.</p>
          <button type="button" className="choir-btn-secondary mt-3" onClick={() => setAttempt((value) => value + 1)}>Retry</button>
        </div>
      ) : events === null ? (
        <p role="status" className="text-sm text-[var(--choir-muted)]">Loading set lists…</p>
      ) : schedule.months.length === 0 ? (
        <p className="choir-card p-4 text-sm text-[var(--choir-muted)]">No scheduled services or published set lists yet.</p>
      ) : (
        <>
          <div>
            <label htmlFor={monthSelectId} className="block text-sm font-semibold text-[var(--choir-heading)]">Month</label>
            <select id={monthSelectId} className="choir-input mt-1 min-h-[44px] w-full" value={activeMonth ?? schedule.defaultMonth} onChange={(event) => setSelectedMonth(event.target.value)}>
              <option value="upcoming">Upcoming</option>
              <option value="all">All months (including past)</option>
              {schedule.months.map(({ month }) => <option key={month} value={month}>{monthLabel(month)}</option>)}
            </select>
          </div>
          {visible.length === 0 && <p className="choir-card p-4 text-sm text-[var(--choir-muted)]">No upcoming published set lists.</p>}
          {visible.map(({ month, events }) => (
            <div key={month} className="space-y-2">
              {(activeMonth === "all" || activeMonth === "upcoming") ? <h3 className="font-semibold text-[var(--choir-heading)]">{monthLabel(month)}</h3> : null}
              <ul className="space-y-2">
                {events.map((event) => <SetlistCard key={event.id} event={event} />)}
              </ul>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

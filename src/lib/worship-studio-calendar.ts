import { isPrivateChurchCalendarEvent } from "@/lib/calendar-utils";
import { isGroupScheduleDetailEvent } from "@/lib/choir-calendar-utils";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { getZonedDateParts, wallClockInTimeZoneToInstant } from "@/lib/denver-time";
import { eventArtworkUrl, publicEventVisible } from "@/lib/event-presentation";
import { churchEventOccurrenceDate } from "@/lib/home-upcoming-events";
import type { ChurchEvent } from "@/lib/types";
import type { WorshipServicePlan } from "@/lib/worship-types";

export function eventClock(label: string) {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(label.trim());
  if (!match) return null;
  let hour = Number(match[1]);
  if (hour > 23 || Number(match[2]) > 59) return null;
  if (match[3]) {
    if (!hour || hour > 12) return null;
    hour = hour % 12 + (match[3].toLowerCase() === "pm" ? 12 : 0);
  }
  return String(hour).padStart(2, "0") + ":" + (match[2] ?? "00");
}

function start(date: string, time: string) {
  return wallClockInTimeZoneToInstant(date, time)?.getTime() ?? NaN;
}

type Slot = {
  when: number;
  date: string;
  event?: ChurchEvent;
  plan?: WorshipServicePlan;
  special: boolean;
  service: boolean;
  worship?: boolean;
};

export function studioAgenda(events: ChurchEvent[], plans: WorshipServicePlan[], now: Date) {
  const today = getZonedDateParts(now).dateKey;
  const published = plans.filter(plan => plan.status === "published");
  const calendar: Slot[] = [];
  for (const event of events) {
    if (!publicEventVisible(event) || isPrivateChurchCalendarEvent(event)) continue;
    if (event.groupId && event.groupId !== SHANAH_WORSHIP_GROUP_ID) continue;
    if (event.rsvpAudience === "group" && event.rsvpGroupId !== SHANAH_WORSHIP_GROUP_ID) continue;
    if (/^choir-(unavail|leader|rehearsal)-/.test(event.id)) continue;
    const title = event.presentation?.displayTitle || event.title;
    if (/\b(cancelled|canceled|rehearsal|time away)\b/i.test(title)) continue;
    const linked = published.some(plan => plan.calendarEventId === event.id);
    const service = isGroupScheduleDetailEvent(event.id) || /\b(service|encounter|liturgy)\b/i.test(title);
    const worship = /\b(worship|choir|conference|christmas|easter|revival|concert|cantata|praise|carol[s]?)\b/i.test(title);
    if (!event.groupId && !linked && !service && !worship && !event.featured) continue;
    const date = churchEventOccurrenceDate(event, today);
    const time = eventClock(event.time);
    if (!date || !time) continue;
    const when = start(date, time);
    if (!Number.isFinite(when)) continue;
    const special = !isGroupScheduleDetailEvent(event.id) && event.recurringWeekday == null &&
      event.recurringMonthDay == null && Boolean(event.featured || worship || service || linked);
    calendar.push({ event, date, when, special, service, worship });
  }

  // Give an explicit calendar association priority. For older plans only associate
  // an unambiguous service slot, using the choir's synced special program as evidence.
  const unlinked = published.filter(plan => !plan.calendarEventId);
  const sameSlot = (a: Slot, b: Slot) => a.date === b.date && Math.abs(a.when - b.when) <= 90 * 60_000;
  const relevant = calendar.filter(slot => {
    if (published.some(plan => plan.calendarEventId === slot.event!.id)) return true;
    // A featured community event alone does not make it a Worship assignment.
    if (!slot.event!.groupId && !slot.service && !slot.worship &&
        !calendar.some(other => isGroupScheduleDetailEvent(other.event!.id) && sameSlot(slot, other)) &&
        !unlinked.some(plan => start(plan.serviceDate, plan.serviceTime) === slot.when)) return false;
    return true;
  });
  const specials = relevant.filter(slot => slot.special);
  const slots = relevant.filter(slot => {
    if (published.some(plan => plan.calendarEventId === slot.event!.id)) return true;
    // A synced schedule row is a shadow of the original planner time. Never
    // resurrect it after its linked church event moves or is withdrawn.
    if (isGroupScheduleDetailEvent(slot.event!.id) && published.some(plan =>
      plan.calendarEventId && plan.calendarEventId !== slot.event!.id &&
      start(plan.serviceDate, plan.serviceTime) === slot.when)) return false;
    return slot.special || !specials.some(special =>
    sameSlot(slot, special) && (slot.service || slot.event?.recurringWeekday != null || slot.event?.recurringMonthDay != null));
  });
  for (const slot of slots) {
    const linked = published.find(plan => plan.calendarEventId === slot.event?.id);
    if (linked) {
      slot.plan = linked;
      continue;
    }
    const matches = unlinked.filter(plan => {
      if (plan.serviceDate !== slot.date) return false;
      const when = start(plan.serviceDate, plan.serviceTime);
      if (when === slot.when) return true;
      return slot.special && sameSlot(slot, { ...slot, when }) && (
        plan.title?.trim().toLowerCase() === slot.event?.title.trim().toLowerCase() ||
        calendar.some(other => other.when === when && isGroupScheduleDetailEvent(other.event!.id))
      );
    });
    if (matches.length === 1 && !slots.some(other => other !== slot && other.plan === matches[0])) {
      slot.plan = matches[0];
    }
  }
  for (const plan of unlinked) {
    if (slots.some(slot => slot.plan === plan)) continue;
    const when = start(plan.serviceDate, plan.serviceTime);
    slots.push({ plan, when, date: plan.serviceDate, special: false, service: true });
  }
  const upcoming = slots.filter(slot => slot.when >= now.getTime()).sort((a, b) =>
    a.when - b.when || Number(b.special) - Number(a.special));
  const activePlans = upcoming.flatMap(slot => slot.plan ? [slot.plan] : []);
  return {
    next: upcoming[0] as Slot | undefined,
    activePlans,
    replacesRehearsal: (when: number) => specials.some(slot =>
      when >= slot.when && (slot.plan && start(slot.plan.serviceDate, slot.plan.serviceTime) === when ||
        when === slot.when || calendar.some(other => other.when === when && other.service && sameSlot(slot, other)))),
  };
}

export function studioEventView(slot: Slot) {
  const event = slot.event;
  if (!event) return null;
  const flyer = event.artworkSquareUrl || eventArtworkUrl(event);
  return {
    title: event.presentation?.displayTitle || event.title,
    date: slot.date,
    time: event.time,
    location: event.location,
    flyer: /^(?:https:\/\/|\/(?!\/))/.test(flyer) ? flyer : undefined,
    href: "/calendar?event=" + encodeURIComponent(event.id),
    service: Boolean(slot.plan || slot.service),
  };
}

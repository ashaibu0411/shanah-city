import Link from "next/link";
import type { ChoirHomeDashboard } from "@/lib/choir-dashboard-types";
import { WorshipIconSchedule } from "@/components/groups/choir/studio-shell/WorshipStudioIcons";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";

type Props = {
  rehearsal: ChoirHomeDashboard["rehearsal"];
  service: ChoirHomeDashboard["nextService"];
  event: ChoirHomeDashboard["nextEvent"];
  calendarHref: string;
  setlistHref: string | null;
};

export function ChoirHomeNextMoment({ rehearsal, service, event, calendarHref, setlistHref }: Props) {
  const date = event && new Date(event.date + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC", weekday: "short", month: "short", day: "numeric",
  });
  return (
    <section className="worship-next-moment space-y-2" aria-label="Upcoming worship">
      {event || service ? (
        <div className="worship-next-moment-card">
          {event?.flyer ? (
            <Link href={event.href} aria-label="View event flyer" className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={event.flyer} alt="" className="h-20 w-20 rounded-lg object-contain" />
            </Link>
          ) : null}
          <div className="min-w-0 flex-1 break-words">
            <p className="worship-next-moment-label">{service || event?.service ? "Next Service" : "Next Worship Event"}</p>
            <h2 className="worship-next-moment-title">
              <Link href={event?.href ?? calendarHref}>{event?.title ?? service?.title}</Link>
            </h2>
            <p className="worship-next-moment-meta">{event ? date + " · " + event.time : service?.dateTimeLabel}</p>
            <p className="worship-next-moment-meta">{event?.location ?? service?.location}</p>
            {service?.roleLabel && <p className="worship-next-moment-meta">{service.roleLabel}</p>}
            <div className="flex flex-wrap items-center gap-x-4 text-sm font-semibold text-[var(--choir-gold-dark)]">
              {setlistHref && <Link className="inline-flex min-h-11 items-center" href={setlistHref}>Setlist</Link>}
              {service && <Link className="inline-flex min-h-11 items-center" href={service.worshipHref}>Planner</Link>}
              {service && <a className="inline-flex min-h-11 items-center" href="#weekly-preparation">Preparation</a>}
              {service && <Link className="inline-flex min-h-11 items-center" href={`/groups/${SHANAH_WORSHIP_GROUP_ID}/notes?contextType=service&contextId=${encodeURIComponent(`${service.serviceDate}|${service.serviceTime}`)}&title=${encodeURIComponent(service.title)}`}>My notes</Link>}
              {!service && event && <Link className="inline-flex min-h-11 items-center" href={event.href}>Event details</Link>}
            </div>
          </div>
        </div>
      ) : null}
      {rehearsal && (
        <div className="worship-next-moment-card">
          <span className="worship-next-moment-icon" aria-hidden><WorshipIconSchedule className="h-5 w-5" /></span>
          <div className="min-w-0">
            <p className="worship-next-moment-label">Next Rehearsal</p>
            <h2 className="worship-next-moment-title"><Link href={rehearsal.calendarHref}>{rehearsal.title}</Link></h2>
            <p className="worship-next-moment-meta">{rehearsal.dateLabel} · {rehearsal.timeLabel} · {rehearsal.location}</p>
            <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--choir-gold-dark)]" href={`/groups/${SHANAH_WORSHIP_GROUP_ID}/notes?contextType=rehearsal&contextId=${encodeURIComponent(rehearsal.id)}&title=${encodeURIComponent(rehearsal.title)}`}>My rehearsal notes</Link>
          </div>
        </div>
      )}
      {!event && !service && !rehearsal && (
        <Link href={calendarHref} className="worship-next-moment-card">No upcoming services or rehearsals. View schedule</Link>
      )}
    </section>
  );
}

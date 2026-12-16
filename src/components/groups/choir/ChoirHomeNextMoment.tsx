import Link from "next/link";
import type { ChoirAssignmentView, ChoirRehearsalView } from "@/lib/choir-dashboard-types";
import { WorshipIconSchedule } from "@/components/groups/choir/studio-shell/WorshipStudioIcons";

type ChoirHomeNextMomentProps = {
  rehearsal: ChoirRehearsalView | null;
  assignment: ChoirAssignmentView | null;
  upcomingPreview: ChoirAssignmentView | null;
  calendarHref: string;
  setlistHref: string | null;
};

/** Compact next rehearsal / next service strip — homepage priority #4. */
export function ChoirHomeNextMoment({
  rehearsal,
  assignment,
  upcomingPreview,
  calendarHref,
  setlistHref,
}: ChoirHomeNextMomentProps) {
  const service = assignment ?? upcomingPreview;
  const preferRehearsal = Boolean(rehearsal);

  if (!preferRehearsal && !service) {
    return (
      <section className="worship-next-moment" aria-labelledby="worship-next-moment-heading">
        <div className="worship-next-moment-card">
          <span className="worship-next-moment-icon" aria-hidden>
            <WorshipIconSchedule className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="worship-next-moment-label">Up next</p>
            <h2 id="worship-next-moment-heading" className="worship-next-moment-title">
              No rehearsal or service scheduled yet
            </h2>
            <p className="worship-next-moment-meta">Check Schedule for updates.</p>
          </div>
          <Link href={calendarHref} className="worship-next-moment-link">
            Schedule
          </Link>
        </div>
      </section>
    );
  }

  if (preferRehearsal && rehearsal) {
    return (
      <section className="worship-next-moment" aria-labelledby="worship-next-moment-heading">
        <Link href={calendarHref} className="worship-next-moment-card worship-next-moment-card-link">
          <span className="worship-next-moment-icon" aria-hidden>
            <WorshipIconSchedule className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="worship-next-moment-label">Next rehearsal</p>
            <h2 id="worship-next-moment-heading" className="worship-next-moment-title">
              {rehearsal.dateLabel} · {rehearsal.timeLabel}
            </h2>
            <p className="worship-next-moment-meta">{rehearsal.location}</p>
          </div>
        </Link>
      </section>
    );
  }

  if (!service) return null;

  return (
    <section className="worship-next-moment" aria-labelledby="worship-next-moment-heading">
      <div className="worship-next-moment-card">
        <span className="worship-next-moment-icon" aria-hidden>
          <WorshipIconSchedule className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="worship-next-moment-label">
            {assignment ? "Your next service" : "Next service"}
          </p>
          <h2 id="worship-next-moment-heading" className="worship-next-moment-title">
            {service.title}
          </h2>
          <p className="worship-next-moment-meta">
            {service.dateTimeLabel}
            {service.location ? ` · ${service.location}` : ""}
            {assignment?.roleLabel ? ` · ${assignment.roleLabel}` : ""}
          </p>
        </div>
        {setlistHref ? (
          <Link href={setlistHref} className="worship-next-moment-link">
            Setlist
          </Link>
        ) : (
          <Link href={calendarHref} className="worship-next-moment-link">
            Schedule
          </Link>
        )}
      </div>
    </section>
  );
}

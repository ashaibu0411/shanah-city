import Link from "next/link";
import { ChurchFlyerImage } from "@/components/home/ChurchFlyerImage";
import { eventArtworkUrl } from "@/lib/home-premium";
import { isPortraitEventArtwork } from "@/lib/event-artwork-frame";
import type { HomeUpcomingEventRow } from "@/lib/home-upcoming-events";
import { formatHomeEventMeta } from "@/lib/home-upcoming-events";

type PremiumHomeV4UpcomingEventsProps = {
  rows: HomeUpcomingEventRow[];
};

export function PremiumHomeV4UpcomingEvents({ rows }: PremiumHomeV4UpcomingEventsProps) {
  const visible = rows.slice(0, 3);
  if (visible.length === 0) return null;

  return (
    <section className="ph4-section" aria-labelledby="ph4-events-heading">
      <div className="ph4-section__head">
        <h2 id="ph4-events-heading" className="ph4-section__title">
          Upcoming Events
        </h2>
        <Link href="/calendar" className="ph4-section__link">
          View all →
        </Link>
      </div>
      <ul className="home-event-list">
        {visible.map(({ event, occurrenceDate }) => {
          const { meta } = formatHomeEventMeta(event, occurrenceDate);
          const artwork = event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl;
          const image = artwork ? eventArtworkUrl(event) : "";
          const portrait = isPortraitEventArtwork(artwork);
          return (
            <li key={`${event.id}-${occurrenceDate}`}>
              <Link href={`/calendar?event=${encodeURIComponent(event.id)}`} className="home-event-card">
                <span className="home-event-card__title">{event.title}</span>
                <span className="home-event-card__when">{meta}</span>
                {image ? (
                  <span
                    className={`home-event-card__flyer${portrait ? " home-event-card__flyer--portrait" : ""}`}
                  >
                    <ChurchFlyerImage
                      src={image}
                      alt=""
                      sizes="(max-width: 768px) 100vw, 720px"
                      className="object-contain"
                    />
                  </span>
                ) : null}
                <span className="home-event-card__foot">
                  <span className="home-event-card__place">
                    {event.location?.trim() ? <span>{event.location}</span> : null}
                    {!event.rsvpEnabled && event.rsvpInstructions ? (
                      <span>{event.rsvpInstructions}</span>
                    ) : null}
                  </span>
                  <span className="home-event-card__action">Event Details</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/calendar" className="ph4-section__link ph4-events__all">
        View All Events
      </Link>
    </section>
  );
}

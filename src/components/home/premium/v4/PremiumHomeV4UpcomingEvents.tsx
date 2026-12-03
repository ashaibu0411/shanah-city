import Link from "next/link";
import { ChurchFlyerImage } from "@/components/home/ChurchFlyerImage";
import { eventArtworkUrl } from "@/lib/home-premium";
import { isPortraitEventArtwork } from "@/lib/event-artwork-frame";
import type { HomeUpcomingEventRow } from "@/lib/home-upcoming-events";
import { formatHomeEventMeta } from "@/lib/home-upcoming-events";
import { PremiumHomeV4Chevron } from "@/components/home/premium/v4/PremiumHomeV4Icons";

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
          const { day, meta } = formatHomeEventMeta(event, occurrenceDate);
          const artwork = event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl;
          const image = artwork ? eventArtworkUrl(event) : "";
          const portrait = isPortraitEventArtwork(artwork);
          const month = day?.toLocaleDateString(undefined, { month: "short" }).toUpperCase() ?? "TBA";
          const dayNum = day?.getDate() ?? "·";
          const doors = !event.rsvpEnabled && event.rsvpInstructions?.trim()
            ? event.rsvpInstructions.trim()
            : "";
          return (
            <li key={`${event.id}-${occurrenceDate}`}>
              <Link href={`/calendar?event=${encodeURIComponent(event.id)}`} className="home-event-card">
                {image ? (
                  <span className={`home-event-card__thumb${portrait ? " home-event-card__thumb--portrait" : ""}`}>
                    <ChurchFlyerImage
                      src={image}
                      alt=""
                      sizes="96px"
                      className="object-contain"
                    />
                  </span>
                ) : (
                  <span className="home-event-card__date" aria-hidden>
                    <span>{month}</span>
                    <strong>{dayNum}</strong>
                  </span>
                )}
                <span className="home-event-card__body">
                  <span className="home-event-card__title">{event.title}</span>
                  <span className="home-event-card__when">{meta}</span>
                  {event.location?.trim() ? (
                    <span className="home-event-card__place">{event.location}</span>
                  ) : null}
                  {doors ? <span className="home-event-card__note">{doors}</span> : null}
                </span>
                <span className="home-event-card__details">
                  Details
                  <PremiumHomeV4Chevron className="h-4 w-4" />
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

"use client";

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
      <ul className="ph4-events">
        {visible.map(({ event, occurrenceDate }) => {
          const { day, meta } = formatHomeEventMeta(event, occurrenceDate);
          const month = day?.toLocaleDateString(undefined, { month: "short" }).toUpperCase() ?? "—";
          const dayNum = day?.getDate() ?? "·";
          const artwork = event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl;
          const portrait = isPortraitEventArtwork(artwork);
          const image = eventArtworkUrl(event);
          const details = (
            <>
                <span className="ph4-event-row__date">
                  <span className="ph4-event-row__month">{month}</span>
                  <span className="ph4-event-row__day">{dayNum}</span>
                </span>
                <span className="ph4-event-row__body">
                  <span className="ph4-event-row__title">{event.title}</span>
                  <span className="ph4-event-row__meta">{meta}</span>
                  {event.location?.trim() ? (
                    <span className="ph4-event-row__location">{event.location}</span>
                  ) : null}
                  {!event.rsvpEnabled && event.rsvpInstructions ? (
                    <span className="ph4-event-row__meta">{event.date} · {event.rsvpInstructions}</span>
                  ) : null}
                </span>
                <span className="ph4-event-row__chevron">
                  <PremiumHomeV4Chevron />
                </span>
            </>
          );

          if (portrait && artwork) {
            return (
              <li key={`${event.id}-${occurrenceDate}`}>
                <div className="ph4-event-row ph4-event-row--flyer">
                  <a
                    href={artwork}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ph4-event-row__flyer ph4-event-row__flyer--portrait"
                    aria-label={`View the full ${event.title} flyer`}
                  >
                    <ChurchFlyerImage src={image} alt="" sizes="100vw" className="object-contain" />
                  </a>
                  <Link href={`/calendar?event=${encodeURIComponent(event.id)}`} className="ph4-event-row__continue">
                    {details}
                  </Link>
                </div>
              </li>
            );
          }

          return (
            <li key={`${event.id}-${occurrenceDate}`}>
              <Link
                href={`/calendar?event=${encodeURIComponent(event.id)}`}
                className={artwork ? "ph4-event-row ph4-event-row--flyer" : "ph4-event-row"}
              >
                {artwork ? (
                  <span className="ph4-event-row__flyer">
                    <ChurchFlyerImage
                      src={image}
                      alt=""
                      sizes="100vw"
                      className="object-contain"
                    />
                  </span>
                ) : null}
                <span className="ph4-event-row__date">
                  <span className="ph4-event-row__month">{month}</span>
                  <span className="ph4-event-row__day">{dayNum}</span>
                </span>
                <span className="ph4-event-row__body">
                  <span className="ph4-event-row__title">{event.title}</span>
                  <span className="ph4-event-row__meta">{meta}</span>
                  {event.location?.trim() ? (
                    <span className="ph4-event-row__location">{event.location}</span>
                  ) : null}
                </span>
                <span className="ph4-event-row__chevron">
                  <PremiumHomeV4Chevron />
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

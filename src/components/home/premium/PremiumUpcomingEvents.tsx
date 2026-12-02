"use client";

import Link from "next/link";
import { ChurchFlyerImage } from "@/components/home/ChurchFlyerImage";
import { eventArtworkUrl } from "@/lib/home-premium";
import { isPortraitEventArtwork } from "@/lib/event-artwork-frame";
import type { HomeUpcomingEventRow } from "@/lib/home-upcoming-events";
import { formatHomeEventMeta } from "@/lib/home-upcoming-events";
import { ChevronRightIcon } from "@/components/home/premium/PremiumHomeIcons";

type PremiumUpcomingEventsProps = {
  rows: HomeUpcomingEventRow[];
  variant?: "desktop" | "mobile";
};

export function PremiumUpcomingEvents({ rows, variant = "desktop" }: PremiumUpcomingEventsProps) {
  const visible = rows.slice(0, 3);
  if (visible.length === 0) return null;

  const mobile = variant === "mobile";

  return (
    <section className="premium-section" aria-labelledby="premium-events-heading">
      <div className="premium-section__head">
        <h2 id="premium-events-heading" className="premium-section__title">
          Upcoming Events
        </h2>
        <Link href="/calendar" className="premium-section__link">
          View all →
        </Link>
      </div>

      {mobile ? (
        <ul className="premium-events-mobile">
          {visible.map(({ event, occurrenceDate }) => {
            const { day, meta } = formatHomeEventMeta(event, occurrenceDate);
            const month = day?.toLocaleDateString(undefined, { month: "short" }).toUpperCase();
            const dayNum = day?.getDate();
            const image = eventArtworkUrl(event);
            const flyer = Boolean(
              event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl,
            );
            const portrait = isPortraitEventArtwork(image);
            const media = (
              <>
                <ChurchFlyerImage src={image} alt="" sizes="100vw" className={flyer ? "h-full w-full object-contain" : "h-full w-full object-cover"} />
                <div className="premium-event-card__scrim" aria-hidden />
                <div className="premium-event-card__date">
                  <span className="premium-event-card__month">{month ?? "—"}</span>
                  <span className="premium-event-card__day">{dayNum ?? "·"}</span>
                </div>
              </>
            );
            const copy = (
              <>
                <p className="premium-event-card__title">{event.title}</p>
                <p className="premium-event-card__meta">{meta}</p>
                {event.location?.trim() ? (
                  <p className="premium-event-card__location">{event.location}</p>
                ) : null}
                {portrait && !event.rsvpEnabled && event.rsvpInstructions ? (
                  <p className="premium-event-card__meta">{event.date} · {event.rsvpInstructions}</p>
                ) : null}
              </>
            );

            if (portrait) {
              return (
                <li key={`${event.id}-${occurrenceDate}`}>
                  <article className="premium-event-card premium-event-card--mobile premium-event-card--flyer premium-event-card--portrait">
                    <a href={image} target="_blank" rel="noopener noreferrer" className="premium-event-card__media" aria-label={`View the full ${event.title} flyer`}>
                      {media}
                    </a>
                    <Link href={`/calendar?event=${encodeURIComponent(event.id)}`} className="premium-event-card__body">
                      {copy}
                    </Link>
                    <span className="premium-event-card__arrow" aria-hidden>
                      <ChevronRightIcon />
                    </span>
                  </article>
                </li>
              );
            }

            return (
              <li key={`${event.id}-${occurrenceDate}`}>
                <Link href={`/calendar?event=${encodeURIComponent(event.id)}`} className={`premium-event-card premium-event-card--mobile${flyer ? " premium-event-card--flyer" : ""}`}>
                  <div className="premium-event-card__media">{media}</div>
                  <div className="premium-event-card__body">{copy}</div>
                  <span className="premium-event-card__arrow" aria-hidden>
                    <ChevronRightIcon />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="premium-events-desktop">
          {visible.map(({ event, occurrenceDate }) => {
            const { day, meta } = formatHomeEventMeta(event, occurrenceDate);
            const month = day?.toLocaleDateString(undefined, { month: "short" }).toUpperCase();
            const dayNum = day?.getDate();
            const image = eventArtworkUrl(event);
            const flyer = Boolean(
              event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl,
            );
            const portrait = isPortraitEventArtwork(image);
            const media = (
              <>
                <ChurchFlyerImage src={image} alt="" sizes="(max-width:1280px) 33vw, 360px" className={flyer ? "h-full w-full object-contain" : "h-full w-full object-cover"} />
                <div className="premium-event-card__scrim" aria-hidden />
                <div className="premium-event-card__date">
                  <span className="premium-event-card__month">{month ?? "—"}</span>
                  <span className="premium-event-card__day">{dayNum ?? "·"}</span>
                </div>
              </>
            );
            const copy = (
              <>
                <p className="premium-event-card__title">{event.title}</p>
                <p className="premium-event-card__meta">{meta}</p>
                {event.location?.trim() ? (
                  <p className="premium-event-card__location">{event.location}</p>
                ) : null}
                {portrait && !event.rsvpEnabled && event.rsvpInstructions ? (
                  <p className="premium-event-card__meta">{event.date} · {event.rsvpInstructions}</p>
                ) : null}
                <span className="premium-btn premium-btn--secondary premium-btn--sm">
                  {event.rsvpEnabled ? "I'm Going" : "Learn More"}
                </span>
              </>
            );

            if (portrait) {
              return (
                <article key={`${event.id}-${occurrenceDate}`} className="premium-event-card premium-event-card--desktop premium-event-card--flyer premium-event-card--portrait">
                  <a href={image} target="_blank" rel="noopener noreferrer" className="premium-event-card__media" aria-label={`View the full ${event.title} flyer`}>
                    {media}
                  </a>
                  <Link href={`/calendar?event=${encodeURIComponent(event.id)}`} className="premium-event-card__footer">
                    {copy}
                  </Link>
                </article>
              );
            }

            return (
              <Link
                key={`${event.id}-${occurrenceDate}`}
                href={`/calendar?event=${encodeURIComponent(event.id)}`}
                className={`premium-event-card premium-event-card--desktop${flyer ? " premium-event-card--flyer" : ""}`}
              >
                <div className="premium-event-card__media">{media}</div>
                <div className="premium-event-card__footer">{copy}</div>
              </Link>
            );
          })}
        </div>
      )}
      <Link href="/calendar" className="premium-section__link premium-events__all">
        View All Events
      </Link>
    </section>
  );
}

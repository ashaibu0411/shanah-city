import Image from "next/image";
import type { Metadata } from "next";
import { site } from "@/lib/site";
import { getEvents } from "@/lib/event-server";
import { pickHomeEventRowsWithArtwork, formatHomeEventMeta } from "@/lib/home-upcoming-events";
import { isPortraitEventArtwork } from "@/lib/event-artwork-frame";
import { listUrgentAlertsForHomeCarousel } from "@/lib/urgent-alert-server";

export const metadata: Metadata = {
  title: "Shanah City Church | Welcome Home",
  description: "Visit Shanah City Church in Aurora, Colorado. Join us for Sunday worship at 10 AM.",
  metadataBase: new URL(site.website),
  alternates: { canonical: "https://shanahcity.org" },
  openGraph: { images: [{ url: "/home/home-gallery-36.jpg" }] },
};

export const dynamic = "force-dynamic";

const eventPhotos = ["/home/home-gallery-20.jpg", "/home/home-gallery-30.jpg", "/home/home-gallery-13.jpg"];

const resources = [
  { title: "Ministries", href: "/ministries", description: "Meet the people who make Shanah City home." },
  { title: "Give", href: "/giving", description: "Support the work of ministry in Aurora and beyond." },
  { title: "Download the app", href: "/app", description: "Take sermons, devotionals and the church calendar with you." },
  { title: "Daily devotionals", href: "/devotions", description: "Spend time in the Word throughout the week." },
  { title: "Contact us", href: "/contact", description: "Talk with our team about your next step." },
];

export default async function ChurchSitePage() {
  const [events, alerts] = await Promise.all([
    getEvents({ groupId: null }),
    listUrgentAlertsForHomeCarousel(),
  ]);
  const upcoming = pickHomeEventRowsWithArtwork(events);

  return <main>
    {alerts.length > 0 && <aside className="church-announcement" aria-label="Church announcements">
      {alerts.map(alert => <p key={alert.id}>
        <a href={`/alerts/${encodeURIComponent(alert.id)}`}>{alert.title}</a>
      </p>)}
    </aside>}
    <section className="church-photo-panel church-home-hero">
      <Image src="/home/home-gallery-36.jpg" alt="" fill priority sizes="100vw" style={{ objectPosition: "center 32%" }} />
      <div className="church-photo-copy">
        <p>Welcome to Shanah City Church</p>
        <h1>Changing lives<br />to higher levels in God.</h1>
        <div className="church-actions">
          <a className="church-button" href="/visit">Plan Your Visit</a>
          <a className="church-button" href="/watch">Watch Live</a>
          <a className="church-button" href="/ministries">Get Connected</a>
          <a className="church-button" href="/events">See What’s On</a>
        </div>
      </div>
    </section>

    <section className="church-miracle-band" aria-label="Miracle Wall">
      <a className="church-miracle-art" href="/miracle-wall" aria-label="Shanah City Miracle Wall. God Can Do Anything.">
        {/* Approved artwork is served as-is so the flyer is not rebuilt in HTML. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/home/miracle-wall-flyer.jpg"
          alt=""
          width={1024}
          height={576}
          decoding="async"
        />
      </a>
      <div className="church-miracle-action">
        <a className="church-miracle-share" href="/miracle-wall#share-request">Share a Prayer Request</a>
      </div>
    </section>

    <section className="church-section church-location">
      <div className="church-width church-split">
        <div className="church-split-photo">
          <Image src="/home/home-gallery-08.jpg" alt="The Shanah City church community gathered together" fill sizes="(max-width: 767px) 100vw, 50vw" />
        </div>
        <div>
          <p>Worship with us in Aurora</p>
          <h2>Times &amp; location</h2>
          {site.serviceTimes.map(service => <p key={service.day}><strong>{service.day}</strong> at {service.time}</p>)}
          <p>{site.address}</p>
          <div className="church-actions">
            <a className="church-button" href="/visit">Plan Your Visit</a>
            <a className="church-button church-button-outline" href={site.mapsUrl}>Get Directions</a>
          </div>
        </div>
      </div>
    </section>

    <section className="church-section church-events">
      <div className="church-width">
        <div className="church-section-lead"><h2>Upcoming events</h2><a className="church-button" href="/events">All Events</a></div>
        {upcoming.length ? <div className="church-event-grid">
          {upcoming.map(({ event, occurrenceDate }, index) => {
            const artwork = event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl;
            const portrait = isPortraitEventArtwork(artwork);
            return <article className="church-event-card" key={event.id}>
              <div className={artwork ? `church-card-photo church-card-photo-flyer${portrait ? " church-card-photo-flyer--portrait" : ""}` : "church-card-photo"}>
                {artwork ? <>
                {/* Calendar artwork can use dynamically configured storage hosts. */}
                {portrait ? <a className="church-flyer-open" href={artwork} target="_blank" rel="noopener noreferrer" aria-label={`View the full ${event.title} flyer`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={artwork} alt="" width={1121} height={1403} loading="lazy" decoding="async" />
                </a> : <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={artwork} alt="" width={1024} height={576} loading="lazy" decoding="async" />
                </>}
                </> : <Image src={eventPhotos[index]} alt="" fill sizes="(max-width: 767px) 100vw, (max-width: 1024px) 50vw, 34vw" />}
              </div>
              <div className="church-event-card-copy">
                <p>{formatHomeEventMeta(event, occurrenceDate).meta}</p>
                <h3><a href={`/calendar?event=${encodeURIComponent(event.id)}`}>{event.title}</a></h3>
                {!event.rsvpEnabled && event.rsvpInstructions ? <p>{event.date}</p> : null}
                {event.location && <p>{event.location}</p>}
                {portrait && !event.rsvpEnabled && event.rsvpInstructions ? <p>{event.rsvpInstructions}</p> : null}
              </div>
            </article>;
          })}
        </div> : <p>Join us this Sunday at 10 AM. Check the church calendar for special gatherings.</p>}
      </div>
    </section>

    <section className="church-section">
      <div className="church-width church-split">
        <div>
          <h2>Our church, our story</h2>
          <p>{site.description}</p>
          <div className="church-actions"><a className="church-button" href="/about">About Shanah City</a></div>
        </div>
        <div className="church-split-photo">
          <Image src="/home/home-gallery-01.jpg" alt="Shanah City church family" fill sizes="(max-width: 767px) 100vw, 50vw" />
        </div>
      </div>
    </section>

    <section className="church-section church-soft church-media">
      <div className="church-width church-split">
        <div className="church-split-photo">
          <Image src="/home/home-gallery-12.jpg" alt="Worship at Shanah City Church" fill sizes="(max-width: 767px) 100vw, 50vw" />
        </div>
        <div>
          <h2>Sermons &amp; worship</h2>
          <p>Join a livestream or revisit messages from Shanah City throughout the week.</p>
          <div className="church-actions">
            <a className="church-button" href="/messages">Browse Sermons</a>
            <a className="church-button church-button-outline" href="/watch">Watch Live</a>
          </div>
        </div>
      </div>
    </section>

    <section className="church-section church-dark church-resources">
      <div className="church-width">
        <h2>Stay connected</h2>
        <div className="church-resource-grid">
          {resources.map(resource => <a className="church-resource" key={resource.href} href={resource.href}>
            <h3>{resource.title}</h3><p>{resource.description}</p>
          </a>)}
        </div>
      </div>
    </section>
  </main>;
}

import Image from "next/image";
import { BuildingCampaignFeature } from "@/components/church-site/BuildingCampaignFeature";
import type { Metadata } from "next";
import { site } from "@/lib/site";
import { getEvents } from "@/lib/event-server";
import { isPublicChurchDiscoveryEvent } from "@/lib/public-church-events";
import { pickHomeEventRowsWithArtwork, formatHomeEventMeta } from "@/lib/home-upcoming-events";
import { isPortraitEventArtwork } from "@/lib/event-artwork-frame";
import { churchPhotos, miracleWallFlyer } from "@/lib/church-section-artwork";
import { listUrgentAlertsForHomeCarousel } from "@/lib/urgent-alert-server";
import { UpperRoomHomeCard } from "@/components/upper-room/UpperRoomHomeCard";
import { resolveUpperRoom } from "@/lib/upper-room/schedule";

// Homepage-only artwork; keep the app and other public pages on their existing photographs.
const homeHeroImage = "/home/home-gallery-36.jpg";

export const metadata: Metadata = {
  title: "Shanah City Church | Welcome Home",
  description: "Visit Shanah City Church in Aurora, Colorado. Join us for Sunday worship at 10 AM.",
  metadataBase: new URL(site.website),
  alternates: { canonical: "https://shanahcity.org" },
  openGraph: { images: [{ url: homeHeroImage }] },
};

export const dynamic = "force-dynamic";

const resources = [
  { title: "Ministries", href: "/ministries", description: "Meet the people who make Shanah City home." },
  { title: "Give", href: "/giving", description: "Support the work of ministry in Aurora and beyond." },
  { title: "Download the app", href: "/app", description: "Take sermons, devotionals and the church calendar with you." },
  { title: "Daily devotionals", href: "/devotions", description: "Spend time in the Word throughout the week." },
  {
    title: "Spiritual Resources",
    href: "/spiritual-resources",
    description: "Prayer guides and past fasting programs kept for reflection.",
  },
  { title: "Contact us", href: "/contact", description: "Talk with our team about your next step." },
];

export default async function ChurchSitePage() {
  const [events, alerts] = await Promise.all([
    getEvents({ groupId: null }),
    listUrgentAlertsForHomeCarousel(),
  ]);
  const upcoming = pickHomeEventRowsWithArtwork(events.filter(isPublicChurchDiscoveryEvent));

  const prayerChainOpen = resolveUpperRoom(new Date()).phase !== "archived";

  return <main className="church-home-v4">
    {prayerChainOpen ? <div className="church-width" style={{ padding: "16px var(--church-gutter) 0" }}><UpperRoomHomeCard /></div> : null}
    {alerts.length > 0 && <aside className="church-announcement" aria-label="Church announcements">
      {alerts.map(alert => <p key={alert.id}>
        <a href={`/alerts/${encodeURIComponent(alert.id)}`}>{alert.title}</a>
      </p>)}
    </aside>}
    <section className="church-photo-panel church-home-hero">
      <Image src={homeHeroImage} alt="" fill priority sizes="100vw" />
      <div className="church-photo-copy">
        <p>Welcome to Shanah City Church</p>
        <h1>Changing lives to higher levels in God.</h1>
        <p className="church-home-hero-description">Encounter God. Discover purpose. Experience transformation.</p>
        <div className="church-actions">
          <a className="church-button" href="/visit">Plan Your Visit</a>
          <a className="church-button church-home-watch" href="/watch">Watch Live</a>
        </div>
        <div className="church-home-secondary-links">
          <a href="/ministries">Get Connected</a>
          <a href="/events">See What’s On</a>
        </div>
      </div>
    </section>

    <div className="church-service-summary" aria-label="Service times and location">
      <div>
        <h2 className="church-home-v4-services-title">Worship with us</h2>
        <div className="church-service-summary-times">
          {site.serviceTimes.map(service => <p key={service.day}><strong>{service.day}:</strong> {service.time}</p>)}
        </div>
        <p className="church-service-summary-address">{site.address}</p>
      </div>
      <a className="church-button church-button-outline" href="#service-location">Times &amp; Directions</a>
    </div>

    <BuildingCampaignFeature />

    <section className="church-section church-miracle-slot" aria-labelledby="church-miracle-title">
      <div className="church-width church-split">
        <a className="church-miracle-card" href="/miracle-wall" aria-label="Visit the Miracle Wall">
          {/* Display the original approved artwork at its natural aspect ratio. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={miracleWallFlyer} alt="Shanah City Miracle Wall. God Can Do Anything." width={1024} height={576} loading="lazy" decoding="async" />
        </a>
        <div className="church-miracle-description">
          <h2 id="church-miracle-title">Miracle Wall</h2>
          <p className="church-miracle-lead">A place to pray, believe and testify.</p>
          <p>You don’t have to face life’s challenges alone. Share a prayer request, stand in prayer with others and be encouraged by testimonies of God’s faithfulness.</p>
          <p>Whether you are believing God for a breakthrough or celebrating an answered prayer, there is a place for you on the Miracle Wall.</p>
          <div className="church-actions">
            <a className="church-button" href="/miracle-wall">Explore the Miracle Wall</a>
            <a className="church-button church-button-outline" href="/miracle-wall#share-request">Share a prayer request</a>
          </div>
        </div>
      </div>
    </section>

    <section id="service-location" className="church-section church-location">
      <div className="church-width church-split">
        <div className="church-split-photo church-split-photo--natural" style={{ aspectRatio: `${churchPhotos.congregation.width} / ${churchPhotos.congregation.height}` }}>
          <Image src={churchPhotos.congregation.src} alt="The Shanah City church community gathered together" fill sizes="(max-width: 767px) 100vw, 50vw" style={{ objectPosition: churchPhotos.congregation.position }} />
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
          {upcoming.map(({ event, occurrenceDate }) => {
            const artwork = event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl;
            const portrait = isPortraitEventArtwork(artwork);
            const { day, meta } = formatHomeEventMeta(event, occurrenceDate);
            return <article className="church-event-card" key={event.id}>
              {artwork ? <div className={`church-card-photo church-card-photo-flyer${portrait ? " church-card-photo-flyer--portrait" : ""}`}>
                <>
                {/* Calendar artwork can use dynamically configured storage hosts. */}
                {portrait ? <a className="church-flyer-open" href={artwork} target="_blank" rel="noopener noreferrer" aria-label={`View the full ${event.title} flyer`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={artwork} alt="" width={1121} height={1403} loading="lazy" decoding="async" />
                </a> : <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={artwork} alt="" width={1024} height={576} loading="lazy" decoding="async" />
                </>}
                </>
              </div> : day && <time className="church-event-date-tile" dateTime={occurrenceDate} aria-hidden="true">
                <span className="church-event-date-month">{day.toLocaleDateString("en-US", { month: "long" })}</span>
                <span className="church-event-date-day">{day.getDate()}</span>
                <span className="church-event-date-weekday">{day.toLocaleDateString("en-US", { weekday: "long" })}</span>
              </time>}
              <div className="church-event-card-copy">
                <p>{meta}</p>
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
          <h2 className="church-home-story-title"><span>Our church,</span>{" "}<span>our story</span></h2>
          <p>{site.description}</p>
          <div className="church-actions"><a className="church-button" href="/about">About Shanah City</a></div>
        </div>
        <div className="church-split-photo church-split-photo--natural" style={{ aspectRatio: `${churchPhotos.story.width} / ${churchPhotos.story.height}` }}>
          <Image src={churchPhotos.story.src} alt="Worship at Shanah City" fill sizes="(max-width: 767px) 100vw, 50vw" style={{ objectPosition: churchPhotos.story.position }} />
        </div>
      </div>
    </section>

    <section className="church-section church-soft church-media">
      <div className="church-width church-split">
        <div className="church-split-photo church-split-photo--natural" style={{ aspectRatio: `${churchPhotos.worship.width} / ${churchPhotos.worship.height}` }}>
          <Image src={churchPhotos.worship.src} alt="Worship at Shanah City Church" fill sizes="(max-width: 767px) 100vw, 50vw" style={{ objectPosition: churchPhotos.worship.position }} />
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

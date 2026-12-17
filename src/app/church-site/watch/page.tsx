import type { Metadata } from "next";
import { ChurchPageIntro } from "@/components/church-site/ChurchSiteFrame";
import { churchPhotos } from "@/lib/church-section-artwork";
import { liveStream, site } from "@/lib/site";
import "../media.css";

export const metadata: Metadata = {
  title: "Watch Live | Shanah City Church",
  description: "Join Shanah City Church live for Sunday worship and Friday Glory Encounter.",
  alternates: { canonical: "https://shanahcity.org/watch" },
};

export default function WatchChurchPage() {
  return <main className="church-media-page">
    <ChurchPageIntro eyebrow="Shanah City online" title="Watch live"
      description="Worship with Shanah City from wherever you are." image={churchPhotos.worship.src} imagePosition={churchPhotos.worship.position} />
    <section className="church-section church-media-live-section">
      <div className="church-width church-media-live-grid">
        <div>
          <h2>Join us online</h2>
          <p>Visit our official channels during service to worship with us. If a service is not live, browse past messages.</p>
          <div className="church-actions church-live-actions">
            <a className="church-button" href={liveStream.youtube.channelUrl}>Watch on YouTube</a>
            <a className="church-button church-button-outline" href={liveStream.facebook.shanahCity.pageUrl}>Watch on Facebook</a>
          </div>
          <div className="church-actions church-live-links">
            <a href="/messages">Browse past messages</a>
            <a href="/live">Open the Media Hub</a>
          </div>
        </div>
        <aside className="church-live-schedule" aria-labelledby="church-live-times">
          <h3 id="church-live-times">Service times</h3>
          <dl>
            {site.serviceTimes.map(service => <div key={service.day}><dt>{service.day}</dt><dd>{service.time} Mountain Time</dd></div>)}
          </dl>
          <a className="church-button church-button-outline" href="/visit">Plan Your Visit</a>
        </aside>
      </div>
    </section>
  </main>;
}

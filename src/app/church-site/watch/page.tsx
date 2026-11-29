import type { Metadata } from "next";
import { ChurchPageIntro } from "@/components/church-site/ChurchSiteFrame";
import { liveStream, site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Watch Live | Shanah City Church",
  description: "Join Shanah City Church live for Sunday worship and Friday Glory Encounter.",
  alternates: { canonical: "https://shanahcity.org/watch" },
};

export default function WatchChurchPage() {
  return <main>
    <ChurchPageIntro eyebrow="Shanah City online" title="Watch live"
      description="Worship with Shanah City from wherever you are." image="/home/home-gallery-39.jpg" />
    <section className="church-section church-soft">
      <div className="church-width">
        <h2>Join us online</h2>
        {site.serviceTimes.map(service => <p key={service.day}><strong>{service.day}</strong> at {service.time} Mountain Time</p>)}
        <div className="church-actions mt-6">
          <a className="church-button" href={liveStream.youtube.channelUrl}>Watch on YouTube</a>
          <a className="church-button church-button-outline" href={liveStream.facebook.shanahCity.pageUrl}>Watch on Facebook</a>
          <a className="church-button church-button-outline" href="/live">Open the Media Hub</a>
        </div>
      </div>
    </section>
  </main>;
}

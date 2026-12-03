import type { Metadata } from "next";
import { Suspense } from "react";
import { ChurchPageIntro, ChurchSectionHeading } from "@/components/church-site/ChurchSiteFrame";
import { SermonArtwork } from "@/components/church-site/SermonArtwork";
import { getChannelSermons, type SermonVideo } from "@/lib/youtube-sermons-server";
import { churchPhotos } from "@/lib/church-section-artwork";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Messages & Sermons | Shanah City Church",
  description: "Watch recent messages and worship services from Shanah City Church.",
  alternates: { canonical: "https://shanahcity.org/messages" },
};

async function RecentSermons() {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let sermons: SermonVideo[] = [];

  try {
    // Bound the visitor's wait while the existing source cascade handles upstream failures.
    sermons = await Promise.race([
      getChannelSermons(6),
      new Promise<SermonVideo[]>(resolve => { timeout = setTimeout(() => resolve([]), 3500); }),
    ]);
  } catch {
    // The direct channel link below remains available.
  } finally {
    clearTimeout(timeout);
  }

  if (!sermons.length) return <p className="mt-6">Browse recent messages on the Shanah City YouTube channel.</p>;

  return <div className="church-event-grid mt-8">
    {sermons.map(video => <article key={video.id} className="church-event-card">
      <a href={video.watchUrl || site.social.youtube} target="_blank" rel="noopener noreferrer">
        <SermonArtwork thumbnail={video.thumbnailUrl || undefined} />
        <div className="church-event-card-copy"><h3>{video.title}</h3></div>
      </a>
    </article>)}
  </div>;
}

export default function MessagesWebsite() {
  return <main className="church-interior">
    <ChurchPageIntro eyebrow="Shanah City media" title="Messages & sermons"
      description="Watch recent messages and worship services from Shanah City Church." image={churchPhotos.sermons.src} imagePosition={churchPhotos.sermons.position} />
    <section className="church-section">
      <div className="church-width">
        <ChurchSectionHeading eyebrow="Shanah City on demand" title="Recent sermons" />
        <div className="church-actions">
          <a href={site.social.youtube} target="_blank" rel="noopener noreferrer" className="church-button">Browse on YouTube</a>
          <a href="/watch" className="church-button church-button-outline">Watch Live</a>
          <a href="/devotions" className="church-button church-button-outline">Read Devotions</a>
        </div>
        <Suspense fallback={<p className="mt-6" role="status">Loading recent sermons…</p>}>
          <RecentSermons />
        </Suspense>
      </div>
    </section>
  </main>;
}

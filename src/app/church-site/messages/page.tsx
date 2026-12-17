import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import { ChurchSectionHeading } from "@/components/church-site/ChurchSiteFrame";
import { PublicSermonLibrary } from "@/components/church-site/PublicSermonLibrary";
import "../media.css";
import { getChannelSermons, type SermonVideo } from "@/lib/youtube-sermons-server";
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
      getChannelSermons(12),
      new Promise<SermonVideo[]>(resolve => { timeout = setTimeout(() => resolve([]), 3500); }),
    ]);
  } catch {
    // The direct channel link below remains available.
  } finally {
    clearTimeout(timeout);
  }

  return <PublicSermonLibrary videos={sermons} />;
}

export default function MessagesWebsite() {
  return <main className="church-interior church-media-page">
    <section className="church-preaching-hero" aria-labelledby="church-messages-title">
      <div className="church-preaching-copy">
        <p>Shanah City media</p>
        <h1 id="church-messages-title">Messages &amp; sermons</h1>
        <p>Watch recent messages and worship services from Shanah City Church.</p>
        <a className="church-preaching-link" href="#recent-sermons">Explore messages</a>
      </div>
      <div className="church-preaching-photo">
        <Image src="/home/pastor-portrait-ministry.jpg" alt="Apostle Zaq Nombre preaching at Shanah City Church"
          fill priority sizes="(max-width: 700px) 100vw, 46vw" />
      </div>
    </section>
    <section id="recent-sermons" className="church-section">
      <div className="church-width">
        <ChurchSectionHeading eyebrow="Shanah City on demand" title="Recent sermons" description="Watch and revisit messages from Shanah City. Explore the full channel for more." />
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

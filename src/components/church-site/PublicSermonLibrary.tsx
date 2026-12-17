"use client";

import { useState, useSyncExternalStore } from "react";
import { SermonArtwork } from "@/components/church-site/SermonArtwork";
import { formatSermonTitle, type SermonVideo } from "@/lib/youtube-sermons-shared";
import { site } from "@/lib/site";

const subscribeToHydration = () => () => {};
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver",
});

function MessageDate({ video }: { video: SermonVideo }) {
  const date = new Date(video.publishedAt);
  return Number.isFinite(date.getTime()) ? <time dateTime={video.publishedAt}>{dateFormat.format(date)}</time> : null;
}

export function PublicSermonLibrary({ videos }: { videos: SermonVideo[] }) {
  const [query, setQuery] = useState("");
  // Disable search until client listeners are attached, including streamed page hydration.
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const normalized = query.trim().toLowerCase();
  if (!videos.length) return (
    <div className="church-media-empty" role="status">
      <p>Recent messages could not be loaded here. You can still watch the full archive on our YouTube channel.</p>
      <a className="church-button" href={site.social.youtube} target="_blank" rel="noopener noreferrer">Open YouTube</a>
    </div>
  );
  const featured = videos[0];
  const results = normalized ? videos.filter(video => video.title.toLowerCase().includes(normalized)) : videos.slice(1);
  return <div className="church-sermon-library">
    {videos.length > 1 && <div className="church-sermon-search">
      <label htmlFor="church-sermon-search">Search recent messages</label>
      <input id="church-sermon-search" type="search" disabled={!hydrated} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by sermon title" />
    </div>}
    {!normalized && <article className="church-sermon-feature" aria-label="Featured recent message">
      <a className="church-sermon-art" href={featured.watchUrl || site.social.youtube} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${formatSermonTitle(featured.title)}`}>
        <SermonArtwork thumbnail={featured.thumbnailUrl || undefined} />
        <span className="church-sermon-play" aria-hidden="true">▶</span>
      </a>
      <div className="church-sermon-feature-copy">
        <p className="church-sermon-kicker">Featured recent message</p>
        <h3>{formatSermonTitle(featured.title)}</h3>
        <MessageDate video={featured} />
        <a href={featured.watchUrl || site.social.youtube} className="church-button" target="_blank" rel="noopener noreferrer">Watch message</a>
      </div>
    </article>}
    {normalized ? <p role="status" className="church-sermon-results">{results.length} {results.length === 1 ? "message" : "messages"} found</p> : results.length > 0 ? <h3 className="church-sermon-list-heading">More recent messages</h3> : null}
    {results.length > 0 && <div className="church-sermon-grid">
      {results.map(video => <article key={video.id} className="church-sermon-entry">
        <a href={video.watchUrl || site.social.youtube} target="_blank" rel="noopener noreferrer" className="church-sermon-art" aria-label={`Watch ${formatSermonTitle(video.title)}`}>
          <SermonArtwork thumbnail={video.thumbnailUrl || undefined} />
          <span className="church-sermon-play" aria-hidden="true">▶</span>
        </a>
        <div className="church-sermon-copy">
          <MessageDate video={video} />
          <h3><a href={video.watchUrl || site.social.youtube} target="_blank" rel="noopener noreferrer">{formatSermonTitle(video.title)}</a></h3>
        </div>
      </article>)}
    </div>}
    {normalized && results.length === 0 && <p>No recent messages match your search. Try another title or browse the full YouTube archive.</p>}
  </div>;
}

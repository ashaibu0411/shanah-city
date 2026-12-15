"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CouplesLoadingSkeleton, CouplesPageHeader } from "@/components/couples/design-system";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";

type Story = {
  id: string;
  names: [string, string];
  tagline: string;
  introduction: string;
  weddingDate: string;
  duration: { years: number; months: number; days: number } | null;
  sections: { id: string; title: string; body: string }[];
  scriptureRef: string;
  scriptureText: string;
  wisdom: string;
  coverMediaId: string | null;
  milestones: { id: string; title: string; occurredOn: string; body: string }[];
  media: { id: string; album: string; caption: string; alt: string }[];
  comments: { id: string; body: string; author: string; mine: boolean }[];
  mineCelebrate: boolean;
  minePraying: boolean;
};

function src(id: string) {
  return `/api/couples/stories/media?id=${encodeURIComponent(id)}`;
}

export function CouplesLoveStoryProfile({ profileId }: { profileId: string }) {
  const [story, setStory] = useState<Story | null>(null);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [album, setAlbum] = useState("All");

  useEffect(() => {
    void fetch(`/api/couples/stories?id=${encodeURIComponent(profileId)}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "This story is not available.");
        setStory(body);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "This story is not available."));
  }, [profileId]);

  async function post(payload: Record<string, unknown>) {
    const response = await fetch("/api/couples/stories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error ?? "Could not update this story.");
      return;
    }
    if (body.id && body.names) setStory(body);
  }

  const photos = story?.media.filter((item) => album === "All" || item.album === album) ?? [];
  const albums = ["All", ...Array.from(new Set(story?.media.map((item) => item.album) ?? []))];

  return (
    <div className={`${couplesHubPremium.page} couples-hub-typography min-h-full`}>
      <CouplesPageHeader title="Our Story" backHref="/couples/community/stories" backLabel="Back" />
      <main className="mx-auto w-full max-w-3xl px-[var(--couples-page-padding)] pb-28 pt-4">
        {error ? <p className="text-sm">{error}</p> : null}
        {!story && !error ? <CouplesLoadingSkeleton rows={4} /> : null}
        {story ? (
          <>
            {story.coverMediaId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src(story.coverMediaId)} alt="" className="max-h-[28rem] w-full rounded-2xl object-contain bg-[var(--couples-gold-light)]" />
            ) : null}
            <h2 className="mt-5 font-[family-name:var(--font-couples-display)] text-3xl font-semibold">{story.names.join(" and ")}</h2>
            {story.tagline ? <p className="mt-2 text-base text-[var(--couples-muted)]">{story.tagline}</p> : null}
            {story.duration ? <p className="mt-2 text-sm">Married {story.duration.years} years, {story.duration.months} months, {story.duration.days} days</p> : null}
            {story.weddingDate && !story.duration ? <p className="mt-2 text-sm">Wedding date {story.weddingDate}</p> : null}
            {story.introduction ? <p className="mt-4 whitespace-pre-wrap text-base leading-relaxed">{story.introduction}</p> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="min-h-11 rounded-full border border-[var(--couples-border)] px-4 text-sm font-semibold" onClick={() => void post({ action: "react", profileId, kind: "celebrate" })}>{story.mineCelebrate ? "Celebrated" : "Celebrate"}</button>
              <button type="button" className="min-h-11 rounded-full border border-[var(--couples-border)] px-4 text-sm font-semibold" onClick={() => void post({ action: "react", profileId, kind: "pray" })}>{story.minePraying ? "Praying" : "I am praying for you"}</button>
              <button type="button" className="min-h-11 px-2 text-sm" onClick={() => void post({ action: "report", targetType: "profile", targetId: profileId, reason: "Please review this profile." })}>Report</button>
            </div>
            {story.sections.map((section) => (
              <section key={section.id} className="mt-8">
                <h3 className="font-[family-name:var(--font-couples-display)] text-xl font-semibold">{section.title}</h3>
                {section.body.split(/\n\n+/).map((paragraph) => (
                  <p key={paragraph.slice(0, 24)} className="mt-2 whitespace-pre-wrap text-base leading-relaxed">{paragraph}</p>
                ))}
              </section>
            ))}
            {story.scriptureText || story.scriptureRef ? (
              <section className="mt-8">
                <h3 className="font-[family-name:var(--font-couples-display)] text-xl">Favorite Scripture</h3>
                {story.scriptureText ? <p className="mt-2 text-lg leading-relaxed">{story.scriptureText}</p> : null}
                {story.scriptureRef ? <p className="mt-1 text-sm text-[var(--couples-muted)]">{story.scriptureRef}</p> : null}
              </section>
            ) : null}
            {story.wisdom ? (
              <section className="mt-8">
                <h3 className="font-[family-name:var(--font-couples-display)] text-xl">Marriage Wisdom</h3>
                <p className="mt-2 whitespace-pre-wrap leading-relaxed">{story.wisdom}</p>
              </section>
            ) : null}
            {story.media.length > 0 ? (
              <section className="mt-8">
                <h3 className="font-[family-name:var(--font-couples-display)] text-xl">Photo Gallery</h3>
                <div className="mt-3 flex gap-2 overflow-x-auto">
                  {albums.map((name) => (
                    <button key={name} type="button" className="min-h-11 shrink-0 rounded-full border border-[var(--couples-border)] px-3 text-sm" onClick={() => setAlbum(name)} aria-pressed={album === name}>{name}</button>
                  ))}
                </div>
                <div className="mt-3 flex snap-x gap-3 overflow-x-auto">
                  {photos.map((photo) => (
                    <button key={photo.id} type="button" className="w-64 shrink-0 snap-start text-left" onClick={() => setViewer(photo.id)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src(photo.id)} alt={photo.alt} className="h-48 w-full rounded-xl object-contain bg-[var(--couples-gold-light)]" />
                      {photo.caption ? <p className="mt-1 text-sm">{photo.caption}</p> : null}
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
            {story.milestones.length > 0 ? (
              <section className="mt-8">
                <h3 className="font-[family-name:var(--font-couples-display)] text-xl">Marriage timeline</h3>
                <ol className="mt-3 space-y-3 border-l border-[var(--couples-border)] pl-4">
                  {story.milestones.map((item) => (
                    <li key={item.id}>
                      <p className="text-xs text-[var(--couples-muted)]">{item.occurredOn}</p>
                      <p className="font-semibold">{item.title}</p>
                      {item.body ? <p className="text-sm leading-relaxed">{item.body}</p> : null}
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            <section className="mt-8">
              <h3 className="font-[family-name:var(--font-couples-display)] text-xl">Encouragement</h3>
              <ul className="mt-3 space-y-3">
                {story.comments.map((item) => (
                  <li key={item.id} className="text-sm">
                    <p className="font-semibold">{item.author}</p>
                    <p className="mt-1 leading-relaxed">{item.body}</p>
                  </li>
                ))}
              </ul>
              <label className="mt-3 block text-sm">
                Leave an encouragement
                <textarea className="mt-1 min-h-24 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2 text-base" value={comment} onChange={(event) => setComment(event.target.value)} aria-label="Encouragement" />
              </label>
              <button type="button" className="mt-2 min-h-11 rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white" onClick={() => { void post({ action: "comment", profileId, body: comment }); setComment(""); }}>Share encouragement</button>
            </section>
            <Link href="/couples/community/stories" className="mt-8 inline-flex min-h-11 items-center text-sm font-semibold">All stories</Link>
          </>
        ) : null}
      </main>
      {viewer && story ? (
        <div className="fixed inset-0 z-[70] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="Photograph">
          <div className="flex min-h-[3.25rem] items-center justify-between px-3" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
            <button type="button" className="min-h-11 px-2 text-sm font-semibold" onClick={() => setViewer(null)}>Close</button>
            <div className="flex gap-2">
              <button type="button" className="min-h-11 px-2 text-sm" onClick={() => {
                const index = photos.findIndex((item) => item.id === viewer);
                const previous = photos[index - 1] ?? photos[photos.length - 1];
                if (previous) setViewer(previous.id);
              }}>Previous</button>
              <button type="button" className="min-h-11 px-2 text-sm" onClick={() => {
                const index = photos.findIndex((item) => item.id === viewer);
                const next = photos[index + 1] ?? photos[0];
                if (next) setViewer(next.id);
              }}>Next</button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(viewer)} alt={photos.find((item) => item.id === viewer)?.alt ?? ""} className="mx-auto max-h-full w-full object-contain" style={{ touchAction: "pinch-zoom" }} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

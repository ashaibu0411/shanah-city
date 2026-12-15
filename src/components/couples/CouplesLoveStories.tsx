"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CouplesLoadingSkeleton, CouplesPageHeader } from "@/components/couples/design-system";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";

type Card = { id: string; names: [string, string]; tagline: string; introduction: string; years: number | null; coverMediaId: string | null };
type Directory = {
  stories: Card[];
  featured: { intro: string; testimony: string; wisdom: string; card: Card | null } | null;
  anniversaries: { id: string; names: [string, string]; days: number; monthDay: string; year: string; duration: { years: number } | null }[];
};

function cover(id: string | null) {
  return id ? `/api/couples/stories/media?id=${encodeURIComponent(id)}` : "";
}

export function CouplesLoveStories() {
  const [data, setData] = useState<Directory | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void fetch(`/api/couples/stories?q=${encodeURIComponent(query)}`, { cache: "no-store" })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error ?? "Could not open Our Love Stories.");
          setData(body);
          setError("");
        })
        .catch((err) => setError(err instanceof Error ? err.message : "Could not open Our Love Stories."))
        .finally(() => setLoading(false));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [query]);

  return (
    <div className={`${couplesHubPremium.page} couples-hub-typography min-h-full`}>
      <CouplesPageHeader title="Our Love Stories" backHref="/couples/marriage" backLabel="Back" />
      <main className="mx-auto w-full max-w-5xl px-[var(--couples-page-padding)] pb-28 pt-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="max-w-xl text-sm leading-relaxed text-[var(--couples-muted)]">Stories couples have chosen to share with Power Couples. Nothing here is published until both spouses approve it.</p>
          <Link href="/couples/community/stories/edit" className="inline-flex min-h-11 items-center rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white">Create or manage our profile</Link>
        </div>
        <label className="mt-4 block text-sm">
          Search by a spouse's name
          <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search stories" />
        </label>
        {error ? <p className="mt-4 text-sm">{error}</p> : null}
        {loading ? <div className="mt-6"><CouplesLoadingSkeleton rows={3} /></div> : null}
        {data?.featured?.card ? (
          <section className="mt-6 rounded-[1.125rem] bg-[var(--couples-midnight)] p-5 text-white">
            <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-[var(--couples-ornament,#b49a72)]">Couple Spotlight</p>
            <h2 className="couples-editorial-heading mt-2 text-[1.75rem] text-white">{data.featured.card.names.join(" and ")}</h2>
            {data.featured.intro ? <p className="mt-2 text-sm leading-relaxed text-white/90">{data.featured.intro}</p> : null}
            {data.featured.testimony ? <p className="mt-2 text-sm leading-relaxed text-white/90">{data.featured.testimony}</p> : null}
            {data.featured.wisdom ? <p className="mt-2 text-sm text-white/90">Wisdom: {data.featured.wisdom}</p> : null}
            <Link href={`/couples/community/stories/${data.featured.card.id}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-white">Read Full Story</Link>
          </section>
        ) : null}
        {data && data.anniversaries.length > 0 ? (
          <section className="mt-6">
            <h2 className="font-[family-name:var(--font-couples-display)] text-lg font-semibold">Upcoming anniversaries</h2>
            <ul className="mt-2 space-y-2">
              {data.anniversaries.map((item) => (
                <li key={item.id}>
                  <Link href={`/couples/community/stories/${item.id}`} className="flex min-h-11 items-center justify-between text-sm">
                    <span>{item.names.join(" and ")} · {item.monthDay}{item.year ? ` · ${item.year}` : ""}</span>
                    <span>{item.days === 0 ? "Today" : `${item.days} days`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {data && data.stories.length === 0 && !loading ? <p className="mt-8 text-sm text-[var(--couples-muted)]">No published stories match this search yet.</p> : null}
        <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
          {data?.stories.map((story) => (
            <li key={story.id} className="overflow-hidden rounded-2xl border border-[var(--couples-border)] bg-[var(--couples-surface)]">
              {story.coverMediaId ? (
                // Community photographs are served only to signed-in Power Couples members.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover(story.coverMediaId)} alt="" className="h-36 w-full object-cover" />
              ) : <div className="h-36 bg-[var(--couples-gold-light)]" />}
              <div className="p-3">
                <h2 className="font-[family-name:var(--font-couples-display)] text-base font-semibold leading-snug">{story.names.join(" and ")}</h2>
                {story.years != null ? <p className="mt-1 text-xs text-[var(--couples-muted)]">{story.years} {story.years === 1 ? "year" : "years"} married</p> : null}
                {story.introduction ? <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--couples-muted)]">{story.introduction}</p> : null}
                <Link href={`/couples/community/stories/${story.id}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold">Read Our Story</Link>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

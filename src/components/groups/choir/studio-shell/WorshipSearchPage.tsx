"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WorshipStudioShell } from "@/components/groups/choir/studio-shell/WorshipStudioShell";
import type { WorshipSearchPayload } from "@/lib/choir-search-types";
import { worshipStudioMusicHref, worshipStudioScheduleHref } from "@/lib/worship-studio-nav";

type WorshipSearchPageProps = {
  groupId: string;
  initialQuery?: string;
};

export function WorshipSearchPage({ groupId, initialQuery = "" }: WorshipSearchPageProps) {
  const [query, setQuery] = useState(initialQuery);
  const [payload, setPayload] = useState<WorshipSearchPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setPayload({ query: "", groups: [], total: 0 });
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetch(
        `/api/groups/choir-search?groupId=${encodeURIComponent(groupId)}&q=${encodeURIComponent(q)}`,
        { credentials: "include", signal: controller.signal },
      )
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok || !data.payload) {
            setError(data.error ?? "Search failed.");
            setPayload(null);
          } else {
            setError(null);
            setPayload(data.payload);
          }
        })
        .catch((err) => {
          if (err?.name === "AbortError") return;
          setError("Search failed.");
        })
        .finally(() => setLoading(false));
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [groupId, query]);

  return (
    <WorshipStudioShell groupId={groupId} activeTab="home" title="Search" showSearch={false}>
      <label className="sr-only" htmlFor="worship-search-input">
        Search Shanah Worship
      </label>
      <input
        id="worship-search-input"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search services, songs, recordings…"
        autoFocus
        className="worship-search-input"
        autoComplete="off"
        spellCheck={false}
      />
      <p className="worship-studio-lede" style={{ marginTop: "0.65rem" }}>
        First-character matching across resources you are authorized to open.
      </p>

      {loading ? <p className="text-sm text-[var(--choir-muted)]">Searching…</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      {!loading && query.trim() && payload && payload.total === 0 ? (
        <div className="worship-studio-tile">
          <h3>No matches</h3>
          <p>Try another letter, or jump to Music or Schedule.</p>
          <div className="worship-studio-seg" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
            <Link href={worshipStudioMusicHref(groupId)}>Music</Link>
            <Link href={worshipStudioScheduleHref(groupId)}>Schedule</Link>
          </div>
        </div>
      ) : null}

      {payload?.groups.map((group) => (
        <section key={group.category} className="worship-search-group" aria-labelledby={`search-${group.category}`}>
          <h2 id={`search-${group.category}`} className="choir-section-heading text-base">
            {group.label}
          </h2>
          <ul className="worship-search-list">
            {group.hits.map((hit) => (
              <li key={hit.id}>
                <Link href={hit.href} className="worship-search-hit">
                  <span className="worship-search-hit-title">{hit.title}</span>
                  {hit.subtitle ? <span className="worship-search-hit-sub">{hit.subtitle}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </WorshipStudioShell>
  );
}

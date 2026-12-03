"use client";

import { useState } from "react";
import Link from "next/link";
import { isArchivedDevotionRecording } from "@/lib/devotion-utils";
import type { Devotion } from "@/lib/types";

export function DevotionRecordingArchive({
  devotions,
  className = "",
}: {
  devotions: Devotion[];
  className?: string;
}) {
  const recorded = devotions.filter((entry) => isArchivedDevotionRecording(entry));
  const [theme, selectTheme] = useState("");
  const themes = [...new Set(recorded.flatMap((entry) => entry.tags ?? []))].sort();
  const groups = new Map<string, Devotion[]>();
  for (const devotion of recorded) {
    if (theme && !devotion.tags?.includes(theme)) continue;
    const date = new Date(devotion.date);
    const month = Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(date) : "Past devotions";
    const entries = groups.get(month) ?? [];
    entries.push(devotion);
    groups.set(month, entries);
  }

  if (recorded.length === 0) return null;

  return (
    <section aria-label="Recording archive" className={`space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-[var(--color-ink)] ${className}`.trim()}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">Recording archive</h2>
        <a className="py-2 text-sm font-semibold underline underline-offset-4" href="/devotions/offline/index.html">Downloads</a>
      </div>
      {themes.length > 0 && <label className="flex items-center gap-2 text-sm">
        Theme
        <select value={theme} onChange={(event) => selectTheme(event.target.value)}
          className="min-h-11 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-2">
          <option value="">All themes</option>
          {themes.map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>}
      {Array.from(groups, ([month, entries], index) => (
        <details key={month} open={index === 0} className="border-t border-[var(--color-border)] pt-3">
          <summary className="min-h-11 cursor-pointer text-sm font-semibold">{month}</summary>
          <ul className="divide-y divide-[var(--color-border)]">
            {entries.map((entry) => (
              <li key={entry.id}>
                <Link className="block py-2.5" href={`/devotions/${encodeURIComponent(entry.id)}?mode=listen`}>
                  <span className="block text-sm font-semibold">{entry.title}</span>
                  <span className="text-xs text-[var(--color-ink-muted)]">{[entry.date, ...(entry.tags ?? [])].join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  );
}

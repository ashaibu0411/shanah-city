"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CouplesLinkGate } from "@/components/couples/CouplesLinkGate";
import { CouplesLoadingSkeleton } from "@/components/couples/design-system";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";
import type { CouplesHubOverview } from "@/lib/couples-hub-types";

type GrowingHome = {
  title: string;
  subtitle: string;
  series: { title: string; publishedCount: number; totalDays: number };
  todayDevotion: { day: number; title: string; scriptureRef: string; id: string } | null;
  continueReading: { day: number; title: string; id: string } | null;
  weeklyFocus: string;
  links: Record<string, string>;
};

const TILES: { key: keyof GrowingHome["links"] | "weekly"; title: string; detail: string; href?: string }[] = [
  { key: "devotionLibrary", title: "Devotional Library", detail: "Becoming One — 31 days" },
  { key: "prayerAltar", title: "Our Prayer Altar", detail: "Shared and private prayer" },
  { key: "scripture", title: "Scripture Together", detail: "Read and reflect side by side" },
  { key: "testimonies", title: "Our Testimonies", detail: "Private record of God's faithfulness" },
  { key: "goals", title: "Spiritual Goals", detail: "Shared goals with spouse acceptance" },
  { key: "weekly", title: "Weekly Spiritual Focus", detail: "One gentle focus for the week" },
];

export function CouplesGrowingHome() {
  const [hub, setHub] = useState<CouplesHubOverview | null>(null);
  const [home, setHome] = useState<GrowingHome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const locked = !hub?.hasActiveLink;

  useEffect(() => {
    void fetch("/api/couples/hub")
      .then(async (response) => {
        const data = await response.json();
        if (response.ok) setHub(data.overview ?? null);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (locked) {
      setLoading(false);
      return;
    }
    void fetch("/api/couples/growing")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not open Growing Together.");
        setHome(data as GrowingHome);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open Growing Together."))
      .finally(() => setLoading(false));
  }, [locked]);

  return (
    <div className={`${couplesHubPremium.page} couples-hub-typography min-h-full`}>
      <header className="couples-page-header">
        <Link
          href="/couples/marriage"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl font-light transition hover:bg-white/10"
          aria-label="Back to Our Marriage"
        >
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center font-[family-name:var(--font-couples-display)] text-[1.05rem] font-semibold">
          Growing Together
        </h1>
        <span className="h-11 w-11 shrink-0" aria-hidden />
      </header>

      <main className="mx-auto w-full max-w-lg px-[var(--couples-page-padding)] pb-28 pt-4">
        {locked ? <CouplesLinkGate pendingIncoming={hub?.pendingIncomingInvite} /> : null}
        {!locked && loading ? <CouplesLoadingSkeleton rows={5} /> : null}
        {error ? <p className="text-sm text-[var(--couples-midnight)]">{error}</p> : null}

        {!locked && home ? (
          <>
            <section className="rounded-[1.5rem] bg-[var(--couples-midnight)] px-5 py-7 text-[#fff8f4] motion-safe:animate-[couplesFadeIn_280ms_ease-out]">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-200/90">{home.title}</p>
              <h2 className="mt-2 font-[family-name:var(--font-couples-display)] text-3xl font-semibold leading-tight">
                {home.subtitle}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/85">
                {home.series.title} · {home.series.publishedCount} of {home.series.totalDays} days ready
              </p>
            </section>

            {home.todayDevotion ? (
              <Link
                href={`/couples/marriage/growing/devotions/${encodeURIComponent(home.todayDevotion.id)}`}
                className="mt-5 block rounded-[1.25rem] bg-white p-4 ring-1 ring-[var(--couples-border)]"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-blush)]">
                  Today&apos;s Marriage Devotion
                </p>
                <p className="mt-1 font-[family-name:var(--font-couples-display)] text-xl font-semibold">
                  Day {home.todayDevotion.day}: {home.todayDevotion.title}
                </p>
                <p className="mt-1 text-sm text-[var(--couples-muted)]">{home.todayDevotion.scriptureRef}</p>
              </Link>
            ) : (
              <div className="mt-5 rounded-[1.25rem] bg-[color-mix(in_srgb,var(--couples-blush)_12%,white)] p-4 ring-1 ring-[var(--couples-border)]">
                <p className="text-sm font-semibold text-[var(--couples-midnight)]">Today&apos;s Marriage Devotion</p>
                <p className="mt-1 text-sm text-[var(--couples-muted)]">
                  Day 1 is ready. Remaining days import when authored.
                </p>
              </div>
            )}

            {home.continueReading ? (
              <Link
                href={`/couples/marriage/growing/devotions/${encodeURIComponent(home.continueReading.id)}`}
                className="mt-3 block rounded-[1.25rem] bg-white p-4 ring-1 ring-[var(--couples-border)]"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
                  Continue Reading
                </p>
                <p className="mt-1 text-base font-semibold">
                  Day {home.continueReading.day}: {home.continueReading.title}
                </p>
              </Link>
            ) : null}

            <section className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
                Spiritual growth
              </h3>
              <ul className="mt-3 grid gap-2">
                {TILES.map((tile) => {
                  const href =
                    tile.key === "weekly"
                      ? undefined
                      : home.links[tile.key as keyof GrowingHome["links"]];
                  if (tile.key === "weekly") {
                    return (
                      <li key={tile.key} className="rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]">
                        <p className="text-sm font-semibold text-[var(--couples-text)]">{tile.title}</p>
                        <p className="mt-1 text-sm leading-relaxed text-[var(--couples-muted)]">{home.weeklyFocus}</p>
                      </li>
                    );
                  }
                  return (
                    <li key={tile.key}>
                      <Link
                        href={href ?? "/couples/marriage"}
                        className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-[var(--couples-border)]"
                      >
                        <span>
                          <span className="block text-sm font-semibold text-[var(--couples-text)]">{tile.title}</span>
                          <span className="mt-0.5 block text-xs text-[var(--couples-muted)]">{tile.detail}</span>
                        </span>
                        <span aria-hidden className="text-[var(--couples-midnight)]">
                          ›
                        </span>
                      </Link>
                    </li>
                  );
                })}
                <li>
                  <Link
                    href="/couples/marriage/growing/pray-spouse"
                    className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-[var(--couples-border)]"
                  >
                    <span>
                      <span className="block text-sm font-semibold">Pray for My Spouse</span>
                      <span className="mt-0.5 block text-xs text-[var(--couples-muted)]">
                        Opens the prayer altar with spouse intercession
                      </span>
                    </span>
                    <span aria-hidden>›</span>
                  </Link>
                </li>
              </ul>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}

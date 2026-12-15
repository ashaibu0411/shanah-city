"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CouplesPrimaryButton, CouplesSecondaryButton } from "@/components/couples/design-system";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";
import type { GrowingDayProgressView, GrowingSeriesDayRecord } from "@/lib/couple-growing-types";

export function CouplesGrowingDevotionLibrary() {
  const [days, setDays] = useState<GrowingDayProgressView[]>([]);
  const [title, setTitle] = useState("Becoming One");
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/couples/growing?view=series")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load the series.");
        setDays(data.days ?? []);
        setTitle(data.title ?? "Becoming One");
        setRemaining(Number(data.unpublishedRemaining ?? 0));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the series."));
  }, []);

  return (
    <Shell title="Devotional Library" back="/couples/marriage/growing">
      <p className="text-sm leading-relaxed text-[var(--couples-muted)]">{title}</p>
      {remaining > 0 ? (
        <p className="mt-2 text-sm text-[var(--couples-muted)]">
          {remaining} days await authoring/import. Each spouse marks their own completion.
        </p>
      ) : null}
      {error ? <p className="mt-3 text-sm">{error}</p> : null}
      <ul className="mt-4 grid gap-2">
        {days.map((day) => (
          <li key={day.id}>
            <Link
              href={`/couples/marriage/growing/devotions/${encodeURIComponent(day.id)}`}
              className="block rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--couples-blush)]">
                Day {day.day}
                {day.completedByMe ? " · Completed" : ""}
                {day.favorite ? " · Favorite" : ""}
              </p>
              <p className="mt-1 font-semibold text-[var(--couples-text)]">{day.title}</p>
              <p className="mt-1 text-sm text-[var(--couples-muted)]">{day.scriptureRef}</p>
            </Link>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

export function CouplesGrowingDevotionDay({ dayId }: { dayId: string }) {
  const [day, setDay] = useState<GrowingSeriesDayRecord | null>(null);
  const [completedByMe, setCompletedByMe] = useState(false);
  const [completedBySpouse, setCompletedBySpouse] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [favorite, setFavorite] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/couples/growing?view=day&day=${encodeURIComponent(dayId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "This day is not available yet.");
    setDay(data.day);
    setCompletedByMe(Boolean(data.completedByMe));
    setCompletedBySpouse(Boolean(data.completedBySpouse));
    setBookmarked(Boolean(data.bookmarked));
    setFavorite(Boolean(data.favorite));
  }, [dayId]);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not open this day."));
  }, [load]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/couples/growing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, dayId, ...extra }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      setDay(data.day);
      setCompletedByMe(Boolean(data.completedByMe));
      setCompletedBySpouse(Boolean(data.completedBySpouse));
      setBookmarked(Boolean(data.bookmarked));
      setFavorite(Boolean(data.favorite));
      setNotice("Saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title={day ? `Day ${day.day}` : "Devotion"} back="/couples/marriage/growing/devotions">
      {error ? <p className="text-sm text-[var(--couples-midnight)]">{error}</p> : null}
      {day ? (
        <article className="grid gap-5 motion-safe:animate-[couplesFadeIn_280ms_ease-out]">
          <header>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-blush)]">
              Day {day.day}
            </p>
            <h2 className="mt-1 font-[family-name:var(--font-couples-display)] text-2xl font-semibold">
              {day.title}
            </h2>
            <p className="mt-2 text-sm font-semibold text-[var(--couples-midnight)]">{day.scriptureRef}</p>
          </header>
          <p className="whitespace-pre-wrap text-base leading-relaxed text-[var(--couples-text)]">{day.body}</p>
          <section className="rounded-2xl bg-[color-mix(in_srgb,var(--couples-blush)_10%,white)] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Marriage application
            </h3>
            <p className="mt-2 text-sm leading-relaxed">{day.marriageApplication}</p>
          </section>
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Prayer points
            </h3>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
              {day.prayerPoints.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ol>
          </section>
          <p className="rounded-2xl bg-[var(--couples-midnight)] px-4 py-3 text-sm text-white/90">
            Declaration: {day.declaration}
          </p>
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Further study
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {day.furtherStudy.map((ref) => (
                <li key={ref}>{ref}</li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Couple discussion
            </h3>
            <p className="mt-2 text-sm leading-relaxed">{day.discussionQuestion}</p>
          </section>
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Practical assignment
            </h3>
            <p className="mt-2 text-sm leading-relaxed">{day.assignment}</p>
          </section>
          <div className="flex flex-wrap gap-2">
            <CouplesPrimaryButton disabled={busy || completedByMe} onClick={() => void act("complete-day")}>
              {completedByMe ? "Completed by you" : "Mark complete"}
            </CouplesPrimaryButton>
            <CouplesSecondaryButton
              disabled={busy}
              onClick={() => void act("bookmark-day", { bookmarked: !bookmarked })}
            >
              {bookmarked ? "Bookmarked" : "Bookmark"}
            </CouplesSecondaryButton>
            <CouplesSecondaryButton
              disabled={busy}
              onClick={() => void act("favorite-day", { favorite: !favorite })}
            >
              {favorite ? "Favorited" : "Favorite"}
            </CouplesSecondaryButton>
            <CouplesSecondaryButton disabled={busy} onClick={() => void act("invite-day")}>
              Invite spouse
            </CouplesSecondaryButton>
          </div>
          {completedBySpouse ? (
            <p className="text-sm text-[var(--couples-muted)]">Your spouse has completed this day.</p>
          ) : null}
          {notice ? <p className="text-sm text-[var(--couples-muted)]">{notice}</p> : null}
        </article>
      ) : null}
    </Shell>
  );
}

function Shell({ title, back, children }: { title: string; back: string; children: React.ReactNode }) {
  return (
    <div className={`${couplesHubPremium.page} couples-hub-typography min-h-full`}>
      <header className="couples-page-header">
        <Link href={back} className="flex h-11 w-11 items-center justify-center text-2xl" aria-label="Back">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center font-[family-name:var(--font-couples-display)] text-[1.05rem] font-semibold">
          {title}
        </h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="mx-auto w-full max-w-lg px-[var(--couples-page-padding)] pb-28 pt-4">{children}</main>
    </div>
  );
}

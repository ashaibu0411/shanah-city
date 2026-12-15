"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type DailyView = {
  dateKey: string;
  challenge: { id: string; title: string; prompt: string } | null;
  replayAvailable: boolean;
  mineCompleted: boolean;
  partnerCompleted: boolean;
  favorite: boolean;
  reminderEnabled: boolean;
  history: { dateKey: string; completions: number }[];
};

export function CouplesDailyChallenge() {
  const [view, setView] = useState<DailyView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/couples/daily");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not open today's practice.");
    setView(data);
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not open today's practice."));
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/couples/daily", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not update today's practice.");
      if (data.challenge || data.replayAvailable !== undefined) setView(data);
      else await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update today's practice.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="couples-page-header">
        <Link href="/couples/marriage/games" className="flex h-11 w-11 items-center justify-center text-2xl" aria-label="Back to games">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">Daily Love Challenge</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="mx-auto w-full max-w-lg px-[var(--couples-page-padding)] py-5">
        <p className="text-[0.9375rem] leading-relaxed text-[var(--couples-muted)]">
          One practice for today. You can do it alone or together. Skipping it does not cost anything.
        </p>
        {error ? <p className="mt-3 text-sm" role="alert">{error}</p> : null}
        {view?.challenge ? (
          <article className="mt-5 rounded-[1.125rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] p-4 shadow-[var(--couples-shadow-card)]">
            <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-[var(--couples-blush)]">
              Today’s Love Challenge
            </p>
            <p className="mt-1 text-[0.8125rem] text-[var(--couples-muted)]">{view.dateKey}</p>
            <h2 className="couples-editorial-heading mt-2 text-[1.375rem] leading-snug">{view.challenge.title}</h2>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-[var(--couples-text)]">{view.challenge.prompt}</p>
            <p className="mt-3 text-sm text-[var(--couples-muted)]">
              {view.mineCompleted ? "You marked this done." : "You have not marked this done."}
              {view.partnerCompleted ? " Your spouse has too." : ""}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={busy || view.mineCompleted} className="min-h-11 rounded-full bg-[var(--couples-midnight)] px-5 text-sm font-semibold text-white disabled:opacity-50" onClick={() => void post({ action: "complete" })}>
                {view.mineCompleted ? "Complete" : "Begin"}
              </button>
              <button type="button" disabled={busy} className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-[var(--couples-border)]" onClick={() => void post({ action: "favorite", contentId: view.challenge?.id })}>
                {view.favorite ? "Saved" : "Save"}
              </button>
              <button type="button" disabled={busy} className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-[var(--couples-border)]" onClick={() => void post({ action: "invite" })}>
                Invite spouse
              </button>
            </div>
            <label className="mt-4 flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={view.reminderEnabled}
                onChange={(event) => void post({ action: "reminder", enabled: event.target.checked })}
              />
              Optional evening reminder
            </label>
          </article>
        ) : view?.replayAvailable ? (
          <div className="mt-4">
            <p className="text-sm leading-relaxed">You have already seen the published practices. You can replay one, or wait for a new one.</p>
            <button type="button" disabled={busy} className="mt-3 min-h-11 rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white" onClick={() => void post({ action: "replay" })}>
              Replay a practice
            </button>
          </div>
        ) : view ? (
          <p className="mt-4 text-sm">No practice is published for today.</p>
        ) : null}
        {view && view.history.length > 0 ? (
          <section className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">History</h2>
            <ul className="mt-2 space-y-2">
              {view.history.map((entry) => (
                <li key={entry.dateKey} className="text-sm">
                  {entry.dateKey} · {entry.completions === 0 ? "not marked" : `${entry.completions} marked done`}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}

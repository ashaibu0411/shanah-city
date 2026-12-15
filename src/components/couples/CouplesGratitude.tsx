"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Entry = { id: string; body: string; dateKey: string; privacy: string; mine: boolean };

const PROMPTS = [
  "A kindness you noticed today",
  "Something ordinary that felt like a gift",
  "A way your spouse made the day lighter",
  "A mercy you do not want to hurry past",
  "A person who helped you this week",
  "A small beauty in your home",
  "A prayer that was answered quietly",
];

function todayKey() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function prettyDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

export function CouplesGratitude() {
  const [items, setItems] = useState<Entry[]>([]);
  const [body, setBody] = useState("");
  const [shared, setShared] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dateKey = todayKey();
  const prompt = PROMPTS[Number(dateKey.slice(-2)) % PROMPTS.length];

  const load = useCallback(async () => {
    const response = await fetch("/api/couples/gratitude", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not open the journal.");
    setItems(data.items ?? []);
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not open the journal."));
  }, [load]);

  async function post(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/couples/gratitude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      setItems(data.items ?? []);
      if (payload.action !== "delete") {
        setBody("");
        setShared(false);
        setEditingId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const mine = items.filter((entry) => entry.mine);
  const sharedWithMe = items.filter((entry) => !entry.mine && entry.privacy === "shared");

  return (
    <div className="couples-hub-page couples-hub-typography">
      <header className="couples-page-header">
        <Link href="/couples/marriage" aria-label="Back">‹</Link>
        <h1 className="truncate text-[1.05rem] font-semibold">Gratitude</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="mx-auto w-full max-w-lg px-[var(--couples-page-padding)] py-5">
        <h2 className="font-[family-name:var(--font-couples-display)] text-2xl font-semibold leading-tight">A Grateful Heart</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--couples-muted)]">Write what you do not want to forget. An entry stays private unless you choose to share that one entry.</p>
        <p className="mt-3 text-sm font-semibold">{prettyDate(dateKey)}</p>
        <p className="mt-1 text-sm text-[var(--couples-muted)]">A prompt, if you want one: {prompt}</p>
        {error ? <p className="mt-3 text-sm" role="alert">{error}</p> : null}
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void post(editingId ? { action: "update", entryId: editingId, body, privacy: shared ? "shared" : "personal" } : { body, privacy: shared ? "shared" : "personal" });
          }}
        >
          <label className="block text-sm font-semibold" htmlFor="gratitude-entry">Journal entry</label>
          <textarea
            id="gratitude-entry"
            className="mt-1 min-h-32 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2 text-base"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="What are you grateful for?"
            required
          />
          <label className="mt-3 flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} />
            Share with my spouse
          </label>
          <p className="text-sm text-[var(--couples-muted)]">{shared ? "Your spouse can read this entry." : "Private. Your spouse is not notified."}</p>
          <button type="submit" disabled={busy} className="mt-3 min-h-11 rounded-xl bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white disabled:opacity-50">
            {editingId ? "Save changes" : "Save Gratitude Entry"}
          </button>
          {editingId ? (
            <button type="button" className="ml-3 min-h-11 text-sm font-semibold" onClick={() => { setEditingId(null); setBody(""); setShared(false); }}>Cancel edit</button>
          ) : null}
        </form>
        <section className="mt-8">
          <h3 className="text-base font-semibold">Previous entries</h3>
          {mine.length === 0 ? <p className="mt-2 text-sm text-[var(--couples-muted)]">Your journal is empty. The first entry can be one sentence.</p> : null}
          <ul className="mt-3 divide-y divide-[var(--couples-border)]">
            {mine.map((entry) => (
              <li key={entry.id} className="py-3">
                <p className="text-sm text-[var(--couples-muted)]">{prettyDate(entry.dateKey)} · {entry.privacy === "shared" ? "Shared" : "Private"}</p>
                <p className="mt-1 text-base leading-relaxed">{entry.body}</p>
                <div className="mt-1 flex gap-2">
                  <button type="button" className="min-h-11 text-sm font-semibold" onClick={() => { setEditingId(entry.id); setBody(entry.body); setShared(entry.privacy === "shared"); }}>Edit</button>
                  <button type="button" className="min-h-11 text-sm font-semibold text-[var(--couples-muted)]" disabled={busy} onClick={() => void post({ action: "delete", entryId: entry.id })}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="mt-6">
          <h3 className="text-base font-semibold">Shared with you</h3>
          {sharedWithMe.length === 0 ? <p className="mt-2 text-sm text-[var(--couples-muted)]">When your spouse shares an entry, it appears here.</p> : null}
          <ul className="mt-3 divide-y divide-[var(--couples-border)]">
            {sharedWithMe.map((entry) => (
              <li key={entry.id} className="py-3">
                <p className="text-sm text-[var(--couples-muted)]">{prettyDate(entry.dateKey)}</p>
                <p className="mt-1 text-base leading-relaxed">{entry.body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

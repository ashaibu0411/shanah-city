"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Entry = { id: string; body: string; dateKey: string; privacy: string; mine: boolean };

export function CouplesGratitude() {
  const [items, setItems] = useState<Entry[]>([]);
  const [body, setBody] = useState("");
  const [shared, setShared] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/couples/gratitude");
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
      if (!payload.action) setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="sticky top-0 z-30 flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-[var(--couples-page-padding)] py-3 text-white">
        <Link href="/couples/marriage" className="flex h-11 w-11 items-center justify-center text-2xl" aria-label="Back">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">Gratitude</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">
        <p className="text-base leading-relaxed text-[var(--couples-muted)]">
          A private journal. An entry stays with you unless you choose to share that one entry.
        </p>
        {error ? <p className="mt-3 text-sm">{error}</p> : null}
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void post({ body, privacy: shared ? "shared" : "personal" });
          }}
        >
          <textarea className="min-h-28 rounded-xl border border-[var(--couples-border)] bg-white px-3 py-2 text-base" value={body} onChange={(event) => setBody(event.target.value)} aria-label="What you are grateful for" required />
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} />
            Share this entry with my spouse
          </label>
          <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white disabled:opacity-50">
            Save
          </button>
        </form>
        <ul className="mt-6 space-y-3">
          {items.map((entry) => (
            <li key={entry.id} className="rounded-2xl bg-[var(--couples-surface)] p-4 ring-1 ring-[var(--couples-border)]">
              <p className="text-sm text-[var(--couples-muted)]">{entry.dateKey} {entry.privacy === "shared" ? "Shared" : "Private"}</p>
              <p className="mt-2 text-base leading-relaxed">{entry.body}</p>
              {entry.mine ? (
                <button type="button" className="mt-3 min-h-11 text-sm font-semibold text-[var(--couples-burgundy)]" disabled={busy} onClick={() => void post({ action: "delete", entryId: entry.id })}>
                  Delete
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DevotionReading } from "@/components/devotions/DevotionReading";

type LibraryItem = { id: string; title: string; scripture: string; mineRead: boolean; partnerRead: boolean };
type OpenItem = LibraryItem & {
  teaching: string;
  discussion: string[];
  prayer: string[];
  declaration: string;
  furtherStudy: string;
  activity: string;
};

export function CouplesMarriageLibrary() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [open, setOpen] = useState<OpenItem | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/couples/marriage-devotions")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not open the marriage library.");
        setItems(data.items ?? []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open the marriage library."));
  }, []);

  async function openItem(id: string) {
    const response = await fetch(`/api/couples/marriage-devotions?id=${encodeURIComponent(id)}`);
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Could not open that devotional.");
      return;
    }
    setOpen(data);
  }

  async function markRead(id: string) {
    const response = await fetch("/api/couples/marriage-devotions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contentId: id }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Could not save your reading.");
      return;
    }
    setOpen(data);
    setItems((current) => current.map((item) => (item.id === id ? { ...item, mineRead: true, partnerRead: data.partnerRead } : item)));
  }

  return (
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="sticky top-0 z-30 flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-[var(--couples-page-padding)] text-white couples-page-header">
        <Link href="/couples/marriage/devotionals" className="flex h-11 w-11 items-center justify-center text-2xl" aria-label="Back to devotionals">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">Marriage library</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">
        <p className="text-sm leading-relaxed text-[var(--couples-muted)]">
          Marriage devotionals stay separate from the church devotional feed. Each of you marks your own reading.
        </p>
        {error ? <p className="mt-3 text-sm">{error}</p> : null}
        {open ? (
          <article className="mt-4">
            <button type="button" className="min-h-11 text-sm font-semibold" onClick={() => setOpen(null)}>
              All devotionals
            </button>
            <h2 className="mt-2 text-xl font-semibold">{open.title}</h2>
            {open.scripture ? <p className="mt-2 text-sm font-semibold">{open.scripture}</p> : null}
            <DevotionReading text={open.teaching} className="mt-4" />
            {open.discussion.length > 0 ? (
              <section className="mt-6">
                <h3 className="text-base font-semibold">Discussion</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                  {open.discussion.map((line) => <li key={line}>{line}</li>)}
                </ul>
              </section>
            ) : null}
            {open.prayer.length > 0 ? (
              <section className="mt-6">
                <h3 className="text-base font-semibold">Prayer</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
                  {open.prayer.map((line) => <li key={line}>{line}</li>)}
                </ul>
              </section>
            ) : null}
            {open.declaration ? <p className="mt-6 text-sm leading-relaxed">{open.declaration}</p> : null}
            {open.furtherStudy ? <p className="mt-3 text-sm leading-relaxed">{open.furtherStudy}</p> : null}
            {open.activity ? <p className="mt-3 text-sm leading-relaxed">{open.activity}</p> : null}
            <p className="mt-4 text-sm text-[var(--couples-muted)]">
              {open.mineRead ? "You have read this." : "You have not marked this read."}
              {open.partnerRead ? " Your spouse has too." : ""}
            </p>
            <button type="button" disabled={open.mineRead} className="mt-3 min-h-11 rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white disabled:opacity-50" onClick={() => void markRead(open.id)}>
              Mark read
            </button>
          </article>
        ) : (
          <ul className="mt-4 space-y-2">
            {items.length === 0 ? <li className="text-sm">No marriage devotionals are published yet.</li> : null}
            {items.map((item) => (
              <li key={item.id}>
                <button type="button" className="min-h-11 w-full rounded-2xl bg-[var(--couples-surface)] px-4 py-3 text-left ring-1 ring-[var(--couples-border)]" onClick={() => void openItem(item.id)}>
                  <span className="block text-sm font-semibold">{item.title}</span>
                  <span className="mt-1 block text-xs text-[var(--couples-muted)]">
                    {item.scripture}
                    {item.mineRead ? " · read" : ""}
                    {item.partnerRead ? " · spouse read" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

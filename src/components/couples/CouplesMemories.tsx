"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type MemoryItem = {
  id: string;
  kind: string;
  title: string;
  caption: string;
  dateKey: string | null;
  location: string | null;
  favorite: boolean;
  reminderEnabled: boolean;
  updatedBy: string | null;
  media: { id: string; contentType: string }[];
};

type MemoryView = {
  retention: { whileLinked: string; afterUnlink: string };
  items: MemoryItem[];
};

export function CouplesMemories() {
  const [view, setView] = useState<MemoryView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [year, setYear] = useState("");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [dateKey, setDateKey] = useState("");
  const [location, setLocation] = useState("");
  const [entryKind, setEntryKind] = useState("memory");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    if (favoriteOnly) params.set("favorite", "1");
    if (year) params.set("year", year);
    const response = await fetch(`/api/couples/memories?${params.toString()}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not open memories.");
    setView(data);
  }, [favoriteOnly, kind, year]);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not open memories."));
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/couples/memories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      if (data.items) setView(data);
      else await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function upload(memoryId: string, file: File) {
    const dataUrl = await file.arrayBuffer().then((buffer) => {
      const bytes = new Uint8Array(buffer);
      let binary = "";
      bytes.forEach((value) => {
        binary += String.fromCharCode(value);
      });
      return btoa(binary);
    });
    await post({ action: "media", memoryId, contentType: file.type, dataBase64: dataUrl });
  }

  return (
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="sticky top-0 z-30 flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-[var(--couples-page-padding)] text-white couples-page-header">
        <Link href="/couples/marriage" className="flex h-11 w-11 items-center justify-center text-2xl" aria-label="Back">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">Memories</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">
        <p className="text-base leading-relaxed text-[var(--couples-muted)]">
          Photographs and dates stay between the two of you. Church administrators cannot open them.
        </p>
        {view ? (
          <p className="mt-3 text-sm leading-relaxed text-[var(--couples-muted)]">
            {view.retention.whileLinked} {view.retention.afterUnlink}
          </p>
        ) : null}
        {error ? <p className="mt-3 text-sm">{error}</p> : null}

        <form
          className="mt-5 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void post({ action: "create", title, caption, dateKey, location, kind: entryKind }).then(() => {
              setTitle("");
              setCaption("");
              setDateKey("");
              setLocation("");
            });
          }}
        >
          <label className="text-sm font-semibold">
            Title
            <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-white px-3 text-base" value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          <label className="text-sm font-semibold">
            Caption
            <textarea className="mt-1 min-h-24 w-full rounded-xl border border-[var(--couples-border)] bg-white px-3 py-2 text-base" value={caption} onChange={(event) => setCaption(event.target.value)} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Date
              <input type="date" className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-white px-3 text-base" value={dateKey} onChange={(event) => setDateKey(event.target.value)} />
            </label>
            <label className="text-sm font-semibold">
              Location
              <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-white px-3 text-base" value={location} onChange={(event) => setLocation(event.target.value)} />
            </label>
          </div>
          <label className="text-sm font-semibold">
            Kind
            <select className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-white px-3 text-base" value={entryKind} onChange={(event) => setEntryKind(event.target.value)}>
              <option value="memory">Memory</option>
              <option value="milestone">Milestone</option>
              <option value="anniversary">Anniversary</option>
            </select>
          </label>
          <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white disabled:opacity-50">
            Save memory
          </button>
        </form>

        <div className="mt-6 flex flex-wrap gap-2">
          <select className="min-h-11 rounded-full border border-[var(--couples-border)] bg-white px-3 text-sm" value={kind} onChange={(event) => setKind(event.target.value)} aria-label="Filter by kind">
            <option value="">All</option>
            <option value="memory">Memories</option>
            <option value="milestone">Milestones</option>
            <option value="anniversary">Anniversaries</option>
          </select>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={favoriteOnly} onChange={(event) => setFavoriteOnly(event.target.checked)} />
            Favorites
          </label>
          <input className="min-h-11 w-24 rounded-full border border-[var(--couples-border)] bg-white px-3 text-sm" placeholder="Year" aria-label="Filter by year" value={year} onChange={(event) => setYear(event.target.value)} />
          <button
            type="button"
            className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-[var(--couples-border)]"
            onClick={() => {
              void fetch("/api/couples/memories?export=1")
                .then((response) => response.json())
                .then((data) => {
                  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "marriage-memories.json";
                  link.click();
                  URL.revokeObjectURL(url);
                });
            }}
          >
            Export
          </button>
        </div>

        <ul className="mt-5 space-y-4">
          {view?.items.map((item) => (
            <li key={item.id} className="rounded-2xl bg-[var(--couples-surface)] p-4 ring-1 ring-[var(--couples-border)]">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">{item.kind}</p>
              <h2 className="mt-1 text-lg font-semibold">{item.title}</h2>
              {item.caption ? <p className="mt-2 text-base leading-relaxed">{item.caption}</p> : null}
              <p className="mt-2 text-sm text-[var(--couples-muted)]">
                {item.dateKey ? `Date ${item.dateKey}` : "No date added"}
                {item.location ? `. ${item.location}` : ""}
              </p>
              {item.updatedBy ? <p className="mt-1 text-sm text-[var(--couples-muted)]">A partner updated this.</p> : null}
              <div className="mt-3 grid gap-2">
                {item.media.map((photo) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={photo.id} src={`/api/couples/memories/media?id=${photo.id}`} alt="" className="max-h-72 w-full rounded-xl object-cover" />
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="min-h-11 rounded-full px-3 text-sm font-semibold ring-1 ring-[var(--couples-border)]" disabled={busy} onClick={() => void post({ action: "favorite", memoryId: item.id })}>
                  {item.favorite ? "Favorited" : "Favorite"}
                </button>
                <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-3 text-sm font-semibold ring-1 ring-[var(--couples-border)]">
                  Add photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void upload(item.id, file);
                    }}
                  />
                </label>
                {item.kind === "anniversary" && item.dateKey ? (
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={item.reminderEnabled}
                      onChange={(event) => void post({ action: "reminder", memoryId: item.id, enabled: event.target.checked })}
                    />
                    Remind me on this date
                  </label>
                ) : null}
                <button type="button" className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--couples-burgundy)]" disabled={busy} onClick={() => void post({ action: "delete", memoryId: item.id })}>
                  Delete
                </button>
              </div>
              <form
                className="mt-3 grid gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  void post({
                    action: "update",
                    memoryId: item.id,
                    title: String(form.get("title") ?? item.title),
                    caption: String(form.get("caption") ?? item.caption),
                    location: String(form.get("location") ?? ""),
                  });
                }}
              >
                <input name="title" defaultValue={item.title} aria-label="Correct the title" className="min-h-11 rounded-xl border border-[var(--couples-border)] bg-white px-3 text-base" />
                <textarea name="caption" defaultValue={item.caption} aria-label="Correct the caption" className="min-h-20 rounded-xl border border-[var(--couples-border)] bg-white px-3 py-2 text-base" />
                <input name="location" defaultValue={item.location ?? ""} aria-label="Correct the location" className="min-h-11 rounded-xl border border-[var(--couples-border)] bg-white px-3 text-base" />
                <button type="submit" className="min-h-11 rounded-full px-3 text-sm font-semibold ring-1 ring-[var(--couples-border)]" disabled={busy}>
                  Save a correction
                </button>
              </form>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { CouplesAcademyEditor } from "@/components/admin/CouplesAcademyEditor";
import { CouplesLoveStoriesModeration } from "@/components/admin/CouplesLoveStoriesModeration";
import { CouplesLoveStudioEditor } from "@/components/admin/CouplesLoveStudioEditor";
import { CouplesTriviaEditor } from "@/components/admin/CouplesTriviaEditor";
import { Button, Card } from "@/components/ui";

type EditorItem = {
  sourceKey: string;
  kind: string;
  category: string;
  formatId: string | null;
  title: string;
  prompt: string;
  status: string;
  publishAt: string | null;
  revision: number;
  origin: string;
};

type Counts = { total: number; byCategory: Record<string, number>; byStatus: Record<string, number> };

const inputClass = "min-h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm text-inherit";

type Props = {
  initialEditTrivia?: string | null;
};

export function CouplesContentPanel({ initialEditTrivia = null }: Props) {
  const [items, setItems] = useState<EditorItem[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<EditorItem | null>(null);
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [revisions, setRevisions] = useState<{ revision: number; status: string; prompt: string }[]>([]);
  const [importText, setImportText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (category) params.set("category", category);
    const response = await fetch(`/api/admin/couples-content?${params.toString()}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load the library.");
    setItems(data.items ?? []);
    setCounts(data.counts ?? null);
  }, [q, status, category]);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load the library."));
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/couples-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      if (data.duplicate) setNotice(data.message ?? "That prompt already exists.");
      else setNotice("Saved.");
      await load();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Couples content</h1>
      <p className="mt-2 text-sm leading-relaxed opacity-80">
        Edit the library, daily challenges, and marriage devotionals. This workspace does not show private answers, love notes, calendars, or intimate preferences.
      </p>
      {counts ? (
        <div className="mt-4 text-sm leading-relaxed">
          <p>{counts.total} items in the library.</p>
          <ul className="mt-2 space-y-1">
            {Object.entries(counts.byStatus).map(([key, value]) => (
              <li key={key}>
                {value} {key}
              </li>
            ))}
          </ul>
          <ul className="mt-3 space-y-1">
            {Object.entries(counts.byCategory).map(([key, value]) => (
              <li key={key}>
                {key}: {value}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? <p className="mt-3 text-sm">{error}</p> : null}
      {notice ? <p className="mt-3 text-sm">{notice}</p> : null}

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <input className={inputClass} value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search prompts" aria-label="Search prompts" />
        <select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          {["draft", "reviewed", "published", "archived", "restricted"].map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
        <select className={inputClass} value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {["fun", "know", "deep", "romance", "faith", "intimacy", "challenge", "date"].map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </div>

      <ul className="mt-4 space-y-2">
        {items.map((item) => (
          <li key={item.sourceKey}>
            <button
              type="button"
              className="min-h-11 w-full rounded-2xl px-4 py-3 text-left ring-1 ring-black/10"
              onClick={() => {
                setSelected(item);
                setPrompt(item.prompt);
                setTitle(item.title);
                setRevisions([]);
              }}
            >
              <span className="block text-sm font-semibold">{item.title || item.prompt.slice(0, 90)}</span>
              <span className="mt-1 block text-xs opacity-70">
                {item.status}, {item.category}, {item.kind}
                {item.origin === "library" ? ", built-in library" : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {selected ? (
        <Card className="mt-4 p-4">
          <p className="text-xs uppercase tracking-wide opacity-70">Preview</p>
          <p className="mt-2 text-sm leading-relaxed">{prompt}</p>
          <label className="mt-4 block text-sm font-semibold" htmlFor="content-title">Title</label>
          <input id="content-title" className={`${inputClass} mt-1`} value={title} onChange={(event) => setTitle(event.target.value)} />
          <label className="mt-3 block text-sm font-semibold" htmlFor="content-prompt">Prompt</label>
          <textarea id="content-prompt" className={`${inputClass} mt-1 min-h-28 py-2`} value={prompt} onChange={(event) => setPrompt(event.target.value)} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void post({ action: "update", sourceKey: selected.sourceKey, title, prompt, status: selected.status })}>
              Save revision
            </Button>
            {["draft", "reviewed", "published", "archived", "restricted"].map((next) => (
              <Button key={next} variant="secondary" disabled={busy} onClick={() => void post({ action: "update", sourceKey: selected.sourceKey, status: next })}>
                {next}
              </Button>
            ))}
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() =>
                void post({ action: "revisions", sourceKey: selected.sourceKey }).then((data) => {
                  setRevisions(data?.revisions ?? []);
                })
              }
            >
              History
            </Button>
          </div>
          {selected.kind === "devotional" ? (
            <form
              className="mt-4 grid gap-2 text-sm"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                void post({
                  action: "review",
                  sourceKey: selected.sourceKey,
                  scriptureOk: form.get("scriptureOk") === "on",
                  writingOk: form.get("writingOk") === "on",
                  prayerOk: form.get("prayerOk") === "on",
                  pastoralOk: form.get("pastoralOk") === "on",
                  notes: String(form.get("notes") ?? ""),
                });
              }}
            >
              <p className="font-semibold">Editorial review</p>
              <p>Publishing stays blocked until scripture, writing, prayer format, and pastoral approval are each checked. Drafts are not published by saving this list.</p>
              <label className="flex min-h-11 items-center gap-2"><input name="scriptureOk" type="checkbox" /> Scripture accuracy</label>
              <label className="flex min-h-11 items-center gap-2"><input name="writingOk" type="checkbox" /> Writing quality</label>
              <label className="flex min-h-11 items-center gap-2"><input name="prayerOk" type="checkbox" /> Prayer formatting</label>
              <label className="flex min-h-11 items-center gap-2"><input name="pastoralOk" type="checkbox" /> Pastoral approval</label>
              <textarea name="notes" className={`${inputClass} min-h-20 py-2`} placeholder="Review notes" aria-label="Review notes" />
              <Button type="submit" variant="secondary" disabled={busy}>Save review checklist</Button>
            </form>
          ) : null}
          {revisions.length > 0 ? (
            <ol className="mt-3 space-y-2 text-sm">
              {revisions.map((revision) => (
                <li key={revision.revision}>
                  Revision {revision.revision} · {revision.status}: {revision.prompt.slice(0, 140)}
                </li>
              ))}
            </ol>
          ) : null}
        </Card>
      ) : null}

      <Card className="mt-4 p-4">
        <h2 className="text-base font-semibold">New draft</h2>
        <form
          className="mt-3 grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void post({
              action: "create",
              title: String(form.get("title") ?? ""),
              prompt: String(form.get("prompt") ?? ""),
              category: String(form.get("category") ?? "fun"),
              kind: String(form.get("kind") ?? "card"),
              formatId: String(form.get("formatId") ?? ""),
              status: "draft",
            });
            event.currentTarget.reset();
          }}
        >
          <input name="title" className={inputClass} placeholder="Title" aria-label="New title" />
          <textarea name="prompt" className={`${inputClass} min-h-24 py-2`} placeholder="Prompt" aria-label="New prompt" required />
          <div className="grid gap-2 sm:grid-cols-3">
            <input name="category" className={inputClass} placeholder="Category" defaultValue="fun" aria-label="New category" />
            <input name="kind" className={inputClass} placeholder="Kind" defaultValue="card" aria-label="New kind" />
            <input name="formatId" className={inputClass} placeholder="Format id" aria-label="New format" />
          </div>
          <Button type="submit" disabled={busy}>Save draft</Button>
        </form>
      </Card>

      <Card className="mt-4 p-4">
        <h2 className="text-base font-semibold">Bulk import</h2>
        <p className="mt-1 text-sm opacity-80">Paste a JSON list. Every row is saved as a draft, and duplicates are skipped.</p>
        <textarea className={`${inputClass} mt-3 min-h-28 py-2`} value={importText} onChange={(event) => setImportText(event.target.value)} aria-label="Bulk import JSON" />
        <Button
          className="mt-3"
          variant="secondary"
          disabled={busy}
          onClick={() => {
            try {
              const rows = JSON.parse(importText) as unknown;
              void post({ action: "import", rows });
            } catch {
              setError("That import is not valid JSON.");
            }
          }}
        >
          Import drafts
        </Button>
      </Card>
      <CouplesTriviaEditor initialEditId={initialEditTrivia} />
      <CouplesAcademyEditor />
      <CouplesLoveStudioEditor />
      <CouplesLoveStoriesModeration />
    </div>
  );
}

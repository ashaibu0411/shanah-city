"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";

type Template = { slug: string; title: string; category: string; status: string; greeting: string; message: string; closing: string };

export function CouplesLoveStudioEditor() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [slug, setSlug] = useState("");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/admin/couples-content/love-studio")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load Love Studio.");
        setTemplates(body.templates ?? []);
        setSlug(body.templates?.[0]?.slug ?? "");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load Love Studio."));
  }, []);

  const current = templates.find((item) => item.slug === slug) ?? null;

  async function save(patch: Record<string, unknown>) {
    setError("");
    const response = await fetch("/api/admin/couples-content/love-studio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, ...patch }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error ?? "Could not save.");
      return;
    }
    setTemplates(body.templates ?? []);
    setNotice("Saved. Private cards, drafts, and recordings are not shown here.");
  }

  return (
    <Card className="mt-6 p-4">
      <h2 className="text-lg font-semibold">Love Studio cards</h2>
      <p className="mt-1 text-sm leading-relaxed opacity-80">
        Edit, publish, or archive card templates. This page cannot open private messages, photographs, voice recordings, or drafts.
      </p>
      {templates.length ? <p className="mt-2 text-sm">{templates.length} templates.</p> : null}
      {error ? <p className="mt-2 text-sm">{error}</p> : null}
      {notice ? <p className="mt-2 text-sm">{notice}</p> : null}
      <label className="mt-3 block text-sm">
        Template
        <select className="mt-1 min-h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm dark:border-white/15 dark:bg-transparent" value={slug} aria-label="Love Studio template" onChange={(event) => { setSlug(event.target.value); setMessage(templates.find((item) => item.slug === event.target.value)?.message ?? ""); }}>
          {templates.map((item) => (
            <option key={item.slug} value={item.slug}>{item.category}: {item.title} ({item.status})</option>
          ))}
        </select>
      </label>
      {current ? (
        <form className="mt-3 grid gap-2" onSubmit={(event) => { event.preventDefault(); void save({ message, title: current.title, greeting: current.greeting, closing: current.closing }); }}>
          <textarea className="min-h-28 w-full rounded-xl border border-black/10 px-3 py-2 text-sm dark:border-white/15 dark:bg-transparent" value={message || current.message} onChange={(event) => setMessage(event.target.value)} aria-label="Template message" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Save</Button>
            <Button type="button" variant="secondary" onClick={() => void save({ status: "published" })}>Publish</Button>
            <Button type="button" variant="secondary" onClick={() => void save({ status: "archived" })}>Archive</Button>
            <Button type="button" variant="secondary" onClick={() => setNotice("")}>Cancel</Button>
          </div>
        </form>
      ) : null}
    </Card>
  );
}

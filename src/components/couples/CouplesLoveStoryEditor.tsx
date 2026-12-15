"use client";

import { useEffect, useState } from "react";
import { CouplesLoadingSkeleton } from "@/components/couples/design-system";

type Draft = {
  tagline: string;
  introduction: string;
  weddingDate: string;
  shareDuration: boolean;
  shareMonthDay: boolean;
  sections: { id: string; title: string; body: string }[];
  scriptureRef: string;
  scriptureText: string;
  wisdom: string;
  coverMediaId: string | null;
  milestones: { id: string; kind: string; title: string; occurredOn: string; body: string; visible: boolean }[];
  mediaIds: string[];
};

type Editor = {
  status: string;
  version: number;
  draft: Draft;
  mineApproved: boolean;
  partnerApproved: boolean;
  albums: string[];
  suggestedSections: string[];
  media: { id: string; album: string; caption: string; alt: string; takenOn: string | null; sortOrder: number }[];
};

async function fileToJpeg(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the photograph.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
  if (!blob) throw new Error("Could not prepare the photograph.");
  const buffer = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function CouplesLoveStoryEditor() {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [album, setAlbum] = useState("Favorite Moments");
  const [keyboardInset, setKeyboardInset] = useState(0);

  useEffect(() => {
    void fetch("/api/couples/stories?editor=1", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not open the editor.");
        setEditor(body);
        if (body.albums?.[0]) setAlbum(body.albums[0]);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open the editor."));
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  async function post(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/couples/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save.");
      if (body.draft) setEditor(body);
      setNotice("Saved on your couple profile.");
      return body;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Your draft is still here.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function patch(partial: Partial<Draft>) {
    setEditor((current) => (current ? { ...current, draft: { ...current.draft, ...partial } } : current));
  }

  if (!editor && !error) return <div className="px-4 py-8"><CouplesLoadingSkeleton rows={4} /></div>;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[var(--couples-background)]" role="dialog" aria-modal="true" aria-label="Love story editor">
      <header className="flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-2 py-2 text-white" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <a href="/couples/community/stories" className="flex min-h-11 items-center px-2 text-sm font-semibold">Back</a>
        <p className="min-w-0 flex-1 truncate text-center font-[family-name:var(--font-couples-display)]">Our profile</p>
        <a href="/couples/marriage" className="flex min-h-11 items-center px-2 text-sm font-semibold">Cancel</a>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {error ? <p className="mb-3 text-sm">{error}</p> : null}
        {notice ? <p className="mb-3 text-sm">{notice}</p> : null}
        {editor ? (
          <>
            <p className="text-sm text-[var(--couples-muted)]">
              {editor.status === "published"
                ? "Published for Power Couples. A later edit stays private until you both approve it."
                : editor.status === "awaiting"
                  ? `${editor.mineApproved ? "You approved this version." : "You have not approved this version."} ${editor.partnerApproved ? "Your spouse has approved it." : "Waiting for your spouse."}`
                  : editor.status === "withdrawn"
                    ? "Hidden from the community. Publish again only after you both approve a new version."
                    : "Private draft. Nothing is visible to other couples until you both approve it."}
            </p>
            <label className="mt-4 block text-sm">Tagline
              <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" value={editor.draft.tagline} onChange={(event) => patch({ tagline: event.target.value })} aria-label="Tagline" />
            </label>
            <label className="mt-3 block text-sm">Introduction
              <textarea className="mt-1 min-h-24 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2 text-base" value={editor.draft.introduction} onChange={(event) => patch({ introduction: event.target.value })} aria-label="Introduction" />
            </label>
            <label className="mt-3 block text-sm">Wedding date, if you want to share one
              <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" type="date" value={editor.draft.weddingDate} onChange={(event) => patch({ weddingDate: event.target.value })} aria-label="Wedding date" />
            </label>
            <label className="mt-3 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={editor.draft.shareMonthDay} onChange={(event) => patch({ shareMonthDay: event.target.checked })} /> Share the month and day</label>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={editor.draft.shareDuration} onChange={(event) => patch({ shareDuration: event.target.checked })} /> Share how long we have been married</label>
            <label className="mt-3 block text-sm">Scripture reference
              <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" value={editor.draft.scriptureRef} onChange={(event) => patch({ scriptureRef: event.target.value })} aria-label="Scripture reference" />
            </label>
            <label className="mt-3 block text-sm">Scripture text
              <textarea className="mt-1 min-h-20 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2 text-base" value={editor.draft.scriptureText} onChange={(event) => patch({ scriptureText: event.target.value })} aria-label="Scripture text" />
            </label>
            <label className="mt-3 block text-sm">Marriage wisdom
              <textarea className="mt-1 min-h-20 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2 text-base" value={editor.draft.wisdom} onChange={(event) => patch({ wisdom: event.target.value })} aria-label="Marriage wisdom" />
            </label>
            <div className="mt-4">
              <p className="text-sm font-semibold">Sections</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {editor.suggestedSections.map((title) => (
                  <button key={title} type="button" className="min-h-11 rounded-full border border-[var(--couples-border)] px-3 text-sm" onClick={() => patch({ sections: [...editor.draft.sections, { id: `${Date.now()}`, title, body: "" }] })}>{title}</button>
                ))}
                <button type="button" className="min-h-11 rounded-full border border-[var(--couples-border)] px-3 text-sm" onClick={() => patch({ sections: [...editor.draft.sections, { id: `${Date.now()}`, title: "Our chapter", body: "" }] })}>Custom section</button>
              </div>
              {editor.draft.sections.map((section, index) => (
                <div key={section.id} className="mt-3">
                  <input className="min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" value={section.title} aria-label="Section title" onChange={(event) => {
                    const sections = editor.draft.sections.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item);
                    patch({ sections });
                  }} />
                  <textarea className="mt-2 min-h-24 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2 text-base" value={section.body} aria-label="Section text" onChange={(event) => {
                    const sections = editor.draft.sections.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item);
                    patch({ sections });
                  }} />
                </div>
              ))}
            </div>
            <div className="mt-4">
              <p className="text-sm font-semibold">Milestones</p>
              <button type="button" className="mt-2 min-h-11 text-sm font-semibold" onClick={() => patch({ milestones: [...editor.draft.milestones, { id: `${Date.now()}`, kind: "custom", title: "", occurredOn: "", body: "", visible: true }] })}>Add a milestone</button>
              {editor.draft.milestones.map((item, index) => (
                <div key={item.id} className="mt-3 grid gap-2">
                  <input className="min-h-11 rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" placeholder="Title" aria-label="Milestone title" value={item.title} onChange={(event) => {
                    const milestones = editor.draft.milestones.map((entry, entryIndex) => entryIndex === index ? { ...entry, title: event.target.value } : entry);
                    patch({ milestones });
                  }} />
                  <input className="min-h-11 rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" type="date" aria-label="Milestone date" value={item.occurredOn} onChange={(event) => {
                    const milestones = editor.draft.milestones.map((entry, entryIndex) => entryIndex === index ? { ...entry, occurredOn: event.target.value } : entry);
                    patch({ milestones });
                  }} />
                  <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={item.visible} onChange={(event) => {
                    const milestones = editor.draft.milestones.map((entry, entryIndex) => entryIndex === index ? { ...entry, visible: event.target.checked } : entry);
                    patch({ milestones });
                  }} /> Visible to the community</label>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <p className="text-sm font-semibold">Photographs</p>
              <p className="mt-1 text-sm text-[var(--couples-muted)]">Private Love Studio photographs are not added here. Choose each picture yourself.</p>
              <label className="mt-2 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> I have permission to share the people in this photograph.</label>
              <label className="mt-2 block text-sm">Album
                <select className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" value={album} onChange={(event) => setAlbum(event.target.value)} aria-label="Album">
                  {editor.albums.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <input className="mt-2 block w-full text-sm" type="file" accept="image/*" aria-label="Add a community photograph" onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                void fileToJpeg(file).then((dataBase64) => post({ action: "media", album, caption: "", alt: "Photograph from our marriage", takenOn: "", dataBase64, peopleConsent: consent }));
              }} />
              <ul className="mt-3 space-y-2">
                {editor.media.map((item, index) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span>{item.album}{item.caption ? ` · ${item.caption}` : ""}</span>
                    <button type="button" className="min-h-11 px-2" onClick={() => void post({ action: "media-update", mediaId: item.id, cover: true })}>Cover</button>
                    <button type="button" className="min-h-11 px-2" disabled={index === 0} onClick={() => void post({ action: "media-update", mediaId: item.id, sortOrder: index - 1 })}>Earlier</button>
                    <button type="button" className="min-h-11 px-2" onClick={() => void post({ action: "media-update", mediaId: item.id, remove: true })}>Remove</button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6">
              <p className="text-sm font-semibold">Anniversary recognition</p>
              <p className="mt-1 text-sm text-[var(--couples-muted)]">This uses the wedding date already on your couple profile. Both of you must opt in. The year stays private unless you both share it.</p>
              <button type="button" className="mt-2 min-h-11 text-sm font-semibold" onClick={() => void post({ action: "anniversary", shareMonthDay: true, shareYear: false, shareDuration: false })}>Share our month and day</button>
            </div>
          </>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-[var(--couples-border)] bg-[var(--couples-surface)] px-4 pt-3" style={{ paddingBottom: `max(0.75rem, env(safe-area-inset-bottom), ${keyboardInset}px)` }}>
        <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] text-sm font-semibold" disabled={busy || !editor} onClick={() => editor && void post({ action: "save", draft: editor.draft })}>Save draft</button>
        <button type="button" className="min-h-11 rounded-xl bg-[var(--couples-midnight)] text-sm font-semibold text-white" disabled={busy} onClick={() => void post({ action: "submit" })}>Submit for spouse</button>
        <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] text-sm font-semibold" disabled={busy} onClick={() => void post({ action: "approve" })}>Approve</button>
        <button type="button" className="min-h-11 rounded-xl text-sm font-semibold" disabled={busy || editor?.status === "draft"} onClick={() => void post({ action: "unpublish" })}>Unpublish</button>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LOVE_STUDIO_CATEGORIES } from "@/lib/couple-love-studio-library";
import type { LoveStudioDesign } from "@/lib/couple-love-studio-server";
import { LoveStudioCard } from "@/components/couples/LoveStudioCard";

type Template = Partial<LoveStudioDesign> & { slug?: string; title?: string; category: string; greeting: string; message: string; layout: LoveStudioDesign["layout"]; motif: LoveStudioDesign["motif"]; paper: string; ink: string; accent: string; closing: string };
type Draft = { id: string; templateSlug: string; design: LoveStudioDesign; updatedAt: string };
type Sent = { noteId: string; design: LoveStudioDesign; fromMe: boolean; scheduled: boolean; createdAt: string };

const PAPERS = ["#fff8f4", "#682d42", "#f3e6d4"];
const INKS = ["#2a1a20", "#fff8f4", "#682d42"];
const ACCENTS = ["#682d42", "#c98d9d", "#8a6a45", "#d6b78a"];

function mediaUrl(id: string | null) {
  return id ? `/api/couples/love-studio/media?id=${encodeURIComponent(id)}` : null;
}

export function CouplesLoveStudio() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [sent, setSent] = useState<Sent[]>([]);
  const [category, setCategory] = useState("romantic");
  const [error, setError] = useState("");
  const [design, setDesign] = useState<LoveStudioDesign | null>(null);
  const [draftId, setDraftId] = useState("");
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordNote, setRecordNote] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);

  const load = useCallback(async () => {
    const response = await fetch("/api/couples/love-studio");
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Could not open Love Studio.");
    setTemplates(body.templates ?? []);
    setFavorites(body.favorites ?? []);
    setDrafts(body.drafts ?? []);
    setSent(body.sent ?? []);
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not open Love Studio."));
  }, [load]);

  useEffect(() => {
    if (!design) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      setKeyboardInset(0);
    };
  }, [design]);

  function openTemplate(template: Template, existing?: Draft) {
    setDesign(existing?.design ?? {
      templateSlug: template.templateSlug || template.slug || "",
      layout: template.layout,
      motif: template.motif,
      paper: template.paper,
      ink: template.ink,
      accent: template.accent,
      font: template.font || "display",
      greeting: template.greeting,
      message: template.message,
      scriptureRef: template.scriptureRef || "",
      scriptureText: template.scriptureText || "",
      closing: template.closing,
      recipientName: template.recipientName || "",
      caption: template.caption || "",
      photoMediaId: template.photoMediaId ?? null,
      voiceMediaId: template.voiceMediaId ?? null,
    });
    setTitle(template.title || "");
    setDraftId(existing?.id ?? "");
    setNotice("");
    setError("");
  }

  async function post(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/couples/love-studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save.");
      if (body.templates) {
        setTemplates(body.templates);
        setFavorites(body.favorites ?? []);
        setDrafts(body.drafts ?? []);
        setSent(body.sent ?? []);
      }
      return body as Record<string, unknown>;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Your card is still here.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(file: File | null) {
    if (!file || !design) return;
    const image = await fileToJpeg(file);
    const saved = await post({ action: "media", kind: "photo", contentType: "image/jpeg", dataBase64: image });
    if (saved && typeof saved.id === "string") setDesign({ ...design, photoMediaId: saved.id });
  }

  async function startRecording() {
    setRecordNote("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecordNote("This phone cannot record here. You can still send the card.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const media = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunks.current = [];
      media.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };
      media.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks.current, { type: media.mimeType || "audio/webm" });
        const durationMs = Date.now() - started.current;
        const reader = new FileReader();
        reader.onload = () => {
          const dataBase64 = String(reader.result ?? "");
          void post({ action: "media", kind: "voice", contentType: blob.type || "audio/webm", dataBase64, durationMs }).then((saved) => {
            const mediaId = saved && typeof saved.id === "string" ? saved.id : "";
            if (mediaId) setDesign((current) => (current ? { ...current, voiceMediaId: mediaId } : current));
          });
        };
        reader.readAsDataURL(blob);
      };
      recorder.current = media;
      started.current = Date.now();
      media.start();
      setRecording(true);
      window.setTimeout(() => {
        if (recorder.current?.state === "recording") recorder.current.stop();
        setRecording(false);
      }, 45_000);
    } catch {
      setRecordNote("Microphone permission was not granted. You can still send the card.");
    }
  }

  const shown = templates.filter((item) => {
    const slug = item.slug || item.templateSlug || "";
    return category === "favorites" ? favorites.includes(slug) : item.category === category;
  });

  if (design) {
    return (
      <div className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[var(--couples-background)]" role="dialog" aria-modal="true" aria-label="Love Studio card">
        <header className="flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-2 py-2 text-white" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
          <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-semibold" onClick={() => setDesign(null)}>Back</button>
          <p className="min-w-0 flex-1 truncate text-center font-[family-name:var(--font-couples-display)] text-base">Love Studio</p>
          <button type="button" className="min-h-11 shrink-0 px-2 text-sm font-semibold" onClick={() => setDesign(null)}>Cancel</button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <LoveStudioCard design={design} photoUrl={mediaUrl(design.photoMediaId)} voiceUrl={mediaUrl(design.voiceMediaId)} />
          <label className="mt-4 block text-sm">
            Their name
            <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" value={design.recipientName} onChange={(event) => setDesign({ ...design, recipientName: event.target.value })} aria-label="Spouse name" />
          </label>
          <label className="mt-3 block text-sm">
            Message
            <textarea className="mt-1 min-h-32 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2 text-base" value={design.message} onChange={(event) => setDesign({ ...design, message: event.target.value })} aria-label="Card message" />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] px-3 text-sm" onClick={() => setDesign({ ...design, font: design.font === "display" ? "plain" : "display" })}>
              {design.font === "display" ? "Use plain type" : "Use display type"}
            </button>
            {PAPERS.map((paper) => (
              <button key={paper} type="button" aria-label={`Paper ${paper}`} className="h-11 w-11 rounded-full border border-[var(--couples-border)]" style={{ background: paper }} onClick={() => setDesign({ ...design, paper })} />
            ))}
            {INKS.map((ink) => (
              <button key={ink} type="button" aria-label={`Ink ${ink}`} className="h-11 w-11 rounded-full border border-[var(--couples-border)]" style={{ background: ink }} onClick={() => setDesign({ ...design, ink })} />
            ))}
            {ACCENTS.map((accent) => (
              <button key={accent} type="button" aria-label={`Accent ${accent}`} className="h-11 w-11 rounded-full border border-[var(--couples-border)]" style={{ background: accent }} onClick={() => setDesign({ ...design, accent })} />
            ))}
          </div>
          <label className="mt-3 block text-sm">
            Photograph caption
            <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" value={design.caption} onChange={(event) => setDesign({ ...design, caption: event.target.value })} aria-label="Photograph caption" />
          </label>
          <label className="mt-3 block text-sm">
            Photograph
            <input className="mt-1 block w-full text-sm" type="file" accept="image/*" capture="environment" aria-label="Add a photograph" onChange={(event) => void onPhoto(event.target.files?.[0] ?? null)} />
          </label>
          {design.photoMediaId ? (
            <button type="button" className="mt-2 min-h-11 text-sm" onClick={() => { void post({ action: "remove-media", mediaId: design.photoMediaId }); setDesign({ ...design, photoMediaId: null }); }}>Remove photograph</button>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-xl bg-[var(--couples-midnight)] px-3 text-sm font-semibold text-white" onClick={() => void startRecording()}>Record</button>
            <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] px-3 text-sm" onClick={() => { if (recorder.current && "pause" in recorder.current && recorder.current.state === "recording") recorder.current.pause(); }}>Pause</button>
            <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] px-3 text-sm" onClick={() => { recorder.current?.stop(); setRecording(false); }}>Stop</button>
            {design.voiceMediaId ? (
              <button type="button" className="min-h-11 text-sm" onClick={() => { void post({ action: "remove-media", mediaId: design.voiceMediaId }); setDesign({ ...design, voiceMediaId: null }); }}>Delete recording</button>
            ) : null}
          </div>
          {recording ? <p className="mt-2 text-sm">Recording. It stops at 45 seconds.</p> : null}
          {recordNote ? <p className="mt-2 text-sm">{recordNote}</p> : null}
          <label className="mt-3 block text-sm">
            Schedule
            <input className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3" type="datetime-local" value={schedule} onChange={(event) => setSchedule(event.target.value)} aria-label="Schedule delivery" />
          </label>
          {error ? <p className="mt-3 text-sm">{error}</p> : null}
          {notice ? <p className="mt-3 text-sm">{notice}</p> : null}
        </div>
        <div className="flex gap-2 border-t border-[var(--couples-border)] bg-[var(--couples-surface)] px-4 pt-3" style={{ paddingBottom: `max(0.75rem, env(safe-area-inset-bottom), ${keyboardInset}px)` }}>
          <button type="button" className="min-h-11 flex-1 rounded-xl border border-[var(--couples-border)] text-sm font-semibold" disabled={busy} onClick={() => void post({ action: "draft", draftId, ...design }).then((saved) => {
              if (!saved) return;
              if (typeof saved.draftId === "string") setDraftId(saved.draftId);
              setNotice("Draft saved on this phone's account.");
            })}>Save draft</button>
          <button
            type="button"
            className="min-h-11 flex-1 rounded-xl bg-[var(--couples-midnight)] text-sm font-semibold text-white"
            disabled={busy}
            onClick={() => void post({ action: "send", draftId, ...design, scheduledFor: schedule ? new Date(schedule).toISOString() : "" }).then((saved) => {
              if (!saved) return;
              setNotice(saved.scheduled ? "Scheduled. Your spouse is notified only when it is delivered." : "Sent.");
              setDesign(null);
            })}
          >
            {schedule ? "Schedule" : "Send"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="sticky top-0 z-30 flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-[var(--couples-page-padding)] text-white couples-page-header">
        <Link href="/couples/marriage/love-notes" className="flex h-11 min-w-11 items-center justify-center text-2xl" aria-label="Back">‹</Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">Love Studio</h1>
        <Link href="/couples/marriage/love-notes" className="flex h-11 min-w-11 items-center justify-center text-sm" aria-label="Close">Close</Link>
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">
        <p className="text-base leading-relaxed text-[var(--couples-muted)]">Cards, letters, voice, and photographs for your spouse. A draft stays with you until you send it.</p>
        {error ? <p className="mt-3 text-sm">{error}</p> : null}
        <div className="mt-4 flex gap-2 overflow-x-auto">
          <button type="button" className="min-h-11 shrink-0 rounded-full border border-[var(--couples-border)] px-3 text-sm" onClick={() => setCategory("favorites")}>Favorites</button>
          {LOVE_STUDIO_CATEGORIES.map((item) => (
            <button key={item.id} type="button" className="min-h-11 shrink-0 rounded-full border border-[var(--couples-border)] px-3 text-sm" onClick={() => setCategory(item.id)} aria-pressed={category === item.id}>{item.label}</button>
          ))}
        </div>
        {drafts.length > 0 ? (
          <section className="mt-5">
            <h2 className="text-base font-semibold">Drafts</h2>
            <ul className="mt-2 grid gap-2">
              {drafts.map((draft) => (
                <li key={draft.id}>
                  <button type="button" className="min-h-11 w-full rounded-xl border border-[var(--couples-border)] px-3 text-left text-sm" onClick={() => openTemplate({ ...draft.design, title: "Draft", category: "" }, draft)}>
                    {draft.design.greeting}: {draft.design.message.slice(0, 80)}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <ul className="mt-5 grid gap-4">
          {shown.map((template) => {
            const slug = template.slug || template.templateSlug || "";
            return (
            <li key={slug}>
              <button type="button" className="block w-full text-left" onClick={() => openTemplate({ ...template, templateSlug: slug, font: "display", recipientName: "", photoMediaId: null, voiceMediaId: null })}>
                <LoveStudioCard design={{ ...template, templateSlug: slug, font: "display", recipientName: "", photoMediaId: null, voiceMediaId: null, scriptureRef: template.scriptureRef || "", scriptureText: template.scriptureText || "", caption: template.caption || "" }} />
              </button>
              <button type="button" className="mt-2 min-h-11 text-sm" onClick={() => void post({ action: "favorite", templateSlug: slug })}>
                {favorites.includes(slug) ? "Saved template" : "Save template"}
              </button>
            </li>
            );
          })}
        </ul>
        {sent.length > 0 ? (
          <section className="mt-6">
            <h2 className="text-base font-semibold">Sent and received</h2>
            <ul className="mt-2 grid gap-3">
              {sent.map((item) => (
                <li key={item.noteId}>
                  <LoveStudioCard design={item.design} photoUrl={mediaUrl(item.scheduled && !item.fromMe ? null : item.design.photoMediaId)} voiceUrl={mediaUrl(item.scheduled && !item.fromMe ? null : item.design.voiceMediaId)} />
                  <p className="mt-1 text-sm text-[var(--couples-muted)]">{item.fromMe ? "You" : "Your spouse"}{item.scheduled ? " · Scheduled" : ""}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}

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
  const data = await blob.arrayBuffer();
  const bytes = new Uint8Array(data);
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { COUPLES_PORTRAIT_PLACEHOLDER } from "@/components/couples/couples-hub-premium";
import type { PortraitDisplayMode } from "@/lib/couple-shared-portrait-server";

type Frame = {
  focalX: number;
  focalY: number;
  zoom: number;
  displayMode: PortraitDisplayMode;
  updatedAt: string;
};

const FIT_FRAME: Frame = { focalX: 50, focalY: 50, zoom: 1, displayMode: "fit", updatedAt: "" };

export function portraitFrameStyle(frame: Pick<Frame, "focalX" | "focalY" | "zoom" | "displayMode">): CSSProperties {
  if (frame.displayMode === "fit") {
    return { objectFit: "contain", objectPosition: "center center", transform: "none" };
  }
  const zoom = frame.displayMode === "custom" ? Math.min(3, Math.max(1, frame.zoom)) : 1;
  return {
    objectFit: "cover",
    objectPosition: `${frame.focalX}% ${frame.focalY}%`,
    transform: zoom > 1 ? `scale(${zoom})` : "none",
    transformOrigin: `${frame.focalX}% ${frame.focalY}%`,
  };
}

function frameFromResponse(data: Partial<Frame>): Frame {
  const mode = data.displayMode === "fill" || data.displayMode === "custom" ? data.displayMode : "fit";
  return {
    focalX: Number.isFinite(Number(data.focalX)) ? Number(data.focalX) : 50,
    focalY: Number.isFinite(Number(data.focalY)) ? Number(data.focalY) : 50,
    zoom: Number.isFinite(Number(data.zoom)) ? Number(data.zoom) : 1,
    displayMode: mode,
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
  };
}

export function CouplesSharedPortrait() {
  const [src, setSrc] = useState<string | null>(null);
  const [saved, setSaved] = useState<Frame>(FIT_FRAME);
  const [draft, setDraft] = useState<Frame>(FIT_FRAME);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);

  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    void (async () => {
      try {
        const meta = await fetch("/api/couples/portrait?meta=1", { cache: "no-store" });
        if (cancelled) return;
        if (meta.status === 404) {
          setSrc(null);
          setSaved(FIT_FRAME);
          return;
        }
        const data = await meta.json().catch(() => null);
        if (!meta.ok || !data) {
          setError("Your photograph could not be loaded.");
          return;
        }
        const frame = frameFromResponse(data);
        setSaved(frame);
        setDraft(frame);
        const image = await fetch(`/api/couples/portrait?v=${encodeURIComponent(frame.updatedAt)}`, { cache: "no-store" });
        if (cancelled) return;
        if (!image.ok) {
          setError("Your photograph could not be loaded.");
          return;
        }
        objectUrl = URL.createObjectURL(await image.blob());
        setSrc(objectUrl);
      } catch {
        if (!cancelled) setError("Your photograph could not be loaded.");
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [saved.updatedAt]);

  useEffect(() => {
    if (!editing) return;
    document.body.setAttribute("data-couples-composer", "true");
    return () => document.body.removeAttribute("data-couples-composer");
  }, [editing]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/couples/portrait", { method: "POST", body });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Upload failed.");
      return;
    }
    const frame = frameFromResponse(data);
    setSaved(frame);
    setDraft(frame);
    setSrc(URL.createObjectURL(file));
    setMenuOpen(false);
    setEditing(true);
  }

  async function savePosition() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const response = await fetch("/api/couples/portrait", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        focalX: draft.focalX,
        focalY: draft.focalY,
        zoom: draft.zoom,
        displayMode: draft.displayMode,
      }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok || data.ok !== true) {
      setError(typeof data.error === "string" ? data.error : "The position was not saved.");
      return;
    }
    const frame = frameFromResponse(data);
    setSaved(frame);
    setDraft(frame);
    setNotice("Position saved.");
    setEditing(false);
  }

  async function remove() {
    if (!window.confirm("Remove this shared photograph? The file is deleted for both of you. This does not change your profile pictures.")) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const response = await fetch("/api/couples/portrait", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete" }),
    });
    setBusy(false);
    if (!response.ok) {
      setError("Could not remove the photograph.");
      return;
    }
    setSrc(null);
    setSaved(FIT_FRAME);
    setDraft(FIT_FRAME);
    setMenuOpen(false);
    setEditing(false);
  }

  function moveBy(dx: number, dy: number, width: number, height: number) {
    if (draft.displayMode === "fit") return;
    const scale = draft.displayMode === "custom" ? draft.zoom : 1;
    setDraft((current) => ({
      ...current,
      displayMode: "custom",
      zoom: scale,
      focalX: Math.min(100, Math.max(0, current.focalX - (dx / Math.max(width, 1)) * 80 / scale)),
      focalY: Math.min(100, Math.max(0, current.focalY - (dy / Math.max(height, 1)) * 80 / scale)),
    }));
  }

  const shown = src ?? COUPLES_PORTRAIT_PLACEHOLDER;
  const live = editing ? draft : saved;

  return (
    <section className="mt-4" aria-label="Our couple photograph">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[1.25rem] bg-[var(--couples-midnight)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={shown}
          alt={src ? "Photograph shared by this couple" : "A candlelit table waiting for your photograph"}
          className="h-full w-full"
          style={src ? portraitFrameStyle(live) : { objectFit: "cover", objectPosition: "center" }}
        />
      </div>
      {notice ? <p className="mt-2 text-sm text-[var(--couples-text)]">{notice}</p> : null}
      {error ? <p className="mt-2 text-sm text-red-800">{error}</p> : null}
      <div className="relative mt-2">
        {src ? (
          <>
            <button type="button" className="min-h-11 rounded-xl px-1 text-sm font-semibold text-[var(--couples-mocha)]" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
              Photo
            </button>
            {menuOpen ? (
              <div className="absolute left-0 z-20 mt-1 w-52 rounded-xl bg-[var(--couples-surface)] p-1 shadow-[var(--couples-shadow-card)] ring-1 ring-[var(--couples-border)]">
                <label className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm font-semibold">
                  Change photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    void upload(file);
                  }} />
                </label>
                <button type="button" className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-semibold" onClick={() => { setDraft(saved); setMenuOpen(false); setEditing(true); setNotice(null); }}>
                  Reposition
                </button>
                <button type="button" className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-[var(--couples-muted)]" disabled={busy} onClick={() => void remove()}>
                  Remove photo
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-[var(--couples-mocha)] px-4 text-sm font-semibold text-white">
            Upload our couple photo
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void upload(file);
            }} />
          </label>
        )}
      </div>
      {editing && src ? (
        <div className="fixed inset-0 z-[70] flex flex-col bg-[var(--couples-background)]" role="dialog" aria-label="Reposition photograph">
          <header className="couples-page-header flex items-center justify-between text-white">
            <button type="button" className="min-h-11 min-w-11 px-3 text-sm font-semibold" onClick={() => { setDraft(saved); setEditing(false); }}>Cancel</button>
            <h2 className="text-base font-semibold">Position</h2>
            <button type="button" className="min-h-11 min-w-11 px-3 text-sm font-semibold" disabled={busy} onClick={() => void savePosition()}>Save Position</button>
          </header>
          <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-4">
            <div
              className="relative aspect-[16/9] w-full touch-none overflow-hidden rounded-[1.25rem] bg-[var(--couples-midnight)]"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                if (pointers.current.size === 2) {
                  const [a, b] = [...pointers.current.values()];
                  pinch.current = Math.hypot(a.x - b.x, a.y - b.y);
                }
              }}
              onPointerMove={(event) => {
                const previous = pointers.current.get(event.pointerId);
                if (!previous) return;
                pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
                if (pointers.current.size >= 2 && pinch.current) {
                  const [a, b] = [...pointers.current.values()];
                  const distance = Math.hypot(a.x - b.x, a.y - b.y);
                  const ratio = distance / pinch.current;
                  pinch.current = distance;
                  setDraft((current) => ({
                    ...current,
                    displayMode: "custom",
                    zoom: Math.min(3, Math.max(1, Math.round(current.zoom * ratio * 100) / 100)),
                  }));
                  return;
                }
                const rect = event.currentTarget.getBoundingClientRect();
                moveBy(event.clientX - previous.x, event.clientY - previous.y, rect.width, rect.height);
              }}
              onPointerUp={(event) => {
                pointers.current.delete(event.pointerId);
                pinch.current = null;
              }}
              onPointerCancel={(event) => {
                pointers.current.delete(event.pointerId);
                pinch.current = null;
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full" style={portraitFrameStyle(draft)} />
            </div>
            <p className="mt-3 text-sm text-[var(--couples-muted)]">Drag to move the photograph. Pinch to zoom. This frame matches Our Marriage.</p>
            <label className="mt-3 block text-sm">
              Zoom
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={draft.displayMode === "custom" ? draft.zoom : 1}
                className="mt-1 w-full accent-[#682D42]"
                onChange={(event) => setDraft((current) => ({ ...current, displayMode: "custom", zoom: Number(event.target.value) }))}
              />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] text-sm font-semibold" onClick={() => setDraft((current) => ({ ...current, displayMode: "fit", zoom: 1 }))}>Fit entire photo</button>
              <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] text-sm font-semibold" onClick={() => setDraft((current) => ({ ...current, displayMode: "fill", zoom: 1 }))}>Fill frame</button>
              <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] text-sm font-semibold" onClick={() => setDraft((current) => ({ ...current, focalX: 50, focalY: 50, zoom: 1 }))}>Reset position</button>
              <p className="flex min-h-11 items-center text-sm text-[var(--couples-muted)]">{draft.displayMode === "fit" ? "Fit entire photo" : draft.displayMode === "fill" ? "Fill frame" : "Custom position"}</p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

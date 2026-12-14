"use client";

import { useEffect, useState } from "react";
import { COUPLES_PORTRAIT_PLACEHOLDER } from "@/components/couples/couples-hub-premium";

export function CouplesSharedPortrait() {
  const [src, setSrc] = useState<string | null>(null);
  const [focal, setFocal] = useState({ x: 50, y: 40 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adjusting, setAdjusting] = useState(false);

  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    void fetch("/api/couples/portrait", { cache: "no-store" })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 404) {
          setSrc(null);
          return;
        }
        if (!response.ok) {
          setError("Your photograph could not be loaded.");
          return;
        }
        const header = response.headers.get("X-Portrait-Focal") ?? "50 40";
        const [x, y] = header.split(" ").map(Number);
        setFocal({
          x: Number.isFinite(x) ? x : 50,
          y: Number.isFinite(y) ? y : 40,
        });
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setError("Your photograph could not be loaded.");
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.set("file", file);
    body.set("focalX", String(focal.x));
    body.set("focalY", String(focal.y));
    const response = await fetch("/api/couples/portrait", { method: "POST", body });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Upload failed.");
      return;
    }
    setSrc(URL.createObjectURL(file));
    setAdjusting(true);
  }

  async function saveFocus() {
    setBusy(true);
    setError(null);
    const response = await fetch("/api/couples/portrait", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ focalX: focal.x, focalY: focal.y }),
    });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Could not save the crop.");
      return;
    }
    setAdjusting(false);
  }

  async function remove() {
    if (!window.confirm("Remove your shared couple photograph?")) return;
    setBusy(true);
    setError(null);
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
    setAdjusting(false);
  }

  const shown = src ?? COUPLES_PORTRAIT_PLACEHOLDER;

  return (
    <section className="mt-5" aria-label="Our couple photograph">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[1.25rem] bg-[var(--couples-midnight)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={shown}
          alt={src ? "Photograph shared by this couple" : "A candlelit table waiting for your photograph"}
          className="h-full w-full object-cover"
          style={{ objectPosition: src ? `${focal.x}% ${focal.y}%` : "center" }}
        />
      </div>
      {adjusting && src ? (
        <div className="mt-3 space-y-2">
          <label className="block text-sm text-[var(--couples-muted)]">
            Move sideways
            <input
              type="range"
              min={0}
              max={100}
              value={focal.x}
              className="mt-1 w-full accent-[#682D42]"
              onChange={(event) => setFocal((current) => ({ ...current, x: Number(event.target.value) }))}
            />
          </label>
          <label className="block text-sm text-[var(--couples-muted)]">
            Move up and down
            <input
              type="range"
              min={0}
              max={100}
              value={focal.y}
              className="mt-1 w-full accent-[#682D42]"
              onChange={(event) => setFocal((current) => ({ ...current, y: Number(event.target.value) }))}
            />
          </label>
          <button type="button" className="min-h-11 text-sm font-semibold text-[var(--couples-mocha)]" disabled={busy} onClick={() => void saveFocus()}>
            Save crop
          </button>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-[var(--couples-mocha)] px-4 text-sm font-semibold text-white">
          {src ? "Change photo" : "Upload our couple photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void upload(file);
            }}
          />
        </label>
        {src ? (
          <>
            <button type="button" className="min-h-11 rounded-xl px-3 text-sm font-semibold text-[var(--couples-mocha)]" onClick={() => setAdjusting((open) => !open)}>
              Reposition
            </button>
            <button type="button" className="min-h-11 rounded-xl px-3 text-sm font-semibold text-[var(--couples-muted)]" disabled={busy} onClick={() => void remove()}>
              Remove photo
            </button>
          </>
        ) : null}
      </div>
      {error ? <p className="mt-2 text-sm text-red-800">{error}</p> : null}
    </section>
  );
}

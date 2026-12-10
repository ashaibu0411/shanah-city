"use client";

import { useEffect, useState } from "react";
import { eventEditScope } from "@/lib/event-presentation";
import { isOutlookSyncedEventId } from "@/lib/calendar-utils";
import type { ChurchEvent } from "@/lib/types";

const fieldClass =
  "mt-1 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-base text-[var(--color-ink)]";

type AuditEntry = { action: string; detail: string | null; createdAt: string };

export function ChurchEventEditor({
  event,
  onSaved,
}: {
  event: ChurchEvent;
  onSaved: (event: ChurchEvent) => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(event.title);
  const [eventName, setEventName] = useState(event.presentation?.eventName ?? "");
  const [theme, setTheme] = useState(event.presentation?.theme ?? "");
  const [description, setDescription] = useState(event.presentation?.description ?? "");
  const [scripture, setScripture] = useState(event.presentation?.scripture ?? "");
  const [date, setDate] = useState(event.date);
  const [time, setTime] = useState(event.time);
  const [doorsOpen, setDoorsOpen] = useState(event.presentation?.doorsOpen ?? "");
  const [location, setLocation] = useState(event.location);
  const [infoUrl, setInfoUrl] = useState(event.presentation?.infoUrl ?? "");
  const [featured, setFeatured] = useState(Boolean(event.featured));
  const [weekly, setWeekly] = useState(Boolean(event.presentation?.weekly));
  const [status, setStatus] = useState(event.archived ? "archived" : event.published === false ? "draft" : "published");
  const [flyers, setFlyers] = useState<string[]>([]);
  const [preview, setPreview] = useState(event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl || "");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const outlook = isOutlookSyncedEventId(event.id);
  const scope = eventEditScope(event);
  const snapshot = event.outlookSnapshot;

  useEffect(() => {
    if (!open) return;
    void fetch("/api/events/artwork")
      .then((response) => response.json())
      .then((data) => setFlyers(Array.isArray(data.flyers) ? data.flyers : []))
      .catch(() => setFlyers([]));
    void fetch(`/api/content-audit?kind=event&id=${encodeURIComponent(event.id)}`)
      .then((response) => response.json())
      .then((data) => setAudit(Array.isArray(data.entries) ? data.entries : []))
      .catch(() => setAudit([]));
  }, [open, event.id]);

  async function save(extra?: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: event.id,
          title,
          date,
          time,
          location,
          eventName,
          displayTitle: title,
          theme,
          description,
          scripture,
          doorsOpen,
          infoUrl,
          featured,
          weekly,
          status,
          ...extra,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the event.");
      onSaved(data.event);
      setMessage(extra?.resetField ? "Restored the Outlook value." : "Event saved. The app and website use this published version.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the event.");
    } finally {
      setBusy(false);
    }
  }

  function upload(file: File) {
    setBusy(true);
    setProgress(0);
    setMessage("");
    const body = new FormData();
    body.set("eventId", event.id);
    body.set("variant", "wide");
    body.set("applyAll", "1");
    body.set("file", file);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/events/artwork");
    request.upload.onprogress = (progressEvent) => {
      if (progressEvent.lengthComputable) setProgress(Math.round((progressEvent.loaded / progressEvent.total) * 100));
    };
    request.onload = () => {
      setBusy(false);
      if (request.status >= 200 && request.status < 300) {
        const data = JSON.parse(request.responseText) as { url?: string };
        if (data.url) {
          setPreview(data.url);
          onSaved({ ...event, artworkWideUrl: data.url, artworkBannerUrl: data.url, artworkSquareUrl: data.url });
        }
        setMessage("Flyer saved. Linked announcements use this artwork unless they have their own.");
      } else {
        setMessage("Could not upload that image. Use a JPEG, PNG, or WebP under 8 MB.");
      }
    };
    request.onerror = () => {
      setBusy(false);
      setMessage("The upload did not finish. Check the connection and try again.");
    };
    request.send(body);
  }

  function differs(field: "title" | "date" | "time" | "location", value: string) {
    return Boolean(snapshot && !snapshot.cancelled && snapshot[field] && snapshot[field] !== value);
  }

  if (!open) {
    return (
      <button type="button" className="mt-3 min-h-11 rounded-xl border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-ink)]" onClick={() => setOpen(true)}>
        Edit event
      </button>
    );
  }

  return (
    <form
      className="mt-4 space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-soft)] p-4"
      onSubmit={(submitEvent) => {
        submitEvent.preventDefault();
        void save();
      }}
    >
      <p className="text-sm font-semibold text-[var(--color-ink)]">
        {outlook
          ? scope === "series"
            ? "You are editing the whole Outlook series. Flyers and presentation stay here when Outlook syncs again."
            : "You are editing this Outlook occurrence. Flyers and presentation stay here when Outlook syncs again."
          : "You are editing this Shanah City event."}
      </p>
      {snapshot?.cancelled ? <p className="text-sm font-semibold text-[var(--color-ink)]">Outlook cancelled this event. It is archived and hidden from the public calendar.</p> : null}
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Title
        <input className={fieldClass} value={title} onChange={(input) => setTitle(input.target.value)} required />
      </label>
      {differs("title", title) ? <Reset label="Title differs from Outlook" onReset={() => void save({ resetField: "title" })} /> : null}
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Event name
        <input className={fieldClass} value={eventName} onChange={(input) => setEventName(input.target.value)} placeholder="Christmas at Shanah" />
      </label>
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Theme
        <input className={fieldClass} value={theme} onChange={(input) => setTheme(input.target.value)} />
      </label>
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Description
        <textarea className={fieldClass} rows={3} value={description} onChange={(input) => setDescription(input.target.value)} />
      </label>
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Scripture
        <input className={fieldClass} value={scripture} onChange={(input) => setScripture(input.target.value)} placeholder="Isaiah 9:7 (NKJV)" />
      </label>
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Date
        <input className={fieldClass} value={date} onChange={(input) => setDate(input.target.value)} required />
      </label>
      {differs("date", date) ? <Reset label="Date differs from Outlook" onReset={() => void save({ resetField: "date" })} /> : null}
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Time
        <input className={fieldClass} value={time} onChange={(input) => setTime(input.target.value)} required />
      </label>
      {differs("time", time) ? <Reset label="Time differs from Outlook" onReset={() => void save({ resetField: "time" })} /> : null}
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Doors open
        <input className={fieldClass} value={doorsOpen} onChange={(input) => setDoorsOpen(input.target.value)} placeholder="6:00 PM" />
      </label>
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Location
        <input className={fieldClass} value={location} onChange={(input) => setLocation(input.target.value)} required />
      </label>
      {differs("location", location) ? <Reset label="Location differs from Outlook" onReset={() => void save({ resetField: "location" })} /> : null}
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Information or registration link
        <input className={fieldClass} value={infoUrl} onChange={(input) => setInfoUrl(input.target.value)} placeholder="https://" inputMode="url" />
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--color-ink)]">
        <input type="checkbox" checked={featured} onChange={(input) => setFeatured(input.target.checked)} />
        Feature on the homepage
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--color-ink)]">
        <input type="checkbox" checked={weekly} onChange={(input) => setWeekly(input.target.checked)} />
        Include in weekly announcements
      </label>
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Publication
        <select className={fieldClass} value={status} onChange={(input) => setStatus(input.target.value)}>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
      </label>
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="max-h-80 w-full rounded-xl bg-[var(--color-surface)] object-contain" />
      ) : <p className="text-sm text-[var(--color-ink-muted)]">No flyer yet.</p>}
      <label className="block text-sm font-semibold text-[var(--color-ink)]">Upload flyer
        <input
          className="mt-1 block w-full text-sm text-[var(--color-ink)]"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(input) => {
            const file = input.target.files?.[0];
            if (file) upload(file);
          }}
        />
      </label>
      {progress > 0 && progress < 100 ? <p className="text-sm text-[var(--color-ink-muted)]">Uploading {progress}%</p> : null}
      {flyers.length ? (
        <label className="block text-sm font-semibold text-[var(--color-ink)]">Or reuse a flyer
          <select
            className={fieldClass}
            value=""
            onChange={(input) => {
              const url = input.target.value;
              if (!url) return;
              setPreview(url);
              void saveArtwork(event.id, url).then((error) => {
                if (!error) onSaved({ ...event, artworkWideUrl: url, artworkBannerUrl: url, artworkSquareUrl: url });
                setMessage(error || "Flyer selected from the library.");
              });
            }}
          >
            <option value="">Choose a previous flyer</option>
            {flyers.map((url) => <option key={url} value={url}>{url.split("/").pop()}</option>)}
          </select>
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[#10264a] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Save event"}</button>
        <button type="button" className="min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-[var(--color-ink)]" onClick={() => setOpen(false)}>Close</button>
      </div>
      {message ? <p className="text-sm text-[var(--color-ink)]">{message}</p> : null}
      {audit.length ? (
        <ul className="space-y-1 text-xs text-[var(--color-ink-muted)]">
          {audit.map((entry) => <li key={entry.createdAt + entry.action}>{entry.action} · {new Date(entry.createdAt).toLocaleString()}</li>)}
        </ul>
      ) : null}
    </form>
  );
}

function Reset({ label, onReset }: { label: string; onReset: () => void }) {
  return (
    <button type="button" className="min-h-11 text-left text-sm font-semibold text-[#8a5a12]" onClick={onReset}>
      {label}. Reset to Outlook value
    </button>
  );
}

async function saveArtwork(eventId: string, url: string) {
  const response = await fetch("/api/events", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: eventId,
      artworkWideUrl: url,
      artworkBannerUrl: url,
      artworkSquareUrl: url,
    }),
  });
  if (!response.ok) return "Could not attach that flyer.";
  return "";
}

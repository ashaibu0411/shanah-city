"use client";

import { useCallback, useEffect, useState } from "react";

type AnnouncementCard = {
  id: string;
  eventId: string | null;
  title: string;
  body: string;
  flyerUrl: string;
  flyerOverride: boolean;
  pinned: boolean;
  status: string;
};
type WeekResponse = {
  weekStart: string;
  weekEnd: string;
  canManage: boolean;
  bulletin: { title: string; body: string; published: boolean } | null;
  events: Array<{id:string;title:string;date:string;time:string;location:string;artwork?:string;theme?:string;doorsOpen?:string}>;
  cards?: AnnouncementCard[];
};
function dateText(iso:string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", {month:"short",day:"numeric"});
}
function eventDay(iso:string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", {weekday:"short",month:"short",day:"numeric"});
}

type Announcement = { heading: string; details: string; category: string; date: string; time: string };
const categories = ["General", "Service", "Prayer", "Special event", "Cancellation"];
function parseAnnouncements(body: string): Announcement[] {
  return body.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const clean = line.replace(/^(?:\d+[.)]\s+|[-•]\s+)/, "");
    const metadata = clean.match(/^\[([^\]]*)\] /);
    const [category = "", date = "", time = ""] = metadata ? metadata[1].split(";") : [];
    const fields = { category, date, time };
    const value = metadata ? clean.slice(metadata[0].length) : clean;
    const separator = value.match(/:\s+|\s+\|\s+/);
    if (separator && separator.index !== undefined) return { ...fields, heading: value.slice(0, separator.index), details: value.slice(separator.index + separator[0].length) };
    return { ...fields, heading: value, details: "" };
  });
}

/** Unified public and member-app weekly announcement center. */
export function WeeklyAnnouncements({ website = false }: { website?: boolean }) {
  const [offset, setOffset] = useState<0|1>(0);
  const [data, setData] = useState<WeekResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [items, setItems] = useState<Announcement[]>([]);
  const body = items.filter(item => item.heading.trim()).map(item => (item.category || item.date || item.time ? "[" + [item.category, item.date, item.time].join(";") + "] " : "") + item.heading.trim().replace(/\r?\n/g, " ") + (item.details.trim() ? ": " + item.details.trim().replace(/\r?\n/g, " ") : "")).join("\n");
  const [published, setPublished] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/weekly-announcements?offset=${offset}`, {cache:"no-store"});
      if (!response.ok) throw new Error("Could not load weekly announcements.");
      const next:WeekResponse = await response.json();
      setData(next);
      setTitle(next.bulletin?.title || "");
      setItems(parseAnnouncements(next.bulletin?.body || ""));
      setPublished(next.bulletin?.published ?? true);
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Could not load announcements.");
    } finally {
      setLoading(false);
    }
  }, [offset]);

  useEffect(() => { void reload(); setEditing(false); setNotice(""); }, [reload]);

  async function save() {
    setBusy(true);setError("");setNotice("");
    try {
      const response = await fetch("/api/weekly-announcements",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({offset,title,body,published}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save announcement.");
      setEditing(false);setNotice(published ? "This week's bulletin is published." : "Bulletin saved as unpublished.");
      await reload();
    } catch(cause) {
      setError(cause instanceof Error ? cause.message : "Could not save bulletin.");
    } finally {setBusy(false);}
  }

  async function shareBulletin() {
    if (!data?.bulletin?.published) return;
    const text = [data.bulletin.title, ...parseAnnouncements(data.bulletin.body).map((item, index) => (index + 1) + ". " + [item.heading, item.category, item.date, item.time, item.details].filter(Boolean).join(" · "))].join("\n\n");
    try {
      if (navigator.share) await navigator.share({ title: data.bulletin.title, text });
      else { await navigator.clipboard.writeText(text); setNotice("Bulletin copied. You can paste it into a message."); }
    } catch (cause) { if (!(cause instanceof Error && cause.name === "AbortError")) setError("Unable to share the bulletin."); }
  }
  return <section id="weekly-announcements" className="scroll-mt-28 overflow-hidden rounded-[26px] border border-[#d8e4eb] bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-5 bg-[#0b3556] px-6 py-7 text-white sm:px-9">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-[0.19em] text-[#f4d091]">Stay connected</p>
        <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">This Week at Shanah City</h2>
        <p className="mt-2 text-sm text-blue-100">{data ? `${dateText(data.weekStart)} – ${dateText(data.weekEnd)}` : "Church announcements & upcoming gatherings"}</p>
      </div>
      <div className="flex gap-2" aria-label="Choose announcement week">
        <button type="button" onClick={() => setOffset(0)} aria-pressed={offset===0} className={`rounded-full px-4 py-2 text-xs font-extrabold ${offset===0 ? "bg-[#f7d39c] text-[#0b3556]" : "border border-white/40 text-white"}`}>This week</button>
        <button type="button" onClick={() => setOffset(1)} aria-pressed={offset===1} className={`rounded-full px-4 py-2 text-xs font-extrabold ${offset===1 ? "bg-[#f7d39c] text-[#0b3556]" : "border border-white/40 text-white"}`}>Next week</button>
      </div>
    </div>
    <div className="grid gap-6 p-4 sm:p-7 lg:grid-cols-[1.05fr_.95fr]">
      <div>
        {(data?.cards ?? []).length ? <div className="mb-6 space-y-4">{data?.cards?.map((card) => <article key={card.id} className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          {card.flyerUrl ? <img src={card.flyerUrl} alt="" className="mb-3 max-h-96 w-full rounded-xl object-contain" /> : null}
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-ink-muted)]">{card.pinned ? "Pinned" : card.status === "published" ? "Announcement" : card.status}</p>
          <h3 className="mt-1 font-display text-xl font-bold text-[var(--color-ink)]">{card.title}</h3>
          {card.body ? <p className="mt-2 text-sm leading-6 text-[var(--color-ink-muted)]">{card.body}</p> : null}
          {!website && data?.canManage ? <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-lg border border-[var(--color-border)] px-3 text-sm font-semibold" onClick={() => void fetch("/api/weekly-announcements/items", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: card.id, status: card.status === "published" ? "draft" : "published" }) }).then(() => reload())}>{card.status === "published" ? "Unpublish" : "Publish"}</button>
            <button type="button" className="min-h-11 rounded-lg border border-[var(--color-border)] px-3 text-sm font-semibold" onClick={() => void fetch("/api/weekly-announcements/items", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: card.id, pinned: !card.pinned }) }).then(() => reload())}>{card.pinned ? "Unpin" : "Pin"}</button>
            <button type="button" className="min-h-11 rounded-lg border border-[var(--color-border)] px-3 text-sm font-semibold" onClick={() => { const ids = (data?.cards ?? []).map((item) => item.id); const index = ids.indexOf(card.id); if (index <= 0) return; const next = [...ids]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; void fetch("/api/weekly-announcements/items", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order: next, offset }) }).then(() => reload()); }}>Move up</button>
            <button type="button" className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[var(--color-ink-muted)]" onClick={() => void fetch("/api/weekly-announcements/items", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: card.id, status: "archived" }) }).then(() => reload())}>Archive</button>
          </div> : null}
        </article>)}</div> : null}
        {!website && data?.canManage ? <AnnouncementComposer offset={offset} events={data.events} onSaved={() => void reload()} /> : null}
        <p className="text-xs font-extrabold uppercase tracking-[0.15em] text-[#0b74a5] dark:text-sky-300">Church bulletin</p>
        {loading ? <p className="mt-4 text-[var(--color-ink-muted)]">Loading announcements…</p> : data?.bulletin?.published ? (
          <div className="mt-3">
            <h3 className="font-display text-xl font-bold leading-tight text-[var(--color-ink)] sm:text-2xl">{data.bulletin.title}</h3>
            <p className="mt-2 text-xs font-semibold text-[var(--color-ink-muted)]">{dateText(data.weekStart)} – {dateText(data.weekEnd)}</p>
            <ol className="mt-4 divide-y divide-[#e6dfd2] border-y border-[#e6dfd2]">
              {parseAnnouncements(data.bulletin.body).map((item,index)=><li key={index} className="flex items-start gap-3 py-4">
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f0e9dc] text-xs font-extrabold text-[#765c35]">{String(index+1).padStart(2,"0")}</span>
                <div className="min-w-0 flex-1"><p className="break-words text-base font-bold leading-snug text-[var(--color-ink)]">{item.heading}</p>
                  {(item.category || item.date || item.time) && <p className="mt-1 text-xs font-semibold text-[#765c35] dark:text-[#e7c99a]">{[item.category, item.date ? eventDay(item.date) : "", item.time].filter(Boolean).join(" · ")}</p>}
                  {item.details && <p className="mt-1 break-words text-sm leading-relaxed text-[var(--color-ink-muted)]">{item.details}</p>}
                </div>
              </li>)}
            </ol>
            <button type="button" onClick={shareBulletin} className="mt-4 rounded-lg border border-[#d8c9af] px-4 py-2 text-sm font-semibold text-[var(--color-ink)]">Share bulletin</button>
          </div>
        ) : <p className="mt-4 text-sm leading-7 text-[var(--color-ink-muted)]">No weekly bulletin has been published yet. Check the upcoming events for this week.</p>}
        {!website && data?.canManage && !editing ? <button type="button" onClick={() => { setItems(parseAnnouncements(data?.bulletin?.body || "")); setTitle(data?.bulletin?.title || ""); setPublished(data?.bulletin?.published ?? true); setEditing(true); }} className="mt-6 rounded-full border border-[#0b6899] px-5 py-2.5 text-xs font-bold text-[#0b6899]">Edit weekly announcements</button> : null}
        {!website && data?.canManage && editing ? <div className="mt-6 space-y-3 rounded-2xl bg-[#f0f6fa] p-5">
          <label className="block text-sm font-bold text-[var(--color-ink)]">Bulletin headline
            <input value={title} onChange={e=>setTitle(e.target.value)} maxLength={180} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-normal" placeholder="Announcements for this week"/>
          </label>
          <div className="space-y-3 text-[var(--color-ink)]">
            {items.map((item,index)=>{
              const change = (patch: Partial<Announcement>) => setItems(old=>old.map((v,i)=>i===index?{...v,...patch}:v));
              const field = "mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-base";
              return <div key={index} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between"><p className="font-bold">Announcement {index+1}</p><button type="button" onClick={()=>setItems(old=>old.filter((_,i)=>i!==index))} className="text-sm font-bold text-red-700">Remove</button></div>
                <label className="block text-sm font-semibold">Title<input className={field} value={item.heading} onChange={e=>change({heading:e.target.value})}/></label>
                <label className="block text-sm font-semibold">Category<select className={field} value={item.category} onChange={e=>change({category:e.target.value})}><option value="">No category</option>{categories.map(category=><option key={category}>{category}</option>)}</select></label>
                <label className="block text-sm font-semibold">Date (optional)<input type="date" className={field} value={item.date} onChange={e=>change({date:e.target.value})}/></label>
                <label className="block text-sm font-semibold">Time or time range (optional)<input className={field} value={item.time} placeholder="7:00 PM" onChange={e=>change({time:e.target.value.replace(/[;\]\r\n]/g,"")})}/></label>
                <label className="block text-sm font-semibold">Description<textarea className={field} rows={3} value={item.details} onChange={e=>change({details:e.target.value})}/></label>
              </div>;
            })}
            <button type="button" onClick={()=>setItems(old=>[...old,{heading:"",details:"",category:"",date:"",time:""}])} className="rounded-lg border border-[#0b6899] px-4 py-3 text-sm font-bold">+ Add announcement</button>
            <p className="text-xs">{body.length}/6000 characters</p>
          </div>
          <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/> Publish to website and app</label>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || body.length > 6000 || items.some(item=>!item.heading.trim())} onClick={save} className="rounded-full bg-[#086e9f] px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save bulletin"}</button><button type="button" onClick={()=>setEditing(false)} className="rounded-full px-5 py-3 text-sm font-semibold text-[var(--color-ink-muted)]">Cancel</button></div>
        </div> : null}
      </div>
      <div className="rounded-2xl bg-[var(--color-bg-soft)] p-6 sm:p-7">
        <p className="text-xs font-extrabold uppercase tracking-[0.15em] text-[#0b74a5] dark:text-sky-300">Coming up this week</p>
        {loading ? <p className="mt-4 text-[var(--color-ink-muted)]">Loading events…</p> : data?.events.length ? <div className="mt-5 space-y-4">{data.events.slice(0,7).map((event,i)=><div key={event.id+"-"+event.date} className={i>0?"border-t border-[#cbdde8] pt-4":""}>{event.artwork ? <img src={event.artwork} alt="" className="mb-3 max-h-56 w-full rounded-xl object-contain" /> : null}<p className="text-xs font-extrabold text-[#0b719e] dark:text-sky-300">{eventDay(event.date)}</p><p className="mt-1 font-display text-lg font-bold text-[var(--color-ink)]">{event.title}</p>{event.theme ? <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{event.theme}</p> : null}<p className="mt-1 text-sm text-[var(--color-ink-muted)]">{event.doorsOpen ? `Doors open at ${event.doorsOpen}` : event.time}{event.location ? " · "+event.location : ""}</p></div>)}</div> : <p className="mt-4 text-sm leading-7 text-[var(--color-ink-muted)]">No additional events are listed for this week. Join us Sunday at 10:00 AM.</p>}
        <a href={website?"/events":"/calendar"} className="mt-7 inline-flex border-b-2 border-[#0b719e] pb-1 text-sm font-bold text-[#075882] dark:border-sky-300 dark:text-sky-200">View full calendar ↗</a>
      </div>
    </div>
    {error ? <p role="alert" className="mx-6 mb-5 text-sm font-semibold text-red-700">{error}</p> : null}
    {notice ? <p role="status" className="mx-6 mb-5 text-sm font-semibold text-emerald-800">{notice}</p> : null}
  </section>;
}

function AnnouncementComposer({ offset, events, onSaved }: { offset: 0 | 1; events: WeekResponse["events"]; onSaved: () => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [eventId, setEventId] = useState("");
  const [status, setStatus] = useState("draft");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    const response = await fetch("/api/weekly-announcements/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offset, title, body, eventId: eventId || null, status, flyerOverride: false }),
    });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setError(result.error || "Could not save the announcement.");
      return;
    }
    setTitle("");
    setBody("");
    setEventId("");
    onSaved();
  }
  return <form className="mb-6 space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-soft)] p-4" onSubmit={(submit) => { submit.preventDefault(); void save(); }}>
    <p className="text-sm font-bold text-[var(--color-ink)]">New announcement card</p>
    <p className="text-sm text-[var(--color-ink-muted)]">Choose a calendar event to reuse its flyer. Publishing does not send a message.</p>
    <input value={title} onChange={(input) => setTitle(input.target.value)} placeholder="Title" className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-base text-[var(--color-ink)]" required />
    <textarea value={body} onChange={(input) => setBody(input.target.value)} placeholder="Description" rows={3} className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-base text-[var(--color-ink)]" />
    <select value={eventId} onChange={(input) => setEventId(input.target.value)} className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-base text-[var(--color-ink)]">
      <option value="">Standalone announcement</option>
      {events.map((event) => <option key={event.id + event.date} value={event.id}>{event.title}</option>)}
    </select>
    <select value={status} onChange={(input) => setStatus(input.target.value)} className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-base text-[var(--color-ink)]">
      <option value="draft">Save draft</option>
      <option value="published">Publish</option>
    </select>
    {error ? <p className="text-sm font-semibold text-red-700">{error}</p> : null}
    <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[#10264a] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Save announcement"}</button>
  </form>;
}

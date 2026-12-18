"use client";

import { useRef, useState } from "react";
import type { CurriculumShareRoom } from "@/lib/kids-curriculum-share";

type Recipient = { id: string; name: string; role: string; assigned: boolean };

export function KidsCurriculumShare({ room, label }: { room: CurriculumShareRoom; label: string }) {
  const [open, setOpen] = useState(false);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    setMessage("");
    setRecipients([]);
    setSelected([]);
    try {
      const response = await fetch("/api/kids/ministry?curriculumShareRecipients=1&room=" + room, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to load teachers.");
      setRecipients(body.recipients || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load teachers.");
    } finally {
      setLoading(false);
    }
  }

  async function send() {
    if (pending.current || !selected.length) return;
    pending.current = true;
    setSending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/kids/ministry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "share-curriculum", room, recipientIds: selected }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to share curriculum.");
      setMessage("Added to " + body.added + " app inbox(es). " + body.alreadyShared + " already shared today. Push delivered to " + body.pushDelivered + " recipient(s).");
      setSelected([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to share curriculum.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return (
    <div className="mt-3 grid gap-2">
      <button type="button" className="kids-team-action" aria-expanded={open} onClick={() => {
        if (sending) return;
        setOpen(!open);
        if (!open) void load();
      }}>Share Curriculum</button>
      {open && (
        <section className="grid gap-3" aria-label="Share curriculum">
          <h3>Share Q1 with teachers and leaders</h3>
          <p className="kids-muted-copy">{label} · 13 weeks. Recipients receive a private app notification that opens this classroom.</p>
          {loading && <p role="status">Loading teachers and leaders…</p>}
          {error && <p role="alert">{error}</p>}
          {!loading && !recipients.length && !error && <p>No eligible teachers or leaders found.</p>}
          {!loading && recipients.length > 0 && (
            <fieldset className="grid gap-2" disabled={sending}>
              <legend className="sr-only">Recipients</legend>
              {recipients.map(member => (
                <label key={member.id} className="flex items-center gap-3 min-h-11 break-words">
                  <input type="checkbox" checked={selected.includes(member.id)} onChange={event => setSelected(current => event.target.checked ? [...current, member.id] : current.filter(id => id !== member.id))} disabled={!selected.includes(member.id) && selected.length >= 50} />
                  <span className="min-w-0">{member.name} · {member.role}{member.assigned ? " · Assigned to this class" : ""}</span>
                </label>
              ))}
            </fieldset>
          )}
          {error && <button type="button" className="kids-choice" disabled={loading || sending} onClick={() => void load()}>Refresh recipients</button>}
          <button type="button" className="kids-team-action is-primary" disabled={sending || loading || !selected.length} onClick={() => void send()}>{sending ? "Sharing…" : "Send to " + selected.length + " selected"}</button>
          {message && <p role="status">{message}</p>}
        </section>
      )}
    </div>
  );
}

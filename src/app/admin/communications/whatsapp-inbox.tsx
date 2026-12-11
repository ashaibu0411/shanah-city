"use client";

import { useEffect, useState } from "react";

type Conversation = {
  phone: string;
  name: string;
  initials: string;
  status: string;
  unread: number;
  preview: string;
  lastMessageAt: string;
  windowOpen: boolean;
  assignedToMe: boolean;
  member?: boolean;
};

type ThreadMessage = { id: string; direction: string; body: string; status: string; createdAt: string };

type Inbox = {
  note?: string;
  error?: string;
  unread?: number;
  templates?: string[];
  conversations?: Conversation[];
  thread?: {
    phone: string;
    name: string;
    initials: string;
    status: string;
    notes: string;
    windowOpen: boolean;
    canReply: boolean;
    replyReason: string | null;
    messages: ThreadMessage[];
  } | null;
};

function when(iso: string) {
  return new Date(iso).toLocaleString("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function WhatsAppInbox({ preview }: { preview?: Inbox }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [phone, setPhone] = useState(preview?.thread?.phone ?? "");
  const [data, setData] = useState<Inbox>(preview ?? {});
  const [reply, setReply] = useState("");
  const [notes, setNotes] = useState("");
  const [template, setTemplate] = useState("");
  const [banner, setBanner] = useState("");

  useEffect(() => {
    if (preview) return;
    const handle = window.setTimeout(() => {
      const params = new URLSearchParams({ view: "whatsapp", q: query });
      if (phone) params.set("phone", phone);
      void fetch(`/api/admin/communications?${params}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((payload: Inbox) => {
          setData(payload);
          setNotes(payload.thread?.notes ?? "");
        })
        .catch(() => setData({ error: "Unable to load WhatsApp." }));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [query, phone, banner, preview]);

  const conversations = (data.conversations ?? []).filter((row) => !status || row.status === status);
  const thread = data.thread;

  async function post(action: string, extra: Record<string, unknown>) {
    const response = await fetch("/api/admin/communications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, phone, ...extra }),
    });
    const payload = await response.json();
    setBanner(payload.reason || payload.error || "Saved.");
  }

  return (
    <section className="wa-inbox">
      <header className="wa-head">
        <h2>WhatsApp</h2>
        <p>{typeof data.unread === "number" ? `${data.unread} unread` : "Inbox"}</p>
      </header>
      <p className="comm-muted">{data.note ?? data.error ?? "SMS consent does not authorize WhatsApp."}</p>
      {banner ? <p className="comm-alert" role="status">{banner}</p> : null}
      <label className="comm-field">Search conversations
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or number" />
      </label>
      <div className="wa-filters" role="tablist" aria-label="Conversation status">
        {["", "open", "pending", "resolved"].map((item) => (
          <button key={item || "all"} type="button" className={status === item ? "is-on" : ""} onClick={() => setStatus(item)}>{item || "All"}</button>
        ))}
      </div>
      <div className={thread ? "wa-split has-thread" : "wa-split"}>
        <ul className="wa-list">
          {conversations.length === 0 ? <li className="wa-empty">No WhatsApp conversations yet.</li> : conversations.map((row) => (
            <li key={row.phone}>
              <button type="button" className={phone === row.phone ? "is-on" : ""} onClick={() => setPhone(row.phone)}>
                <span className="wa-avatar" aria-hidden="true">{row.initials}</span>
                <span className="wa-copy">
                  <strong>{row.name}</strong>
                  {row.member ? <small>Member</small> : null}
                  <small>{row.preview || "No message yet"}</small>
                </span>
                <span className="wa-meta">
                  <time dateTime={row.lastMessageAt}>{when(row.lastMessageAt)}</time>
                  {row.unread > 0 ? <em>{row.unread}</em> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {thread ? (
          <div className="wa-thread">
            <div className="wa-thread-head">
              <button type="button" className="wa-back" onClick={() => setPhone("")}>Back</button>
              <span className="wa-avatar" aria-hidden="true">{thread.initials}</span>
              <div>
                <strong>{thread.name}</strong>
                <p>{thread.phone}</p>
              </div>
            </div>
            <p className="comm-muted">{thread.windowOpen ? "The 24-hour service window is open." : "The 24-hour service window is closed."} Status: {thread.status}.</p>
            <ol className="wa-messages">
              {thread.messages.map((row) => (
                <li key={row.id} className={row.direction === "out" ? "is-out" : "is-in"}>
                  <p>{row.body}</p>
                  <small>{when(row.createdAt)} · {row.status}</small>
                </li>
              ))}
            </ol>
            <div className="wa-tools">
              <button type="button" onClick={() => void post("whatsapp-update", { status: "open" })}>Open</button>
              <button type="button" onClick={() => void post("whatsapp-update", { status: "pending" })}>Pending</button>
              <button type="button" onClick={() => void post("whatsapp-update", { status: "resolved" })}>Resolved</button>
              <button type="button" onClick={() => void post("whatsapp-update", { assign: "me" })}>Assign to me</button>
              <button type="button" onClick={() => void post("whatsapp-update", { assign: "clear" })}>Unassign</button>
            </div>
            <label className="comm-field">Internal note
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
            </label>
            <button className="comm-button secondary" type="button" onClick={() => void post("whatsapp-update", { notes })}>Save note</button>
            {data.templates && data.templates.length > 0 ? (
              <label className="comm-field">Approved template
                <select value={template} onChange={(event) => setTemplate(event.target.value)}>
                  <option value="">Session reply</option>
                  {data.templates.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
            ) : <p className="comm-muted">No approved WhatsApp templates are configured.</p>}
            <label className="comm-field">Reply
              <textarea value={reply} onChange={(event) => setReply(event.target.value)} rows={3} disabled={!thread.canReply} />
            </label>
            <button className="comm-button" type="button" disabled={!thread.canReply || reply.trim().length < 1} onClick={() => void post("whatsapp-reply", { body: reply, templateSid: template })}>Send reply</button>
            {thread.replyReason ? <p className="comm-muted">{thread.replyReason}</p> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

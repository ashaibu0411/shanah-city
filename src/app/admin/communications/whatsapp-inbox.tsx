"use client";

import { useEffect, useRef, useState } from "react";
import { whatsAppWindowRemaining } from "@/lib/communications/whatsapp-policy";

type TemplateRow = { key: string; label: string; sid: string; state: string };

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
  assignedName?: string | null;
  member?: boolean;
  userId?: string | null;
};

type ThreadMessage = {
  id: string;
  direction: string;
  body: string;
  status: string;
  createdAt: string;
  canRetry?: boolean;
  messageSid?: string | null;
};

type TemplateBoard = {
  approved: TemplateRow[];
  pending: TemplateRow[];
  rejected: TemplateRow[];
  unconfigured: TemplateRow[];
};

type Thread = {
  phone: string;
  name: string;
  initials: string;
  status: string;
  notes: string;
  windowOpen: boolean;
  windowExpiresAt?: string | null;
  canReply: boolean;
  replyReason: string | null;
  messages: ThreadMessage[];
  member?: boolean;
  userId?: string | null;
  assignedName?: string | null;
  consent?: string;
  optedOut?: boolean;
};

type Inbox = {
  note?: string;
  error?: string;
  unread?: number;
  templates?: TemplateBoard;
  conversations?: Conversation[];
  thread?: Thread | null;
};

const FILTERS = [
  ["", "All"],
  ["unread", "Unread"],
  ["open", "Open"],
  ["pending", "Pending"],
  ["resolved", "Resolved"],
  ["assigned", "Assigned to me"],
] as const;

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit" });
}

function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Denver", weekday: "short", month: "short", day: "numeric" });
}

function receipt(status: string) {
  if (status === "read") return "Read";
  if (status === "delivered") return "Delivered";
  if (status === "sent") return "Sent";
  if (status === "queued" || status === "sending") return "Sending";
  if (status === "failed" || status === "undelivered") return "Failed";
  return "";
}

function Avatar({ name, initials, userId, compact = false }: { name: string; initials: string; userId?: string | null; compact?: boolean }) {
  const [photo, setPhoto] = useState(Boolean(userId));
  const className = compact ? "wa-avatar is-compact" : "wa-avatar";
  return photo && userId ? (
    <img className={className} src={`/api/profile/avatar?userId=${encodeURIComponent(userId)}`} alt="" onError={() => setPhoto(false)} />
  ) : (
    <span className={className} aria-hidden="true">{initials || name.slice(0, 1)}</span>
  );
}

function Receipt({ status }: { status: string }) {
  const label = receipt(status);
  if (!label) return null;
  const marks = status === "read" || status === "delivered" ? "✓✓" : status === "sent" ? "✓" : "";
  return <span className={`wa-receipt is-${status}`}>{marks ? <span aria-hidden="true">{marks}</span> : null}{marks ? <span className="wa-sr">{label}</span> : label}</span>;
}

function TemplateBoardView({ board }: { board?: TemplateBoard }) {
  const groups = [
    ["Approved", board?.approved ?? []],
    ["Pending", board?.pending ?? []],
    ["Rejected", board?.rejected ?? []],
    ["Not configured", board?.unconfigured ?? []],
  ] as const;
  return (
    <div className="wa-templates">
      <h3>WhatsApp templates</h3>
      <p>Automated notices stay off until a template is approved and tested. A closed service window can use an approved template only.</p>
      {groups.map(([label, rows]) => (
        <section key={label}>
          <h4>{label}</h4>
          {rows.length === 0 ? <p>None.</p> : (
            <ul>
              {rows.map((row) => <li key={row.key}><strong>{row.label}</strong><span>{row.state}</span></li>)}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export function WhatsAppInbox({ preview }: { preview?: Inbox }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [phone, setPhone] = useState("");
  const [data, setData] = useState<Inbox>(preview ?? {});
  const [reply, setReply] = useState("");
  const [notes, setNotes] = useState(preview?.thread?.notes ?? "");
  const [template, setTemplate] = useState("");
  const [banner, setBanner] = useState("");
  const [sending, setSending] = useState(false);
  const [details, setDetails] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [pinned, setPinned] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [keyboard, setKeyboard] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const seenCount = useRef(0);
  const sendLock = useRef(false);

  useEffect(() => {
    if (preview) return;
    const handle = window.setTimeout(() => {
      const params = new URLSearchParams({ view: "whatsapp", q: query });
      if (phone) params.set("phone", phone);
      void fetch(`/api/admin/communications?${params}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((payload: Inbox) => {
          setData(payload);
          setNotes((current) => (document.activeElement?.id === "wa-note" ? current : payload.thread?.notes ?? ""));
        })
        .catch(() => setData({ error: "Unable to load WhatsApp." }));
    }, 80);
    return () => window.clearTimeout(handle);
  }, [query, phone, banner, preview]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const sync = () => {
      const offset = Math.max(0, window.innerHeight - view.height - view.offsetTop);
      document.documentElement.style.setProperty("--wa-keyboard", `${Math.round(offset)}px`);
      setKeyboard(offset > 80);
    };
    sync();
    view.addEventListener("resize", sync);
    view.addEventListener("scroll", sync);
    return () => {
      view.removeEventListener("resize", sync);
      view.removeEventListener("scroll", sync);
    };
  }, []);

  const conversations = (data.conversations ?? []).filter((row) => {
    if (filter === "unread" && row.unread < 1) return false;
    if (filter === "assigned" && !row.assignedToMe) return false;
    if (filter && filter !== "unread" && filter !== "assigned" && row.status !== filter) return false;
    const haystack = `${row.name} ${row.phone} ${row.preview}`.toLowerCase();
    return !query.trim() || haystack.includes(query.trim().toLowerCase());
  });
  const thread = phone && data.thread?.phone === phone ? data.thread : null;
  const count = thread?.messages.length ?? 0;

  useEffect(() => {
    seenCount.current = 0;
    setPinned(true);
    setUnseen(0);
  }, [phone]);

  useEffect(() => {
    const node = scroller.current;
    if (!node || !thread) return;
    const added = count - seenCount.current;
    const shouldStick = pinned || seenCount.current === 0;
    seenCount.current = count;
    if (shouldStick) {
      const frame = window.requestAnimationFrame(() => {
        node.scrollTop = node.scrollHeight;
      });
      return () => window.cancelAnimationFrame(frame);
    }
    if (added > 0) setUnseen((value) => value + added);
  }, [count, pinned, phone, thread]);

  function growComposer() {
    const node = composer.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = `${Math.min(node.scrollHeight, 140)}px`;
  }

  async function post(action: string, extra: Record<string, unknown>) {
    if (preview) {
      setBanner("Sample only. Nothing was sent.");
      return;
    }
    if (action === "whatsapp-reply") {
      if (sendLock.current) return;
      sendLock.current = true;
      setSending(true);
    }
    try {
      const response = await fetch("/api/admin/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, phone, ...extra }),
      });
      const payload = await response.json();
      const reason = String(payload.reason || payload.error || "Saved.");
      setBanner(reason);
      if (action === "whatsapp-reply" && payload.willSend) setReply("");
    } finally {
      if (action === "whatsapp-reply") {
        sendLock.current = false;
        setSending(false);
      }
    }
  }

  const approved = data.templates?.approved ?? [];
  const windowClosed = Boolean(thread && !thread.windowOpen);

  return (
    <section className={["wa-inbox", phone ? "has-thread" : "", details || templatesOpen ? "is-details" : ""].filter(Boolean).join(" ")}>
      <div className="wa-directory">
        <header className="wa-head">
          <a className="wa-icon wa-home" href="/admin/communications" aria-label="Back to Communications">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg>
          </a>
          <h2>WhatsApp</h2>
          <button type="button" onClick={() => { setTemplatesOpen(true); setDetails(true); }}>Templates</button>
        </header>
        <details className="wa-note">
          <summary>About this inbox</summary>
          <p>{data.note ?? data.error ?? "SMS consent does not authorize WhatsApp."}</p>
        </details>
        <label className="wa-search">Search
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or number" autoComplete="off" />
        </label>
        <div className="wa-filters" role="tablist" aria-label="Conversation filters">
          {FILTERS.map(([key, label]) => (
            <button key={label} type="button" className={filter === key ? "is-on" : ""} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
        <ul className="wa-list">
          {conversations.length === 0 ? <li className="wa-empty">No conversations match.</li> : conversations.map((row) => (
            <li key={row.phone}>
              <button type="button" className={phone === row.phone ? "is-on" : ""} onClick={() => { setPhone(row.phone); setPinned(true); setUnseen(0); setTemplatesOpen(false); }}>
                <Avatar name={row.name} initials={row.initials} userId={row.userId} />
                <span className="wa-copy">
                  <strong>{row.name}</strong>
                  <small>{row.preview || "No message yet"}</small>
                  <small>{row.status}{row.assignedName ? ` · ${row.assignedName}` : ""}</small>
                </span>
                <span className="wa-meta">
                  <time dateTime={row.lastMessageAt}>{clock(row.lastMessageAt)}</time>
                  {row.unread > 0 ? <em>{row.unread}</em> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {thread ? (
        <div className="wa-thread" data-keyboard={keyboard ? "true" : "false"}>
          <header className="wa-thread-head">
            <button type="button" className="wa-icon wa-back" aria-label="Back" onClick={() => { setPhone(""); setDetails(false); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <Avatar compact name={thread.name} initials={thread.initials} userId={thread.userId} />
            <div className="wa-copy">
              <strong>{thread.name}</strong>
              <small>{thread.windowOpen ? (whatsAppWindowRemaining(thread.windowExpiresAt, new Date(now)) ?? "Window open") : "Window closed"}</small>
            </div>
            <button type="button" className="wa-icon" aria-label={details ? "Hide details" : "Details"} aria-pressed={details} onClick={() => { setDetails((value) => !value); setTemplatesOpen(false); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 11v5M12 8h.01" /></svg>
            </button>
          </header>
          {banner ? <p className="wa-banner" role="status">{banner}</p> : null}
          <div
            className="wa-messages"
            ref={scroller}
            onScroll={(event) => {
              const node = event.currentTarget;
              const near = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
              setPinned(near);
              if (near) setUnseen(0);
            }}
          >
            {thread.messages.map((row, index) => {
              const previous = thread.messages[index - 1];
              const showDay = !previous || dayLabel(previous.createdAt) !== dayLabel(row.createdAt);
              return (
                <div key={row.id}>
                  {showDay ? <p className="wa-day">{dayLabel(row.createdAt)}</p> : null}
                  <article className={row.direction === "out" ? "is-out" : "is-in"}>
                    <p>{row.body}</p>
                    <small>
                      <time dateTime={row.createdAt}>{clock(row.createdAt)}</time>
                      <Receipt status={row.status} />
                    </small>
                    {row.canRetry ? <button type="button" disabled={sending || !thread.canReply} onClick={() => void post("whatsapp-reply", { body: row.body, templateSid: template })}>Retry</button> : null}
                  </article>
                </div>
              );
            })}
          </div>
          {unseen > 0 ? <button type="button" className="wa-new" onClick={() => { setPinned(true); setUnseen(0); if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; }}>{unseen} new</button> : null}
          <form className="wa-composer" onSubmit={(event) => { event.preventDefault(); if (reply.trim() && thread.canReply && !sending) void post("whatsapp-reply", { body: reply, templateSid: template }); }}>
            {windowClosed ? (
              approved.length > 0 ? (
                <label>Approved template
                  <select value={template} onChange={(event) => setTemplate(event.target.value)} required>
                    <option value="">Choose a template</option>
                    {approved.map((item) => <option key={item.key} value={item.sid}>{item.label}</option>)}
                  </select>
                </label>
              ) : <p>The 24-hour window is closed. An approved template is required before another message can be sent.</p>
            ) : null}
            <div className="wa-compose-row">
              <textarea ref={composer} rows={1} aria-label="Message" value={reply} placeholder="Message" disabled={!thread.canReply || sending} onChange={(event) => { setReply(event.target.value); growComposer(); }} />
              <button className="wa-send" type="submit" aria-label={sending ? "Sending" : "Send"} disabled={!thread.canReply || sending || reply.trim().length < 1 || (windowClosed && !template)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h12M13 6l6 6-6 6" /></svg>
              </button>
            </div>
            {thread.replyReason ? <p>{thread.replyReason}</p> : null}
          </form>
        </div>
      ) : <div className="wa-stage"><TemplateBoardView board={data.templates} /></div>}
      <aside className={details ? "wa-details is-open" : "wa-details"} aria-label="Conversation details">
        <header>
          <h3>{templatesOpen ? "Templates" : "Details"}</h3>
          <button type="button" onClick={() => { setDetails(false); setTemplatesOpen(false); }}>Close</button>
        </header>
        {templatesOpen || !thread ? <TemplateBoardView board={data.templates} /> : (
          <div className="wa-detail-body">
            <Avatar name={thread.name} initials={thread.initials} userId={thread.userId} />
            <h3>{thread.name}</h3>
            <p>{thread.member ? "Member profile" : "External contact"}</p>
            <p>{thread.phone}</p>
            <dl>
              <div><dt>WhatsApp consent</dt><dd>{thread.consent ?? "WhatsApp consent required"}</dd></div>
              <div><dt>Opt-out</dt><dd>{thread.optedOut ? "Opted out" : "Not opted out"}</dd></div>
              <div><dt>Service window</dt><dd>{thread.windowOpen ? (whatsAppWindowRemaining(thread.windowExpiresAt, new Date(now)) ?? "Open") : "Closed"}{thread.windowExpiresAt ? `. Expires ${dayLabel(thread.windowExpiresAt)} ${clock(thread.windowExpiresAt)} Denver` : ""}</dd></div>
              <div><dt>Status</dt><dd>{thread.status}</dd></div>
              <div><dt>Assigned</dt><dd>{thread.assignedName ?? "Unassigned"}</dd></div>
            </dl>
            <div className="wa-tools">
              <button type="button" onClick={() => void post("whatsapp-update", { status: "open" })}>Open</button>
              <button type="button" onClick={() => void post("whatsapp-update", { status: "pending" })}>Pending</button>
              <button type="button" onClick={() => void post("whatsapp-update", { status: "resolved" })}>Resolved</button>
              <button type="button" onClick={() => void post("whatsapp-update", { assign: "me" })}>Assign to me</button>
              <button type="button" onClick={() => void post("whatsapp-update", { assign: "clear" })}>Unassign</button>
            </div>
            <label>Internal note. This is not sent to the recipient.
              <textarea id="wa-note" value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} />
            </label>
            <button type="button" onClick={() => void post("whatsapp-update", { notes })}>Save note</button>
            <h4>Delivery history</h4>
            <ol>
              {thread.messages.map((row) => (
                <li key={row.id}>{row.direction === "out" ? "Sent" : "Received"} {clock(row.createdAt)}. {receipt(row.status) || row.status}{row.messageSid ? `. ${row.messageSid}` : ""}</li>
              ))}
            </ol>
          </div>
        )}
      </aside>
    </section>
  );
}

const sampleNow = "2026-12-11T22:26:48.000Z";
const sampleReply = "2026-12-11T22:28:08.000Z";

export const sampleWhatsApp: Inbox = {
  note: "Sample inbox. Nothing is sent.",
  unread: 2,
  templates: {
    approved: [],
    pending: [],
    rejected: [],
    unconfigured: [
      { key: "kids_checkin_confirmation", label: "Check-in confirmation", sid: "", state: "unconfigured" },
      { key: "kids_request_parent", label: "Request Parent", sid: "", state: "unconfigured" },
      { key: "kids_ready_for_pickup", label: "Ready for pickup", sid: "", state: "unconfigured" },
      { key: "kids_urgent_attention", label: "Urgent parent attention", sid: "", state: "unconfigured" },
      { key: "kids_checkout_confirmation", label: "Checkout confirmation", sid: "", state: "unconfigured" },
    ],
  },
  conversations: [
    {
      phone: "+17205550111",
      name: "Christopher Montgomery-Alexander",
      initials: "CM",
      status: "open",
      unread: 2,
      preview: "Shanah City WhatsApp connection test 2.",
      lastMessageAt: sampleReply,
      windowOpen: true,
      assignedToMe: true,
      assignedName: "Senior Pastor",
      member: true,
      userId: null,
    },
    {
      phone: "+17205550142",
      name: "+1 720-555-0142",
      initials: "?",
      status: "pending",
      unread: 0,
      preview: "The earlier reply could not be delivered.",
      lastMessageAt: "2026-12-10T18:04:00.000Z",
      windowOpen: false,
      assignedToMe: false,
      member: false,
    },
  ],
  thread: {
    phone: "+17205550111",
    name: "Christopher Montgomery-Alexander",
    initials: "CM",
    status: "open",
    notes: "Internal only. Confirm the service window before the next reply.",
    windowOpen: true,
    windowExpiresAt: "2026-12-12T22:26:48.000Z",
    canReply: true,
    replyReason: null,
    member: true,
    consent: "Consent on file",
    optedOut: false,
    assignedName: "Senior Pastor",
    messages: [
      { id: "m1", direction: "in", body: "Shanah City WhatsApp connection test 2.", status: "received", createdAt: sampleNow },
      { id: "m2", direction: "out", body: "Hello. This is a sample reply from the Communications Center. It stays on this screen and is not delivered.", status: "read", createdAt: sampleReply },
      { id: "m3", direction: "in", body: "Please keep the next note inside the church app. This longer message checks wrapping, the date line, and the width of the conversation on a phone.", status: "received", createdAt: "2026-12-11T22:40:00.000Z" },
      { id: "m4", direction: "out", body: "This delivery failed and can be retried without creating a second uncertain send.", status: "failed", createdAt: "2026-12-11T22:41:00.000Z", canRetry: true },
    ],
  },
};

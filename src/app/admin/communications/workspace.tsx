"use client";

import Link from "next/link";
import { SaveChurchContact } from "@/components/communications/SaveChurchContact";
import { useEffect, useRef, useState } from "react";
import "./communications.css";

const NAV = [
  ["", "Overview"],
  ["compose", "Compose"],
  ["schedule", "Schedule"],
  ["audience", "Audience"],
  ["templates", "Templates"],
  ["history", "History"],
  ["consent", "Consent"],
  ["delivery", "Delivery"],
  ["usage", "Usage"],
  ["settings", "Settings"],
] as const;

const DOCK = ["", "compose", "audience", "history"] as const;

type Preview = { body: string; segments: number; encoding: string; estimatedUsd: number; estimateNote: string };
type Summary = { selected: number; eligibleSms: number; optedOut: number; missingPhone: number; missingEmail: number; estimatedUsd: number };

export default function CommunicationsWorkspace({ section, role, canApprove, canEditSettings, canManageTemplates }: { section: string; role: string; canApprove: boolean; canEditSettings: boolean; canManageTemplates: boolean }) {
  const [more, setMore] = useState(false);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [audienceKey, setAudienceKey] = useState("members");
  const [channels, setChannels] = useState<string[]>(["sms"]);
  const [when, setWhen] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [saveKey, setSaveKey] = useState("");
  const saving = useRef(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState("5000");
  const current = NAV.some(([key]) => key === section) ? section : "";

  useEffect(() => {
    document.body.setAttribute("data-communications-workspace", "true");
    return () => document.body.removeAttribute("data-communications-workspace");
  }, []);

  useEffect(() => {
    const view = current === "delivery" ? "history" : current === "schedule" || current === "compose" || current === "settings" || current === "" ? "overview" : current;
    const audience = current === "audience" ? `&audience=${encodeURIComponent(audienceKey)}` : "";
    const search = current === "consent" ? `&q=${encodeURIComponent(query)}` : "";
    void fetch(`/api/admin/communications?view=${view || "overview"}${audience}${search}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => {
        if (payload.error) setError(payload.error);
        setData(payload);
        if (payload.summary) setSummary(payload.summary);
      })
      .catch(() => setError("Unable to load communications."));
  }, [current, audienceKey, query]);

  async function post(action: string, extra: Record<string, unknown>) {
    setError("");
    const response = await fetch("/api/admin/communications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error ?? "Unable to save.");
    return payload;
  }

  const audiences = Array.isArray(data.audiences) ? data.audiences as { key: string; label: string }[] : [];
  const href = (key: string) => (key ? `/admin/communications?section=${key}` : "/admin/communications");
  async function campaignAction(action: "cancel" | "approve", id: string) {
    try {
      await post(action, { id });
      setError(action === "approve" ? "Approved. Scheduled delivery is still off, so it will not be sent." : "Cancelled before it could be submitted.");
      setData((currentData) => ({
        ...currentData,
        recentCampaigns: Array.isArray(currentData.recentCampaigns)
          ? (currentData.recentCampaigns as { id: string; status: string; scheduledFor?: string | null }[]).map((row) => row.id === id ? { ...row, status: action === "cancel" ? "cancelled" : row.scheduledFor ? "scheduled" : "draft" } : row)
          : currentData.recentCampaigns,
        campaigns: Array.isArray(currentData.campaigns)
          ? (currentData.campaigns as { id: string; status: string; scheduledFor?: string | null }[]).map((row) => row.id === id ? { ...row, status: action === "cancel" ? "cancelled" : row.scheduledFor ? "scheduled" : "draft" } : row)
          : currentData.campaigns,
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update the message.");
    }
  }

  return (
    <div className="comm-shell">
      <nav className="comm-side" aria-label="Communications">
        <p>Communications</p>
        {NAV.filter(([key]) => key !== "settings" || canEditSettings).map(([key, label]) => (
          <Link key={key || "overview"} href={href(key)} aria-current={current === key ? "page" : undefined}>{label}</Link>
        ))}
        <Link className="comm-return" href="/">Return to Church App</Link>
      </nav>
      <div className="comm-column">
        <div className="comm-scroll">
          <section className="comm-hero">
            <Link className="comm-return" href="/"><span aria-hidden="true">← </span>Church App</Link>
            <p className="comm-kicker">Shanah City</p>
            <h1 className="font-display">Communications</h1>
            <p>Prepare messages across SMS, push, email, and the existing WhatsApp setup. Live bulk sending and scheduled delivery stay off.</p>
          </section>
          {error ? <p className="comm-alert" role="alert">{error}</p> : null}
          {current === "" ? <Overview data={data} /> : null}
          {current === "compose" || current === "schedule" ? (
            <form className="comm-panel" onSubmit={async (event) => {
              event.preventDefault();
              try {
                const payload = await post("preview", { body, subject });
                setPreview(payload);
                setSaveKey(crypto.randomUUID());
                const audience = await fetch(`/api/admin/communications?view=audience&audience=${encodeURIComponent(audienceKey)}`).then((response) => response.json());
                setSummary(audience.summary ?? null);
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "Unable to preview.");
              }
            }}>
              <h2 className="font-display">{current === "schedule" ? "Schedule" : "Compose"}</h2>
              <p className="comm-muted">The preview below is the SMS text a recipient would receive. Nothing is sent.</p>
              <label className="comm-field">Internal title<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} /></label>
              <label className="comm-field">Subject<input value={subject} onChange={(event) => { setSubject(event.target.value); setPreview(null); setSaveKey(""); }} maxLength={120} /></label>
              <label className="comm-field">Message<textarea value={body} onChange={(event) => { setBody(event.target.value); setPreview(null); setSaveKey(""); }} required rows={5} maxLength={1000} /></label>
              <label className="comm-field">Audience
                <select value={audienceKey} onChange={(event) => setAudienceKey(event.target.value)}>
                  {(audiences.length ? audiences : [{ key: "members", label: "All eligible church members" }]).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                </select>
              </label>
              <div className="comm-checks">
                {["sms", "push", "email", "whatsapp"].map((channel) => (
                  <label key={channel}><input type="checkbox" checked={channels.includes(channel)} onChange={(event) => setChannels(event.target.checked ? [...channels, channel] : channels.filter((item) => item !== channel))} />{channel === "whatsapp" ? "WhatsApp" : channel === "sms" ? "SMS" : channel[0].toUpperCase() + channel.slice(1)}</label>
                ))}
              </div>
              <p className="comm-muted">A channel is saved with the draft only. Nothing is sent, and one channel does not fall back to another.</p>
              {current === "schedule" ? <label className="comm-field">Denver date and time<input type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} /></label> : null}
              <button className="comm-button" type="submit">Preview message</button>
              <button className="comm-button secondary" type="button" disabled={!preview || !saveKey} onClick={() => {
                if (saving.current || !saveKey) return;
                saving.current = true;
                const key = saveKey;
                void post("save", {
                  idempotencyKey: key,
                  title, subject, body, audienceKey, channels,
                  requestedStatus: current === "schedule" ? "scheduled" : "draft",
                  scheduledFor: when,
                }).then((payload) => {
                  setPreview(null);
                  setSaveKey("");
                  setError(payload.duplicate ? "This draft was already saved. Preview again before saving another copy." : role === "ministry_leader" ? "Submitted for approval. It will not be sent." : "Saved. It will not be sent. Preview again before saving another copy.");
                }).catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to save.")).finally(() => { saving.current = false; });
              }}>{role === "ministry_leader" ? "Submit for approval" : "Save without sending"}</button>
              {preview ? <MessagePreview preview={preview} summary={summary} /> : null}
            </form>
          ) : null}
          {current === "schedule" ? <Campaigns data={data} canApprove={canApprove} onAction={campaignAction} /> : null}
          {current === "audience" ? <Audience data={data} audienceKey={audienceKey} onChange={setAudienceKey} /> : null}
          {current === "templates" ? <Templates data={data} canEdit={canManageTemplates} onError={setError} /> : null}
          {current === "history" || current === "delivery" ? <History data={data} canApprove={canApprove} onAction={campaignAction} /> : null}
          {current === "consent" ? <Consent data={data} query={query} onQuery={setQuery} /> : null}
          {current === "usage" ? <Usage data={data} /> : null}
          {current === "settings" && canEditSettings ? (
            <form className="comm-panel" onSubmit={(event) => {
              event.preventDefault();
              void post("settings", { spendLimitCents: Number(limit) }).then(() => setError("Spending limit saved. Sending is still off.")).catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to save."));
            }}>
              <h2 className="font-display">Settings</h2>
              <p className="comm-muted">Role: {role}. Bulk transmission and the scheduler remain off. {canApprove ? "You can approve drafts." : ""}</p>
              <label className="comm-field">SMS spending limit in cents<input inputMode="numeric" value={limit} onChange={(event) => setLimit(event.target.value)} /></label>
              <button className="comm-button" type="submit">Save limit</button>
            </form>
          ) : null}
        </div>
        <nav className="comm-dock" aria-label="Communications">
          {more ? (
            <div className="comm-sheet">
              <Link href="/">Return to Church App</Link>
              {NAV.filter(([key]) => !DOCK.includes(key as typeof DOCK[number])).map(([key, label]) => <Link key={key} href={href(key)} onClick={() => setMore(false)}>{label}</Link>)}
            </div>
          ) : null}
          <div className="comm-dock-tabs">
            {DOCK.map((key) => {
              const label = NAV.find(([value]) => value === key)?.[1] ?? key;
              return <Link key={key || "overview"} className="comm-dock-tab" href={href(key)} aria-current={current === key && !more ? "page" : undefined} onClick={() => setMore(false)}>{label}</Link>;
            })}
            <button type="button" className="comm-dock-tab" aria-expanded={more} onClick={() => setMore((value) => !value)}>More</button>
          </div>
        </nav>
      </div>
    </div>
  );
}

function Overview({ data }: { data: Record<string, unknown> }) {
  const channels = data.channels as Record<string, string> | undefined;
  return (
    <>
      <div className="comm-actions">
        <Link className="comm-action" href="/admin/communications?section=compose">Compose</Link>
        <Link className="comm-action" href="/admin/communications?section=schedule">Schedule</Link>
        <Link className="comm-action" href="/admin/communications?section=audience">Audience</Link>
        <Link className="comm-action" href="/admin/communications?section=templates">Templates</Link>
      </div>
      <SaveChurchContact variant="comm" />
      <section className="comm-panel">
        <h2 className="font-display">Sending status</h2>
        <p>Bulk SMS is off. Scheduled delivery is off. Opted-out numbers on file: {String(data.optedOut ?? 0)}.</p>
        <ul className="comm-list">
          {channels ? Object.entries(channels).map(([key, value]) => <li key={key}><strong>{key}</strong><br />{value}</li>) : null}
        </ul>
      </section>
    </>
  );
}

function MessagePreview({ preview, summary }: { preview: Preview; summary: Summary | null }) {
  return (
    <div className="comm-panel">
      <h2 className="font-display">Recipient preview</h2>
      <p className="comm-preview">{preview.body}</p>
      <p>Encoding: {preview.encoding}</p>
      <p>Segments: {preview.segments}</p>
      <p>The subject is kept for email and is not inserted into the SMS.</p>
      <p>Estimated cost for one SMS: ${preview.estimatedUsd.toFixed(4)}</p>
      {summary ? <p>Estimated audience cost: ${(summary.eligibleSms * preview.estimatedUsd).toFixed(4)}</p> : null}
      <p className="comm-muted">{preview.estimateNote}</p>
      {summary ? (
        <>
          <p>Selected people: {summary.selected}</p>
          <p>Eligible for SMS: {summary.eligibleSms}</p>
          <p>Opted out: {summary.optedOut}</p>
          <p>Missing phone: {summary.missingPhone}</p>
          <p>Missing email: {summary.missingEmail}</p>
        </>
      ) : null}
    </div>
  );
}

function Audience({ data, audienceKey, onChange }: { data: Record<string, unknown>; audienceKey: string; onChange: (value: string) => void }) {
  const audiences = Array.isArray(data.audiences) ? data.audiences as { key: string; label: string }[] : [];
  const summary = data.summary as Summary | undefined;
  return (
    <section className="comm-panel">
      <h2 className="font-display">Audience</h2>
      <p className="comm-muted">Ministry enrollment is not SMS consent. People are counted once.</p>
      <label className="comm-field">Group
        <select value={audienceKey} onChange={(event) => onChange(event.target.value)}>
          {audiences.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
      </label>
      {summary ? (
        <div>
          <p>Selected people: {summary.selected}</p>
          <p>Eligible for SMS: {summary.eligibleSms}</p>
          <p>Opted out: {summary.optedOut}</p>
          <p>Missing phone: {summary.missingPhone}</p>
          <p>Missing email: {summary.missingEmail}</p>
          <p>Estimated SMS cost at one segment each: ${summary.estimatedUsd.toFixed(4)}</p>
          <p className="comm-muted">Open Compose to see the exact message, encoding, and segment count. This estimate is not a sent message.</p>
        </div>
      ) : null}
    </section>
  );
}

function Templates({ data, canEdit, onError }: { data: Record<string, unknown>; canEdit: boolean; onError: (value: string) => void }) {
  const templates = Array.isArray(data.templates) ? data.templates as { key: string; title: string; subject: string; body: string }[] : [];
  const [selected, setSelected] = useState(templates[0]?.key ?? "sunday");
  const signature = templates.map((item) => `${item.key}:${item.body}`).join("|");
  const current = templates.find((item) => item.key === selected) ?? templates[0];
  const [title, setTitle] = useState(current?.title ?? "");
  const [subject, setSubject] = useState(current?.subject ?? "");
  const [body, setBody] = useState(current?.body ?? "");
  useEffect(() => {
    const next = templates.find((item) => item.key === selected) ?? templates[0];
    if (!next) return;
    setTitle(next.title);
    setSubject(next.subject);
    setBody(next.body);
  }, [selected, signature]);
  return (
    <form className="comm-panel" onSubmit={(event) => {
      event.preventDefault();
      void fetch("/api/admin/communications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "template", key: selected, title, subject, body }) })
        .then((response) => response.json())
        .then((payload) => onError(payload.error ?? "Template saved."))
        .catch(() => onError("Unable to save the template."));
    }}>
      <h2 className="font-display">Templates</h2>
      <label className="comm-field">Template
        <select value={selected} onChange={(event) => setSelected(event.target.value)}>
          {templates.map((item) => <option key={item.key} value={item.key}>{item.title}</option>)}
        </select>
      </label>
      <label className="comm-field">Title<input value={title} onChange={(event) => setTitle(event.target.value)} disabled={!canEdit} /></label>
      <label className="comm-field">Subject<input value={subject} onChange={(event) => setSubject(event.target.value)} disabled={!canEdit} /></label>
      <label className="comm-field">Message<textarea rows={5} value={body} onChange={(event) => setBody(event.target.value)} disabled={!canEdit} /></label>
      {canEdit ? <button className="comm-button" type="submit">Save template</button> : <p className="comm-muted">You can use these templates. An administrator saves changes.</p>}
    </form>
  );
}

function Campaigns({ data, canApprove, onAction }: { data: Record<string, unknown>; canApprove: boolean; onAction: (action: "cancel" | "approve", id: string) => void }) {
  const rows = (Array.isArray(data.recentCampaigns) ? data.recentCampaigns : Array.isArray(data.campaigns) ? data.campaigns : []) as { id: string; title: string; status: string; scheduledFor: string | null }[];
  return (
    <section className="comm-panel">
      <h2 className="font-display">Prepared messages</h2>
      <p className="comm-muted">A scheduled message stays here until delivery is separately authorized. It has not been submitted to a provider.</p>
      <ul className="comm-list">
        {rows.length === 0 ? <li>No prepared messages yet.</li> : rows.map((row) => (
          <li key={row.id}>
            <strong>{row.title}</strong>
            <p>Status: {row.status}</p>
            {row.scheduledFor ? <p>Denver schedule stored as {new Date(row.scheduledFor).toLocaleString("en-US", { timeZone: "America/Denver" })}</p> : null}
            {row.status === "draft" || row.status === "scheduled" || row.status === "pending_approval" ? <button className="comm-button secondary" type="button" onClick={() => onAction("cancel", row.id)}>Cancel</button> : null}
            {canApprove && row.status === "pending_approval" ? <button className="comm-button" type="button" onClick={() => onAction("approve", row.id)}>Approve without sending</button> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function History({ data, canApprove, onAction }: { data: Record<string, unknown>; canApprove: boolean; onAction: (action: "cancel" | "approve", id: string) => void }) {
  const messages = Array.isArray(data.messages) ? data.messages as { id: string; purpose: string; status: string; phone: string; messageSid: string | null; segments: number; errorCode: string | null; deliveredAt: string | null; sentAt: string | null }[] : [];
  return (
    <section className="comm-panel">
      <h2 className="font-display">Delivery history</h2>
      <p className="comm-muted">Sent and delivered are separate. A carrier acceptance is not delivery.</p>
      <ul className="comm-list">
        {messages.length === 0 ? <li>No SMS deliveries have been recorded.</li> : messages.map((row) => (
          <li key={row.id}>
            <strong>{row.purpose}</strong>
            <p>Status: {row.status}</p>
            <p>Recipient: {row.phone}</p>
            <p>Provider reference: {row.messageSid ?? "Not assigned"}</p>
            <p>Segments: {row.segments}</p>
            {row.errorCode ? <p>Error: {row.errorCode}</p> : null}
          </li>
        ))}
      </ul>
      <Campaigns data={data} canApprove={canApprove} onAction={onAction} />
    </section>
  );
}

function Consent({ data, query, onQuery }: { data: Record<string, unknown>; query: string; onQuery: (value: string) => void }) {
  const records = Array.isArray(data.records) ? data.records as { id: string; name: string; phone: string; status: string; purposes: string; source: string; consentedAt: string | null; changedAt: string | null; optOuts: string[]; renewal: string }[] : [];
  return (
    <section className="comm-panel">
      <h2 className="font-display">Consent</h2>
      <label className="comm-field">Search name or phone<input value={query} onChange={(event) => onQuery(event.target.value)} /></label>
      <p><a href="/sms-consent">Open the consent form</a> for a person who wants to opt in again.</p>
      <ul className="comm-list">
        {records.map((row) => (
          <li key={row.id}>
            <strong>{row.name}</strong>
            <p>{row.phone}</p>
            <p>{row.status}</p>
            <p>{row.purposes}</p>
            <p>Source: {row.source}</p>
            <p>Consent date: {row.consentedAt ? new Date(row.consentedAt).toLocaleString("en-US", { timeZone: "America/Denver" }) : "None"}</p>
            <p>Latest change: {row.changedAt ? new Date(row.changedAt).toLocaleString("en-US", { timeZone: "America/Denver" }) : "None"}</p>
            <p>Opt-out history: {row.optOuts?.length ? row.optOuts.map((value) => new Date(value).toLocaleString("en-US", { timeZone: "America/Denver" })).join(", ") : "None"}</p>
            <p className="comm-muted">{row.renewal}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Usage({ data }: { data: Record<string, unknown> }) {
  return (
    <section className="comm-panel">
      <h2 className="font-display">Usage</h2>
      <p>Prepared: {String(data.prepared ?? 0)}</p>
      <p>Queued: {String(data.queued ?? 0)}</p>
      <p>Sent: {String(data.sent ?? 0)}</p>
      <p>Delivered: {String(data.delivered ?? 0)}</p>
      <p>Undelivered: {String(data.undelivered ?? 0)}</p>
      <p>Failed: {String(data.failed ?? 0)}</p>
      <p>Suppressed: {String(data.suppressed ?? 0)}</p>
      <p>Opt-outs: {String(data.optedOut ?? 0)}</p>
      <p>SMS segments: {String(data.segments ?? 0)}</p>
      <p>Estimated cost: ${Number(data.estimatedUsd ?? 0).toFixed(4)}</p>
      <p>Actual cost: {String(data.actualCost ?? "Not reported")}</p>
    </section>
  );
}

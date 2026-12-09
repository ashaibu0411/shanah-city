"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./communications.css";

const SECTIONS = ["", "compose", "schedule", "audience", "templates", "history", "consent", "delivery", "usage", "settings", "sms", "push", "email", "whatsapp"] as const;
const DOCK = ["", "compose", "audience", "history"] as const;
const MORE = ["schedule", "templates", "consent", "delivery", "usage", "settings", "sms", "push", "email", "whatsapp"] as const;

type Preview = { body: string; segments: number; encoding: string; estimatedUsd: number; estimateNote: string };
type Summary = { selected: number; eligibleSms: number; optedOut: number; missingPhone: number; missingEmail: number; estimatedUsd: number };

const CHANNEL_COPY: Record<string, { name: string; short: string; detail: string }> = {
  sms: { name: "SMS", short: "Bulk sending is off", detail: "Documented consent is required. This center can prepare a message, and it does not transmit bulk SMS." },
  push: { name: "Push notifications", short: "Existing schedules stay in place", detail: "Push schedules already in the app stay where they are. This center does not send them." },
  email: { name: "Email", short: "Existing email stays in place", detail: "Church email continues on its current path. This center does not send email." },
  whatsapp: { name: "WhatsApp", short: "Not sent from here", detail: "WhatsApp remains on its current setup. Choosing it on a draft does not send a WhatsApp message." },
};

export default function CommunicationsWorkspace({ section, role, canApprove, canEditSettings, canManageTemplates }: { section: string; role: string; canApprove: boolean; canEditSettings: boolean; canManageTemplates: boolean }) {
  const [more, setMore] = useState(false);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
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
  const current = (SECTIONS as readonly string[]).includes(section) ? section : "";
  const href = (key: string) => (key ? `/admin/communications?section=${key}` : "/admin/communications");

  useLayoutEffect(() => {
    document.body.setAttribute("data-communications-workspace", "true");
    return () => document.body.removeAttribute("data-communications-workspace");
  }, []);

  useEffect(() => {
    const view = current === "delivery" ? "history" : current === "audience" || current === "templates" || current === "history" || current === "consent" || current === "usage" ? current : "overview";
    const audience = current === "audience" ? `&audience=${encodeURIComponent(audienceKey)}` : "";
    const search = current === "consent" ? `&q=${encodeURIComponent(query)}` : "";
    setLoading(true);
    void fetch(`/api/admin/communications?view=${view}${audience}${search}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => {
        setError(payload.error ?? "");
        setData(payload);
        if (payload.summary) setSummary(payload.summary);
      })
      .catch(() => setError("Unable to load communications."))
      .finally(() => setLoading(false));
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

  const audiences = Array.isArray(data.audiences) ? data.audiences as { key: string; label: string }[] : [];
  const moreCurrent = more || (MORE as readonly string[]).includes(current);
  const side = [
    ["", "Overview"],
    ["compose", "Compose"],
    ["schedule", "Schedule"],
    ["audience", "Audience"],
    ["templates", "Templates"],
    ["history", "Message history"],
    ["consent", "Consent"],
    ["delivery", "Delivery reports"],
    ["usage", "Usage"],
    ...(canEditSettings ? [["settings", "Settings"]] : []),
  ] as const;

  return (
    <div className="comm-shell">
      <nav className="comm-side" aria-label="Communications">
        <p>Communications</p>
        {side.map(([key, label]) => (
          <Link key={key || "overview"} href={href(key)} aria-current={current === key ? "page" : undefined}>{label}</Link>
        ))}
        <Link className="comm-app-return" href="/">← Church App</Link>
      </nav>
      <div className="comm-column">
        <div className="comm-scroll">
          {current === "" ? <Dashboard href={href} data={data} loading={loading} error={error} canEditSettings={canEditSettings} /> : <Link className="comm-back" href={href("")}>← Overview</Link>}
          {error && current !== "" ? <p className="comm-alert" role="alert">{error}</p> : null}
          {current === "compose" || current === "schedule" ? (
            <form className="comm-page" onSubmit={async (event) => {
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
              <h2>{current === "schedule" ? "Schedule" : "Compose"}</h2>
              <p className="comm-muted">The preview is the exact SMS. Nothing is sent.</p>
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
                  <label key={channel}><input type="checkbox" checked={channels.includes(channel)} onChange={(event) => setChannels(event.target.checked ? [...channels, channel] : channels.filter((item) => item !== channel))} />{CHANNEL_COPY[channel]?.name ?? channel}</label>
                ))}
              </div>
              <p className="comm-muted">A selected channel is saved with the draft. One channel does not fall back to another.</p>
              {current === "schedule" ? <label className="comm-field">Denver date and time<input type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} /></label> : null}
              <button className="comm-button" type="submit">Preview message</button>
              <button className="comm-button secondary" type="button" disabled={!preview || !saveKey} onClick={() => {
                if (saving.current || !saveKey) return;
                saving.current = true;
                void post("save", {
                  idempotencyKey: saveKey,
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
          {current === "schedule" ? <Campaigns data={data} loading={loading} canApprove={canApprove} onAction={campaignAction} /> : null}
          {current === "audience" ? <Audience data={data} loading={loading} audienceKey={audienceKey} onChange={setAudienceKey} /> : null}
          {current === "templates" ? <Templates data={data} loading={loading} canEdit={canManageTemplates} onError={setError} /> : null}
          {current === "history" || current === "delivery" ? <History data={data} loading={loading} canApprove={canApprove} onAction={campaignAction} delivery={current === "delivery"} /> : null}
          {current === "consent" ? <Consent data={data} loading={loading} query={query} onQuery={setQuery} /> : null}
          {current === "usage" ? <Usage data={data} loading={loading} /> : null}
          {CHANNEL_COPY[current] ? <ChannelPage id={current} /> : null}
          {current === "settings" ? (
            <form className="comm-page" onSubmit={(event) => {
              event.preventDefault();
              void post("settings", { spendLimitCents: Number(limit) }).then(() => setError("Spending limit saved. Sending is still off.")).catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to save."));
            }}>
              <h2>Settings</h2>
              <p className="comm-muted">Role: {role}. Bulk transmission and scheduled delivery remain off. {canApprove ? "You can approve drafts." : ""}</p>
              {canEditSettings ? (
                <>
                  <label className="comm-field">SMS spending limit in cents<input inputMode="numeric" value={limit} onChange={(event) => setLimit(event.target.value)} /></label>
                  <button className="comm-button" type="submit">Save limit</button>
                </>
              ) : <p className="comm-muted">The Senior Pastor sets the spending limit.</p>}
            </form>
          ) : null}
        </div>
        {more ? <button type="button" className="comm-backdrop" aria-label="Close communications menu" onClick={() => setMore(false)} /> : null}
        {more ? (
          <div className="comm-sheet">
            <Link className="comm-row" href="/" onClick={() => setMore(false)}><Icon name="church" /><span>Church App</span></Link>
            {MORE.filter((key) => key !== "settings" || canEditSettings).map((key) => (
              <Link key={key} className="comm-row" href={href(key)} onClick={() => setMore(false)}><Icon name={key} /><span>{labelFor(key)}</span></Link>
            ))}
            <a className="comm-row" href="/api/church-contact"><Icon name="contact" /><span>Save Church Contact</span></a>
          </div>
        ) : null}
        <nav className="comm-dock" aria-label="Communications">
          <div className="comm-dock-tabs">
            {DOCK.map((key) => (
              <Link key={key || "overview"} className="comm-dock-tab" href={href(key)} aria-current={current === key && !more ? "page" : undefined} onClick={() => setMore(false)}>
                <Icon name={key || "overview"} />
                <span>{key ? labelFor(key) : "Overview"}</span>
              </Link>
            ))}
            <button type="button" className="comm-dock-tab" aria-expanded={more} aria-current={moreCurrent ? "page" : undefined} onClick={() => setMore((value) => !value)}>
              <Icon name="more" />
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

function labelFor(key: string) {
  const labels: Record<string, string> = {
    compose: "Compose", schedule: "Schedule", audience: "Audience", templates: "Templates", history: "History",
    consent: "Consent", delivery: "Delivery", usage: "Usage", settings: "Settings", sms: "SMS", push: "Push", email: "Email", whatsapp: "WhatsApp",
  };
  return labels[key] ?? key;
}

function Icon({ name }: { name: string }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (name === "compose") return <svg {...common}><path d="M4 20h4l10-10-4-4L4 16z" /><path d="M13 7l4 4" /></svg>;
  if (name === "schedule") return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M12 8v5l3 2" /></svg>;
  if (name === "audience") return <svg {...common}><circle cx="9" cy="9" r="3" /><circle cx="16" cy="10" r="2" /><path d="M4 18c1-3 3-4 5-4s4 1 5 4" /><path d="M14 18c.4-1.6 1.4-2.6 3-3" /></svg>;
  if (name === "templates") return <svg {...common}><path d="M7 4h8l4 4v12H7z" /><path d="M15 4v4h4" /></svg>;
  if (name === "overview") return <svg {...common}><path d="M4 10.5 12 4l8 6.5V20H4z" /><path d="M10 20v-6h4v6" /></svg>;
  if (name === "history" || name === "delivery") return <svg {...common}><path d="M4 12a8 8 0 1 0 2-5" /><path d="M4 4v4h4" /><path d="M12 8v5l3 2" /></svg>;
  if (name === "more") return <svg {...common}><circle cx="6" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="18" cy="12" r="1" /></svg>;
  if (name === "consent") return <svg {...common}><path d="M12 3 6 6v5c0 4 2.5 7 6 8 3.5-1 6-4 6-8V6z" /></svg>;
  if (name === "usage" || name === "settings") return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></svg>;
  if (name === "contact") return <svg {...common}><circle cx="12" cy="8" r="3" /><path d="M6 19c1.2-3 3-4 6-4s4.8 1 6 4" /></svg>;
  if (name === "church") return <svg {...common}><path d="M4 20V10l8-6 8 6v10" /><path d="M10 20v-6h4v6" /></svg>;
  if (name === "sms") return <svg {...common}><path d="M5 6h14v9H8l-3 3z" /></svg>;
  if (name === "push") return <svg {...common}><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" /><path d="M10 18a2 2 0 0 0 4 0" /></svg>;
  if (name === "email") return <svg {...common}><path d="M4 6h16v12H4z" /><path d="m4 7 8 6 8-6" /></svg>;
  if (name === "whatsapp") return <svg {...common}><path d="M6 18l1.2-3A7 7 0 1 1 9 17.8z" /></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="8" /></svg>;
}

function Dashboard({ href, data, loading, error, canEditSettings }: { href: (key: string) => string; data: Record<string, unknown>; loading: boolean; error: string; canEditSettings: boolean }) {
  const deliveries = data.deliveries as Record<string, number> | undefined;
  const delivered = deliveries?.delivered ?? 0;
  const failed = deliveries?.failed ?? 0;
  const optedOut = typeof data.optedOut === "number" ? data.optedOut : 0;
  const ready = !loading && !error && deliveries;
  return (
    <>
      <section className="comm-hero">
        <div className="comm-hero-top">
          <Link className="comm-app-return" href="/" aria-label="Church App">←</Link>
          <p className="comm-kicker">SHANAH CITY</p>
          <Link className="comm-icon-button" href={href("settings")} aria-label="Settings"><Icon name="settings" /></Link>
        </div>
        <h1 className="font-display">Communications</h1>
        <div className="comm-status-row">
          <span>{loading ? "Checking SMS" : data.transmissionEnabled ? "SMS sending is on" : "SMS not sending"}</span>
          <span className="comm-chip">Review</span>
        </div>
        <div className="comm-actions">
          {(["compose", "schedule", "audience", "templates"] as const).map((key) => (
            <Link key={key} className="comm-action" href={href(key)}>
              <span className="comm-orb"><Icon name={key} /></span>
              <span>{labelFor(key)}</span>
            </Link>
          ))}
        </div>
      </section>
      {error ? <p className="comm-alert" role="alert">{error}</p> : null}
      <section className="comm-panel">
        <h2 className="font-display">Messaging activity</h2>
        {loading ? <p className="comm-muted" style={{ padding: "0 14px 12px" }}>Loading activity</p> : null}
        {ready ? (
          <>
            <div className="comm-stats">
              <p className="comm-stat"><strong>{delivered}</strong><span>Delivered</span></p>
              <p className="comm-stat"><strong>{failed}</strong><span>Failed</span></p>
              <p className="comm-stat"><strong>{optedOut}</strong><span>Opted out</span></p>
            </div>
            {delivered === 0 && failed === 0 && optedOut === 0 ? <p className="comm-muted" style={{ padding: "0 14px 12px" }}>No delivery activity yet.</p> : null}
          </>
        ) : null}
      </section>
      <section className="comm-panel">
        <h2 className="font-display">Channels</h2>
        {Object.entries(CHANNEL_COPY).map(([key, item]) => (
          <Link key={key} className="comm-row" href={href(key)}>
            <span className="comm-row-icon"><Icon name={key} /></span>
            <span className="comm-row-copy"><p>{item.name}</p><small>{item.short}</small></span>
            <span className="comm-chevron" aria-hidden="true">›</span>
          </Link>
        ))}
      </section>
      <section className="comm-panel">
        <h2 className="font-display">Manage</h2>
        {([
          ["history", "Message history", "Sent and delivered stay separate"],
          ["consent", "Consent and subscriptions", "Search opt-ins and opt-outs"],
          ["delivery", "Delivery reports", "Provider status for each text"],
          ["usage", "Usage and spending limits", "Segments and estimated cost"],
        ] as const).map(([key, label, detail]) => (
          <Link key={key} className="comm-row" href={href(key)}>
            <span className="comm-row-icon"><Icon name={key} /></span>
            <span className="comm-row-copy"><p>{label}</p><small>{detail}</small></span>
            <span className="comm-chevron" aria-hidden="true">›</span>
          </Link>
        ))}
        <a className="comm-row" href="/api/church-contact">
          <span className="comm-row-icon"><Icon name="contact" /></span>
          <span className="comm-row-copy"><p>Save Church Contact</p><small>Your phone asks before saving SHANAH CITY</small></span>
          <span className="comm-chevron" aria-hidden="true">›</span>
        </a>
        <Link className="comm-row" href={href("settings")}>
          <span className="comm-row-icon"><Icon name="settings" /></span>
          <span className="comm-row-copy"><p>Communication settings</p><small>Spending limit and review mode</small></span>
          <span className="comm-chevron" aria-hidden="true">›</span>
        </Link>
      </section>
    </>
  );
}

function ChannelPage({ id }: { id: string }) {
  const item = CHANNEL_COPY[id];
  return (
    <section className="comm-page">
      <h2>{item.name}</h2>
      <p>{item.detail}</p>
      <p className="comm-muted">{item.short}</p>
    </section>
  );
}

function MessagePreview({ preview, summary }: { preview: Preview; summary: Summary | null }) {
  return (
    <div className="comm-page">
      <h2>Recipient preview</h2>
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

function Audience({ data, loading, audienceKey, onChange }: { data: Record<string, unknown>; loading: boolean; audienceKey: string; onChange: (value: string) => void }) {
  const audiences = Array.isArray(data.audiences) ? data.audiences as { key: string; label: string }[] : [];
  const summary = data.summary as Summary | undefined;
  return (
    <section className="comm-page">
      <h2>Audience</h2>
      <p className="comm-muted">Ministry enrollment is not SMS consent. People are counted once.</p>
      <label className="comm-field">Group
        <select value={audienceKey} onChange={(event) => onChange(event.target.value)}>
          {audiences.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
      </label>
      {loading ? <p>Loading audience</p> : null}
      {summary ? (
        <div>
          <p>Selected people: {summary.selected}</p>
          <p>Eligible for SMS: {summary.eligibleSms}</p>
          <p>Opted out: {summary.optedOut}</p>
          <p>Missing phone: {summary.missingPhone}</p>
          <p>Missing email: {summary.missingEmail}</p>
          <p>Estimated SMS cost at one segment each: ${summary.estimatedUsd.toFixed(4)}</p>
          <p className="comm-muted">Open Compose to see the exact message. This estimate is not a sent message.</p>
        </div>
      ) : null}
    </section>
  );
}

function Templates({ data, loading, canEdit, onError }: { data: Record<string, unknown>; loading: boolean; canEdit: boolean; onError: (value: string) => void }) {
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
    <form className="comm-page" onSubmit={(event) => {
      event.preventDefault();
      void fetch("/api/admin/communications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "template", key: selected, title, subject, body }) })
        .then((response) => response.json())
        .then((payload) => onError(payload.error ?? "Template saved."))
        .catch(() => onError("Unable to save the template."));
    }}>
      <h2>Templates</h2>
      {loading && templates.length === 0 ? <p>Loading templates</p> : null}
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

function Campaigns({ data, loading, canApprove, onAction }: { data: Record<string, unknown>; loading: boolean; canApprove: boolean; onAction: (action: "cancel" | "approve", id: string) => void }) {
  const rows = (Array.isArray(data.recentCampaigns) ? data.recentCampaigns : Array.isArray(data.campaigns) ? data.campaigns : []) as { id: string; title: string; status: string; scheduledFor: string | null }[];
  return (
    <section className="comm-page">
      <h2>Prepared messages</h2>
      <p className="comm-muted">A scheduled message stays here until delivery is separately authorized.</p>
      {loading && rows.length === 0 ? <p>Loading prepared messages</p> : null}
      <ul className="comm-list">
        {!loading && rows.length === 0 ? <li>No prepared messages yet.</li> : rows.map((row) => (
          <li key={row.id}>
            <strong>{row.title}</strong>
            <p>Status: {row.status}</p>
            {row.scheduledFor ? <p>Denver time: {new Date(row.scheduledFor).toLocaleString("en-US", { timeZone: "America/Denver" })}</p> : null}
            {row.status === "draft" || row.status === "scheduled" || row.status === "pending_approval" ? <button className="comm-button secondary" type="button" onClick={() => onAction("cancel", row.id)}>Cancel</button> : null}
            {canApprove && row.status === "pending_approval" ? <button className="comm-button" type="button" onClick={() => onAction("approve", row.id)}>Approve without sending</button> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function History({ data, loading, canApprove, onAction, delivery }: { data: Record<string, unknown>; loading: boolean; canApprove: boolean; onAction: (action: "cancel" | "approve", id: string) => void; delivery: boolean }) {
  const messages = Array.isArray(data.messages) ? data.messages as { id: string; purpose: string; status: string; phone: string; messageSid: string | null; segments: number; errorCode: string | null }[] : [];
  return (
    <section className="comm-page">
      <h2>{delivery ? "Delivery reports" : "Message history"}</h2>
      <p className="comm-muted">Sent and delivered are separate. A carrier acceptance is not delivery.</p>
      {loading && messages.length === 0 ? <p>Loading messages</p> : null}
      <ul className="comm-list">
        {!loading && messages.length === 0 ? <li>No SMS deliveries have been recorded.</li> : messages.map((row) => (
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
      <Campaigns data={data} loading={loading} canApprove={canApprove} onAction={onAction} />
    </section>
  );
}

function Consent({ data, loading, query, onQuery }: { data: Record<string, unknown>; loading: boolean; query: string; onQuery: (value: string) => void }) {
  const records = Array.isArray(data.records) ? data.records as { id: string; name: string; phone: string; status: string; purposes: string; source: string; consentedAt: string | null; changedAt: string | null; optOuts: string[]; renewal: string }[] : [];
  return (
    <section className="comm-page">
      <h2>Consent and subscriptions</h2>
      <label className="comm-field">Search name or phone<input value={query} onChange={(event) => onQuery(event.target.value)} /></label>
      <p><a href="/sms-consent">Open the consent form</a> for a person who wants to opt in again.</p>
      {loading ? <p>Loading consent</p> : null}
      {!loading && records.length === 0 ? <p>No matching consent records.</p> : null}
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

function Usage({ data, loading }: { data: Record<string, unknown>; loading: boolean }) {
  return (
    <section className="comm-page">
      <h2>Usage and spending</h2>
      {loading && data.prepared === undefined ? <p>Loading usage</p> : null}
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

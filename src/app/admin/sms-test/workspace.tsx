"use client";

import { useEffect, useState } from "react";

const categories = [
  ["announcement", "Church announcement"],
  ["service_reminder", "Service reminder"],
  ["event_reminder", "Upcoming event"],
  ["ministry_update", "Ministry update"],
  ["visitor_followup", "Visitor follow-up"],
  ["kids_checkin", "Kids check-in"],
  ["kids_checkout", "Kids checkout"],
  ["kids_contact", "Kids Ministry contact request"],
] as const;

type Preview = {
  body: string;
  phone: string;
  purpose: string;
  segments: number;
  encoding: string;
  consent: { consented: boolean; optedOut: boolean };
  estimatedUsd?: number;
  estimateNote?: string;
  notice?: string;
  messageSid?: string | null;
  status?: string;
  errorCode?: string | null;
  sent?: boolean;
};

type HistoryRow = {
  id: string;
  messageSid: string | null;
  phone: string;
  purpose: string;
  status: string;
  errorCode: string | null;
  queuedAt: string;
  deliveredAt: string | null;
};

export default function SmsPastorTest() {
  const [kind, setKind] = useState<string>("announcement");
  const [phone, setPhone] = useState("");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingEnabled, setSendingEnabled] = useState(false);
  const [sendKey, setSendKey] = useState("");
  const [confirmResend, setConfirmResend] = useState(false);
  const kids = kind.startsWith("kids_");
  const canSend = Boolean(sendingEnabled && sendKey && preview?.consent.consented && !preview.consent.optedOut && consentConfirmed && !loading && !sending);

  function loadHistory() {
    void fetch("/api/admin/sms-test")
      .then((response) => response.json())
      .then((data) => {
        setHistory(Array.isArray(data.messages) ? data.messages : []);
        setSendingEnabled(data.sendingEnabled === true);
      })
      .catch(() => setHistory([]));
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function prepare(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setPreview(null);
    setConfirmResend(false);
    const nextKey = crypto.randomUUID();
    setSendKey(nextKey);
    try {
      const response = await fetch("/api/admin/sms-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", kind, phone, title, detail, consentConfirmed }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Preview failed");
      setPreview(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Preview failed");
    } finally {
      setLoading(false);
    }
  }

  async function sendTest() {
    if (!canSend) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/sms-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", kind, phone, title, detail, consentConfirmed, idempotencyKey: confirmResend ? crypto.randomUUID() : sendKey, confirmResend }),
      });
      const data = await response.json();
      if (data?.body) setPreview(data);
      loadHistory();
      if (!response.ok) throw new Error(data.error ?? "The test message was not sent.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The test message was not sent.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-night-900">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-night-600">Shanah City · Senior Pastor</p>
        <h1 className="font-display text-3xl font-semibold">SMS test</h1>
        <p className="text-night-700">{sendingEnabled ? "Preview the message, confirm documented consent, then send one test yourself." : "Review one message before a live test. Nothing is sent from this page until sending is explicitly authorized."}</p>
      </header>
      {sendingEnabled ? (
        <section className="rounded-xl border border-night-900/15 bg-sand-100 p-4 text-sm text-night-800">
          <strong>One controlled test is ready.</strong> Send test message sends only the previewed text after documented consent is confirmed. Bulk messaging, automatic ministry texts, Finance texts, and Covenant Partner texts stay off.
        </section>
      ) : (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <strong>Test sending is locked.</strong> Automatic ministry texts and bulk sending stay off. Covenant fundraising texts are not included.
        </section>
      )}
      <form onSubmit={prepare} className="space-y-4 rounded-2xl border border-night-900/15 bg-white p-5">
        <label className="block space-y-1 text-sm font-semibold">Purpose
          <select className="w-full rounded-lg border p-3" value={kind} onChange={(event) => { setKind(event.target.value); setPreview(null); }}>
            {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm font-semibold">Recipient mobile number
          <input required type="tel" autoComplete="off" placeholder="(720) 555-0123" className="w-full rounded-lg border p-3" value={phone} onChange={(event) => { setPhone(event.target.value); setPreview(null); }} />
        </label>
        {!kids && <>
          <label className="block space-y-1 text-sm font-semibold">Subject
            <input required maxLength={70} className="w-full rounded-lg border p-3" value={title} onChange={(event) => { setTitle(event.target.value); setPreview(null); }} />
          </label>
          <label className="block space-y-1 text-sm font-semibold">Message
            <textarea required maxLength={240} rows={4} className="w-full rounded-lg border p-3" value={detail} onChange={(event) => { setDetail(event.target.value); setPreview(null); }} />
          </label>
        </>}
        {kids && <p className="rounded-lg bg-sand-100 p-3 text-sm">Kids Ministry texts use a fixed note to contact the desk. They do not include a child’s name, health details, or pickup code, and they do not replace an emergency call.</p>}
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1" checked={confirmResend} onChange={(event) => setConfirmResend(event.target.checked)} />
          <span>I am intentionally sending this same message again.</span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} />
          <span>I confirm this person has documented SMS consent for this purpose. Membership alone is not consent.</span>
        </label>
        <div className="flex flex-wrap gap-3">
          <button disabled={loading || sending} type="submit" className="rounded-xl bg-night-900 px-5 py-3 font-semibold text-sand-50 disabled:opacity-50">{loading ? "Preparing…" : "Preview message"}</button>
          <button type="button" disabled={!canSend} className="rounded-xl border border-night-900/20 px-5 py-3 font-semibold text-night-900 disabled:text-night-500 disabled:opacity-50" title={sendingEnabled ? "Sends only this previewed message." : "Sending stays off until you authorize a live test."} onClick={() => void sendTest()}>{sending ? "Sending…" : "Send test message"}</button>
        </div>
      </form>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
      {preview && <section className="space-y-3 rounded-xl border p-5">
        <h2 className="font-display text-xl font-semibold">Message preview</h2>
        <p className="whitespace-pre-wrap rounded-xl bg-sand-100 p-4 text-sm">{preview.body}</p>
        <p className="text-sm">Recipient: {preview.phone}</p>
        <p className="text-sm">Purpose: {preview.purpose}</p>
        <p className="text-sm">Segments: {preview.segments} ({preview.encoding})</p>
        <p className="text-sm">Estimated cost: {typeof preview.estimatedUsd === "number" ? `$${preview.estimatedUsd.toFixed(4)} before carrier fees` : "Not calculated"}</p>
        <p className="text-sm">The subject stays on the test record and is not repeated in the text.</p>
        <p className="text-sm">Documented consent: {preview.consent.consented ? "Yes" : "No"}</p>
        <p className="text-sm">Opted out: {preview.consent.optedOut ? "Yes" : "No"}</p>
        <p className="text-sm">Twilio Message SID: {preview.messageSid ?? "not created"}</p>
        <p className="text-sm">Delivery status: {preview.sent ? `${preview.status ?? "queued"} — carrier acceptance is not delivery` : "not sent"}</p>
        {preview.errorCode ? <p className="text-sm">Error: {preview.errorCode}</p> : null}
        {preview.notice ? <p className="text-sm">{preview.notice}</p> : null}
      </section>}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">Message history</h2>
        {history.length === 0 ? <p className="text-sm text-night-600">No SMS deliveries have been recorded.</p> : (
          <ul className="space-y-3">
            {history.map((row) => (
              <li key={row.id} className="rounded-xl border border-night-900/10 p-4 text-sm">
                <p className="font-semibold">{row.purpose} · {row.status}</p>
                <p>{row.phone}</p>
                <p>Message SID: {row.messageSid ?? "Not assigned"}</p>
                {row.errorCode ? <p>Error: {row.errorCode}</p> : null}
                <p className="text-night-600">Queued {new Date(row.queuedAt).toLocaleString()}{row.deliveredAt ? ` · Delivered ${new Date(row.deliveredAt).toLocaleString()}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

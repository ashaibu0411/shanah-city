"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  WEBSITE_INQUIRY_STATUS_LABELS,
  WEBSITE_INQUIRY_CATEGORY_LABELS,
  WEBSITE_INQUIRY_STATUSES,
  type WebsiteInquiryRecord,
  type WebsiteInquiryStatus,
} from "@/lib/website-inquiry-types";

export function WebsiteInquiriesPanel({ initialInquiryId }: { initialInquiryId?: string }) {
  const [inquiries, setInquiries] = useState<WebsiteInquiryRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<WebsiteInquiryStatus | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(initialInquiryId ?? null);
  const [replyDraft, setReplyDraft] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      const response = await fetch(`/api/admin/website-inquiries?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load inquiries.");
      setInquiries(data.inquiries ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load inquiries.");
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(
    () => inquiries.find((item) => item.id === selectedId) ?? null,
    [inquiries, selectedId],
  );

  useEffect(() => {
    if (!selected) return;
    setAdminNotes(selected.adminNotes ?? "");
  }, [selected]);

  function selectInquiry(id: string) {
    setSelectedId(id);
    const item = inquiries.find((row) => row.id === id);
    if (item && (item.status === "new" || !item.readAt)) {
      void fetch("/api/admin/website-inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, markRead: true }),
      }).then(() => void load());
    }
  }

  async function saveStatus(status: WebsiteInquiryStatus) {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/website-inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update status.");
      await load();
      setSelectedId(data.inquiry.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update status.");
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/website-inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, adminNotes }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save notes.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save notes.");
    } finally {
      setBusy(false);
    }
  }

  async function retryEmails() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/website-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry-emails", id: selected.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not retry emails.");
      setMessage(data.retried ? "Notification emails retried." : "Emails were already marked sent.");
      await load();
      setSelectedId(data.inquiry.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not retry emails.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/website-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reply", id: selected.id, body: replyDraft }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not send reply.");
      setReplyDraft("");
      setMessage(data.email?.sent ? "Reply email sent." : "Reply saved; email delivery failed or is not configured.");
      await load();
      setSelectedId(data.inquiry.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send reply.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="rounded-2xl border border-night-900/10 bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-night-500">Inbox</p>
            <h2 className="font-display text-xl font-semibold text-night-900">
              Website inquiries
              {unreadCount > 0 ? (
                <span className="ml-2 rounded-full bg-clay-500 px-2 py-0.5 text-xs font-bold text-white">{unreadCount} unread</span>
              ) : null}
            </h2>
          </div>
          <button type="button" onClick={() => void load()} className="rounded-lg border px-3 py-2 text-sm font-semibold">Refresh</button>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, subject…"
            className="min-h-11 flex-1 rounded-xl border border-night-900/15 px-3 py-2 text-sm"
            aria-label="Search inquiries"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as WebsiteInquiryStatus | "all")}
            className="min-h-11 rounded-xl border border-night-900/15 px-3 py-2 text-sm"
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {WEBSITE_INQUIRY_STATUSES.map((status) => (
              <option key={status} value={status}>{WEBSITE_INQUIRY_STATUS_LABELS[status]}</option>
            ))}
          </select>
        </div>

        {loading ? <p className="mt-4 text-sm text-night-600">Loading…</p> : null}
        <ul className="mt-4 max-h-[32rem] space-y-2 overflow-y-auto">
          {inquiries.map((item) => {
            const unread = item.status === "new" || !item.readAt;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => selectInquiry(item.id)}
                  className={`w-full rounded-xl border px-3 py-3 text-left transition ${selectedId === item.id ? "border-night-900/25 bg-sand-50" : "border-night-900/10 hover:bg-sand-50/70"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-sm font-semibold ${unread ? "text-night-900" : "text-night-700"}`}>{item.subject}</p>
                    <span className="shrink-0 text-[11px] font-semibold uppercase text-night-500">{WEBSITE_INQUIRY_STATUS_LABELS[item.status]}</span>
                  </div>
                  <p className="mt-1 text-xs text-night-600">{item.fullName} · {WEBSITE_INQUIRY_CATEGORY_LABELS[item.category]}</p>
                  <p className="mt-1 text-[11px] text-night-500">{new Date(item.submittedAt).toLocaleString()}</p>
                </button>
              </li>
            );
          })}
          {!loading && inquiries.length === 0 ? <li className="text-sm text-night-600">No inquiries match this filter.</li> : null}
        </ul>
      </section>

      <section className="rounded-2xl border border-night-900/10 bg-white p-4">
        {!selected ? (
          <p className="text-sm text-night-600">Select an inquiry to view details, update status, or reply by email.</p>
        ) : (
          <div className="space-y-4">
            <header>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-night-500">{WEBSITE_INQUIRY_CATEGORY_LABELS[selected.category]}</p>
              <h3 className="font-display text-2xl font-semibold text-night-900">{selected.subject}</h3>
              <p className="mt-1 text-sm text-night-600">{new Date(selected.submittedAt).toLocaleString()}</p>
            </header>

            <dl className="grid gap-2 text-sm">
              <div><dt className="font-semibold text-night-800">Name</dt><dd>{selected.fullName}</dd></div>
              {selected.organization ? <div><dt className="font-semibold text-night-800">Organization</dt><dd>{selected.organization}</dd></div> : null}
              <div><dt className="font-semibold text-night-800">Email</dt><dd><a className="text-clay-600 underline" href={`mailto:${selected.email}`}>{selected.email}</a></dd></div>
              {selected.phone ? <div><dt className="font-semibold text-night-800">Phone</dt><dd>{selected.phone}</dd></div> : null}
            </dl>

            <div>
              <p className="text-sm font-semibold text-night-800">Message</p>
              <p className="mt-2 whitespace-pre-wrap rounded-xl bg-sand-50 p-3 text-sm leading-relaxed text-night-800">{selected.message}</p>
            </div>

            <p className="text-xs text-night-500">
              Admin email: {selected.adminEmailStatus ?? "—"} · Acknowledgment: {selected.ackEmailStatus ?? "—"}
              {selected.replyEmailStatus ? ` · Reply: ${selected.replyEmailStatus}` : ""}
            </p>
            {(selected.adminEmailStatus !== "sent" || selected.ackEmailStatus !== "sent") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void retryEmails()}
                className="rounded-xl border border-night-900/15 px-3 py-2 text-xs font-semibold text-night-800"
              >
                Retry failed notification emails
              </button>
            )}

            <div className="flex flex-wrap gap-2">
              {WEBSITE_INQUIRY_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={busy || selected.status === status}
                  onClick={() => void saveStatus(status)}
                  className="rounded-full border border-night-900/15 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  {WEBSITE_INQUIRY_STATUS_LABELS[status]}
                </button>
              ))}
            </div>

            <label className="block text-sm font-semibold text-night-800">
              Internal notes
              <textarea rows={3} value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} className="mt-1 w-full rounded-xl border border-night-900/15 px-3 py-2 text-sm" />
            </label>
            <button type="button" disabled={busy} onClick={() => void saveNotes()} className="rounded-xl bg-night-900 px-4 py-2 text-sm font-semibold text-white">Save notes</button>

            <label className="block text-sm font-semibold text-night-800">
              Reply by email
              <textarea rows={5} value={replyDraft} onChange={(e) => setReplyDraft(e.target.value)} className="mt-1 w-full rounded-xl border border-night-900/15 px-3 py-2 text-sm" placeholder="Write your reply to the sender…" />
            </label>
            <button type="button" disabled={busy || replyDraft.trim().length < 2} onClick={() => void sendReply()} className="rounded-xl bg-clay-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Send reply email</button>

            {message ? <p className="text-sm text-night-700" role="status">{message}</p> : null}
          </div>
        )}
      </section>
    </div>
  );
}
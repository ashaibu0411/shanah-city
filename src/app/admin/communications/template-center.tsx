"use client";

import { useEffect, useState } from "react";
import { TWILIO_CONTENT_CONSOLE, WHATSAPP_TEMPLATE_CATALOG, WORKFLOW_REGISTRY, previewTemplate } from "@/lib/communications/template-catalog";

type TemplateRow = {
  key: string;
  ministry: string;
  category: string;
  title: string;
  body: string;
  status: string;
  providerSid: string | null;
  rejectionReason: string | null;
  workflowEnabled: boolean;
  lastSyncedAt: string | null;
  testStatus: string;
  categoryReason: string;
  priority: boolean;
  preview: string;
};

export function TemplateCenter({ canEdit, preview = false }: { canEdit: boolean; preview?: boolean }) {
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    const response = await fetch("/api/admin/communications?view=whatsapp-templates", { cache: "no-store" });
    const payload = await response.json();
    const templates = Array.isArray(payload.templates) ? payload.templates as TemplateRow[] : [];
    setRows(templates);
    setSelected((current) => current || templates[0]?.key || "");
    setLoading(false);
    return templates;
  }

  useEffect(() => {
    if (preview) {
      const templates = WHATSAPP_TEMPLATE_CATALOG.map((seed) => ({
        ...seed,
        status: "draft",
        providerSid: null,
        rejectionReason: null,
        workflowEnabled: false,
        lastSyncedAt: null,
        testStatus: "not_tested",
        preview: previewTemplate(seed.body, seed.samples),
      }));
      setRows(templates);
      setSelected(templates[0]?.key ?? "");
      setLoading(false);
      return;
    }
    void load().catch(() => setLoading(false));
  }, [preview]);

  const current = rows.find((row) => row.key === selected) ?? rows[0];
  useEffect(() => {
    if (!current) return;
    setTitle(current.title);
    setBody(current.body);
  }, [current?.key, current?.body, current?.title]);

  async function post(action: string, extra: Record<string, unknown> = {}) {
    if (preview) {
      setNotice("Sample only. Nothing was sent.");
      return;
    }
    setNotice("");
    const response = await fetch("/api/admin/communications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, key: current?.key, title, body, ...extra }),
    });
    const payload = await response.json();
    setNotice(String(payload.message || payload.error || "Saved."));
    await load();
  }

  return (
    <section className="comm-page">
      <h2>WhatsApp templates</h2>
      <p className="comm-muted">Drafts stay here until Twilio confirms approval. A template is never shown as approved from this screen alone.</p>
      {loading ? <p>Loading templates</p> : null}
      {current ? (
        <>
          <label className="comm-field">Template
            <select value={current.key} onChange={(event) => setSelected(event.target.value)}>
              {rows.map((row) => <option key={row.key} value={row.key}>{row.title}</option>)}
            </select>
          </label>
          <dl className="wa-detail-body">
            <div><dt>Template</dt><dd>{current.title}</dd></div>
            <div><dt>Category</dt><dd>{current.category === "MARKETING" ? "Marketing" : "Utility"}. {current.categoryReason}</dd></div>
            <div><dt>Submission</dt><dd>{current.priority ? "Priority" : "Held"}</dd></div>
            <div><dt>Content SID</dt><dd>{current.providerSid ?? "Not submitted"}</dd></div>
            <div><dt>Approval status</dt><dd>{current.status === "draft" ? "Draft" : current.status === "pending" ? "Pending with Twilio" : current.status === "approved" ? "Approved" : current.status === "rejected" ? "Rejected" : current.status}</dd></div>
            <div><dt>Rejection reason</dt><dd>{current.rejectionReason ?? "None"}</dd></div>
            <div><dt>Last synchronization</dt><dd>{current.lastSyncedAt ? new Date(current.lastSyncedAt).toLocaleString("en-US", { timeZone: "America/Denver" }) : "Not synchronized"}</dd></div>
            <div><dt>Test status</dt><dd>{current.testStatus === "not_tested" ? "Not tested" : current.testStatus}</dd></div>
            <div><dt>Workflow</dt><dd>{current.workflowEnabled ? "Ready, not sending" : "Off"}</dd></div>
          </dl>
          <label className="comm-field">Title<input value={title} onChange={(event) => setTitle(event.target.value)} disabled={!canEdit} /></label>
          <label className="comm-field">Message<textarea rows={5} value={body} onChange={(event) => setBody(event.target.value)} disabled={!canEdit} /></label>
          <p className="comm-preview">{current.preview}</p>
          {canEdit ? (
            <div className="wa-tools">
              <button className="comm-button" type="button" onClick={() => void post("whatsapp-template-save")}>Save draft</button>
              <button className="comm-button secondary" type="button" onClick={() => void post("whatsapp-template-submit")}>Submit for approval</button>
              <button className="comm-button secondary" type="button" onClick={() => void post("whatsapp-template-sync")}>Sync status</button>
              <button className="comm-button secondary" type="button" onClick={() => void post("whatsapp-template-sync-all")}>Sync all</button>
              <button className="comm-button secondary" type="button" disabled={current.testStatus !== "passed"} onClick={() => void post("whatsapp-template-workflow", { enabled: !current.workflowEnabled })}>{current.workflowEnabled ? "Pause workflow" : "Workflow stays off"}</button>
              <button className="comm-button secondary" type="button" onClick={() => void post("whatsapp-template-test")}>Controlled test</button>
            </div>
          ) : <p className="comm-muted">An administrator edits templates.</p>}
          <p className="comm-muted">If Twilio asks you to finish this in the console, open the <a href={TWILIO_CONTENT_CONSOLE}>Content Template Builder</a>. Sending stays off.</p>
        </>
      ) : null}
      {notice ? <p className="comm-alert" role="status">{notice}</p> : null}
      <h3>Message templates already used for SMS</h3>
      <p className="comm-muted">Those SMS templates remain on this page below the WhatsApp drafts.</p>
    </section>
  );
}

export function WorkflowBoard({ preview = false }: { preview?: boolean }) {
  const [rows, setRows] = useState<{ key: string; ministry: string; label: string; note: string; templateStatus: string; workflowEnabled: boolean; sending: boolean }[]>([]);
  useEffect(() => {
    if (preview) {
      setRows(WORKFLOW_REGISTRY.map((item) => ({ ...item, templateStatus: "draft", workflowEnabled: false, sending: false })));
      return;
    }
    void fetch("/api/admin/communications?view=workflows", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => setRows(Array.isArray(payload.workflows) ? payload.workflows : []))
      .catch(() => setRows([]));
  }, []);
  return (
    <section className="comm-page">
      <h2>Automated workflows</h2>
      <p className="comm-muted">External workflows stay off until the matching template is approved and a controlled test is authorized. Nothing on this page sends a message.</p>
      <ul className="comm-list">
        {rows.map((row) => (
          <li key={row.key}>
            <strong>{row.label}</strong>
            <p>{row.ministry} · Template {row.templateStatus} · {row.workflowEnabled ? "Ready" : "Off"} · {row.sending ? "Sending" : "Not sending"}</p>
            <p className="comm-muted">{row.note}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PreferenceOversight({ preview = false }: { preview?: boolean }) {
  const [summary, setSummary] = useState<{ saved: number; active: number; withdrawn: number } | null>(null);
  useEffect(() => {
    if (preview) {
      setSummary({ saved: 0, active: 0, withdrawn: 0 });
      return;
    }
    void fetch("/api/admin/communications?view=preferences", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => setSummary(payload))
      .catch(() => setSummary(null));
  }, []);
  return (
    <section className="comm-page">
      <h2>Communication preferences</h2>
      <p>The church app stays the primary channel. WhatsApp, SMS, and email serve people without the app and members who explicitly choose them. Each choice is separate. An account is not an opt-in, and SMS consent is not WhatsApp consent.</p>
      <p>Saved choices: {summary?.saved ?? 0}. Active: {summary?.active ?? 0}. Withdrawn: {summary?.withdrawn ?? 0}.</p>
      <p className="comm-muted">Existing members were not opted in by this update.</p>
    </section>
  );
}

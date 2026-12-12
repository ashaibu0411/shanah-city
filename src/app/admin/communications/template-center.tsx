"use client";

import { useEffect, useRef, useState } from "react";
import { latestSuccessfulSync, previewTemplate, TEMPLATE_GROUPS, templateApprovalLabel, templateCategoryLabel, templateDashboardCounts, templateTestLabel, templateWorkflowLabel, TWILIO_CONTENT_CONSOLE, WHATSAPP_TEMPLATE_CATALOG, WORKFLOW_REGISTRY } from "@/lib/communications/template-catalog";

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
  syncError: string | null;
  testStatus: string;
  providerEvidence: { status: string | null; rejectionReason: string | null; category: string | null; name: string | null; contentType: string | null; codes: { field: string; value: string }[] } | null;
  categoryReason: string;
  priority: boolean;
  submissionHeld?: boolean;
  preview: string;
};

export function TemplateCenter({ canEdit, preview = false }: { canEdit: boolean; preview?: boolean }) {
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [reading, setReading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);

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
        providerSid: null,
        workflowEnabled: false,
        lastSyncedAt: seed.key === "finance_contribution_ack" ? "2026-12-12T16:55:28.828Z" : null,
        syncError: seed.key === "kids_request_parent" ? "Twilio did not return an approval status." : null,
        status: seed.key === "visitor_welcome" ? "rejected" : seed.key === "finance_contribution_ack" || seed.key === "kids_request_parent" ? "pending" : "draft",
        rejectionReason: seed.key === "visitor_welcome" ? "Sample rejection. Nothing was submitted." : null,
        testStatus: seed.key === "leadership_notice" ? "passed" : "not_tested",
        providerEvidence: null,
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
    if (window.innerWidth >= 1024) setReading(true);
  }, []);
  useEffect(() => {
    if (!reading || window.innerWidth >= 1024) return;
    detailRef.current?.scrollIntoView({ block: "start" });
  }, [reading, current?.key]);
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

  const counts = templateDashboardCounts(rows);
  const lastSync = latestSuccessfulSync(rows);
  const syncFailures = rows.filter((row) => row.syncError).length;
  const syncedAt = lastSync
    ? new Date(lastSync).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "medium", timeStyle: "short" })
    : "Not synchronized yet";

  async function syncAll() {
    if (preview) {
      setNotice("Sample only. Nothing was sent.");
      return;
    }
    setSyncing(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "whatsapp-template-sync-all" }),
      });
      const payload = await response.json();
      setNotice(String(payload.message || payload.error || "Approval status synchronized. Nothing was sent."));
      await load();
    } catch {
      setNotice("Twilio could not be reached. Approval statuses were left unchanged.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <section className="comm-page tmpl-board">
      <div className="tmpl-toolbar">
        <div>
          <h2>WhatsApp templates</h2>
          <p className="comm-muted">Drafts stay here until Twilio confirms approval. A template is never shown as approved from this screen alone.</p>
        </div>
        {canEdit ? (
          <button className="comm-button" type="button" onClick={() => void syncAll()} disabled={syncing || loading}>
            {syncing ? "Synchronizing" : "Sync all"}
          </button>
        ) : null}
      </div>
      <p className="tmpl-sync-time">Last successful synchronization: {syncedAt}</p>
      {syncFailures ? (
        <p className="comm-alert" role="status">
          {syncFailures === 1 ? "1 template could not be synchronized." : `${syncFailures} templates could not be synchronized.`} Their approval status was left unchanged. A sync failure is not a pending approval.
        </p>
      ) : null}
      {notice ? <p className="comm-alert" role="status">{notice}</p> : null}
      {loading ? <p>Loading templates</p> : null}
      <div className="comm-stats" aria-label="Template summary">
        <div className="comm-stat"><strong>{counts.total}</strong><span>Total</span></div>
        <div className="comm-stat"><strong>{counts.approved}</strong><span>Approved</span></div>
        <div className="comm-stat"><strong>{counts.pending}</strong><span>Pending</span></div>
        <div className="comm-stat"><strong>{counts.rejected}</strong><span>Rejected</span></div>
        <div className="comm-stat"><strong>{counts.tested}</strong><span>Tested</span></div>
        <div className="comm-stat"><strong>{counts.activeWorkflows}</strong><span>Active workflows</span></div>
      </div>
      <div className={reading ? "tmpl-split is-reading" : "tmpl-split"}>
        <div className="tmpl-index">
          {TEMPLATE_GROUPS.map((group) => {
            const items = rows.filter((row) => row.ministry === group.ministry);
            if (!items.length) return null;
            return (
              <section key={group.ministry} className="tmpl-group" aria-labelledby={`tmpl-${group.ministry}`}>
                <h3 id={`tmpl-${group.ministry}`}>{group.label}</h3>
                <ul>
                  {items.map((row) => (
                    <li key={row.key}>
                      <button
                        type="button"
                        className={reading && selected === row.key ? "is-on" : ""}
                        aria-pressed={reading && selected === row.key}
                        onClick={() => {
                          setSelected(row.key);
                          setReading(true);
                        }}
                      >
                        <span className="tmpl-name">{row.title}</span>
                        <span className="tmpl-facts">
                          <span>{templateCategoryLabel(row.category)}</span>
                          <span>{templateApprovalLabel(row.status)}</span>
                          <span>{templateTestLabel(row.testStatus)}</span>
                          <span>{templateWorkflowLabel(row.workflowEnabled)}</span>
                          {row.syncError ? <span className="tmpl-failed">Sync failed</span> : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        {current ? (
          <div className="tmpl-detail" ref={detailRef}>
            <button className="tmpl-back" type="button" onClick={() => setReading(false)}>All templates</button>
            <dl className="wa-detail-body">
              <div><dt>Template</dt><dd>{current.title}</dd></div>
              <div><dt>Category</dt><dd>{templateCategoryLabel(current.category)}. {current.categoryReason}</dd></div>
              <div><dt>Submission</dt><dd>{current.priority ? "Priority" : "Held"}</dd></div>
              <div><dt>Content SID</dt><dd>{current.providerSid ?? "Not submitted"}</dd></div>
              <div><dt>Approval status</dt><dd>{templateApprovalLabel(current.status)}</dd></div>
              <div><dt>Synchronization</dt><dd>{current.syncError ? "Sync failed. The approval status was not changed." : current.lastSyncedAt ? new Date(current.lastSyncedAt).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "medium", timeStyle: "short" }) : "Not synchronized"}</dd></div>
              <div><dt>Rejection reason</dt><dd>{current.status === "rejected" ? current.rejectionReason ?? "Rejected by the provider." : "None"}</dd></div>
              {current.providerEvidence ? <div><dt>Provider record</dt><dd>{current.providerEvidence.rejectionReason || "Twilio did not include a rejection reason."}{current.providerEvidence.codes.length ? ` Codes: ${current.providerEvidence.codes.map((item) => `${item.field} ${item.value}`).join(", ")}.` : " No separate error code was returned."}</dd></div> : null}
              <div><dt>Test status</dt><dd>{templateTestLabel(current.testStatus)}</dd></div>
              <div><dt>Workflow</dt><dd>{current.workflowEnabled ? "Ready, not sending" : "Off"}</dd></div>
            </dl>
            <label className="comm-field">Title<input value={title} onChange={(event) => setTitle(event.target.value)} disabled={!canEdit} /></label>
            <label className="comm-field">Message<textarea rows={5} value={body} onChange={(event) => setBody(event.target.value)} disabled={!canEdit} /></label>
            <p className="comm-preview">{current.preview}</p>
            {canEdit ? (
              <div className="wa-tools">
                <button className="comm-button" type="button" onClick={() => void post("whatsapp-template-save")}>Save draft</button>
                <button className="comm-button secondary" type="button" disabled={Boolean(current.submissionHeld)} onClick={() => void post("whatsapp-template-submit")}>{current.submissionHeld ? "Not submitted" : "Submit for approval"}</button>
                <button className="comm-button secondary" type="button" onClick={() => void post("whatsapp-template-sync")}>Sync status</button>
                <button className="comm-button secondary" type="button" disabled={current.testStatus !== "passed"} onClick={() => void post("whatsapp-template-workflow", { enabled: !current.workflowEnabled })}>{current.workflowEnabled ? "Pause workflow" : "Workflow stays off"}</button>
                <button className="comm-button secondary" type="button" onClick={() => void post("whatsapp-template-test")}>Controlled test</button>
              </div>
            ) : <p className="comm-muted">An administrator edits templates.</p>}
            <p className="comm-muted">If Twilio asks you to finish this in the console, open the <a href={TWILIO_CONTENT_CONSOLE}>Content Template Builder</a>. Sending stays off.</p>
          </div>
        ) : null}
      </div>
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

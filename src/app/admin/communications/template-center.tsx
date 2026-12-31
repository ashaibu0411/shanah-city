"use client";

import { useEffect, useRef, useState } from "react";
import { isPreparedUtilityReplacement, latestSuccessfulSync, whatsAppCategoryBlockReason, previewTemplate, TEMPLATE_GROUPS, templateApprovalLabel, templateCategoryLabel, templateDashboardCounts, templateTestLabel, templateWorkflowLabel, TWILIO_CONTENT_CONSOLE, WHATSAPP_TEMPLATE_CATALOG, WORKFLOW_REGISTRY } from "@/lib/communications/template-catalog";

import { approvedReplacement, preparedUtilityReplacement, templateDiagnosticMatches, testNeedsReconciliation, type WhatsAppTestDiagnostic } from "@/lib/communications/whatsapp-test-diagnostics";
import { TestDeliveryDetails } from "./whatsapp-test-history";

type TemplateRow = {
  key: string;
  ministry: string;
  category: string;
  providerCategory: string | null;
  categoryBlockReason: string | null;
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
  replacementFor?: readonly string[];
  preview: string;
};

type ControlledTestState = {
  approved: boolean;
  categoryBlockReason: string | null;
  preview: string | null;
  recipients: { last4: string; phone: string; label: string }[];
  spendAllowed: boolean;
  spendReason: string | null;
  testStatus: string;
  paused: boolean;
  latestTest: Pick<WhatsAppTestDiagnostic, "id" | "status" | "createdAt" | "updatedAt" | "recipient" | "messageSid" | "errorCode"> | null;
};

export function TemplateCenter({ canEdit, canRunControlledTest = false, preview = false }: { canEdit: boolean; canRunControlledTest?: boolean; preview?: boolean }) {
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [reading, setReading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [testState, setTestState] = useState<ControlledTestState | null>(null);
  const [testPhone, setTestPhone] = useState("");
  const [confirmRecipient, setConfirmRecipient] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [confirmResend, setConfirmResend] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [templateFilter, setTemplateFilter] = useState("all");
  const [confirmPreparedSubmission, setConfirmPreparedSubmission] = useState(false);
  const [submittingPrepared, setSubmittingPrepared] = useState(false);
  const preparedSubmissionBusy = useRef(false);
  const submittingTest = useRef(false);
  const testRequest = useRef(0);
  const testIdempotency = useRef("");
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
        providerSid: ["finance_contribution_ack", "visitor_welcome", "kids_request_parent", "leadership_notice", "kids_checkin_confirmation", "kids_checkin_confirmation_v2", "kids_ready_for_pickup", "kids_ready_for_pickup_v2"].includes(seed.key) ? "HX" + String(WHATSAPP_TEMPLATE_CATALOG.indexOf(seed) + 1).padStart(32, "0") : null,
        providerCategory: seed.key === "leadership_notice" ? "MARKETING" : ["finance_contribution_ack", "visitor_welcome", "kids_checkin_confirmation", "kids_checkin_confirmation_v2", "kids_ready_for_pickup", "kids_ready_for_pickup_v2"].includes(seed.key) ? seed.category : null,
        categoryBlockReason: whatsAppCategoryBlockReason(seed.category, seed.key === "leadership_notice" ? "MARKETING" : ["finance_contribution_ack", "visitor_welcome", "kids_checkin_confirmation", "kids_checkin_confirmation_v2", "kids_ready_for_pickup", "kids_ready_for_pickup_v2"].includes(seed.key) ? seed.category : null),
        workflowEnabled: false,
        lastSyncedAt: seed.key === "finance_contribution_ack" ? "2026-12-12T16:55:28.828Z" : null,
        syncError: seed.key === "kids_request_parent" ? "Twilio did not return an approval status." : null,
        status: ["visitor_welcome", "kids_checkin_confirmation", "kids_checkin_confirmation_v2", "kids_ready_for_pickup"].includes(seed.key) ? "rejected" : ["finance_contribution_ack", "leadership_notice", "kids_ready_for_pickup_v2"].includes(seed.key) ? "approved" : seed.key === "kids_request_parent" ? "pending" : "draft",
        rejectionReason: ["visitor_welcome", "kids_checkin_confirmation", "kids_checkin_confirmation_v2", "kids_ready_for_pickup"].includes(seed.key) ? "Sample rejection. Nothing was submitted." : null,
        testStatus: seed.key === "leadership_notice" ? "failed" : "not_tested",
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

  const current = rows.find((row) => row.key === selected && templateDiagnosticMatches(row, templateFilter)) ?? rows.find((row) => templateDiagnosticMatches(row, templateFilter));
  useEffect(() => {
    if (window.innerWidth >= 1024) setReading(true);
  }, []);
  useEffect(() => {
    if (!reading || window.innerWidth >= 1024) return;
    detailRef.current?.scrollIntoView({ block: "start" });
  }, [reading, current?.key]);
  useEffect(() => {
    testRequest.current += 1;
    if (!current) { setTestOpen(false); setTestState(null); return; }
    testIdempotency.current = "";
    setTitle(current.title);
    setBody(current.body);
    setTestOpen(false);
    setTestState(null);
    setTestPhone("");
    setConfirmRecipient(false);
    setConfirmSend(false);
    setConfirmResend(false);
    setConfirmPreparedSubmission(false);
  }, [current?.key, current?.body, current?.title]);

  async function openControlledTest(clearNotice = true) {
    if (!current) return;
    const request = ++testRequest.current;
    testIdempotency.current = crypto.randomUUID();
    setConfirmRecipient(false);
    setConfirmSend(false);
    setConfirmResend(false);
    setTestState(null);
    if (clearNotice) setNotice("");
    setTestOpen(true);
    if (preview) {
      setTestState({
        approved: current.status === "approved",
        categoryBlockReason: current.categoryBlockReason,
        preview: current.preview,
        recipients: [{ last4: "0100", phone: "+15555550100", label: "Sample recipient ending 0100" }],
        spendAllowed: true,
        spendReason: null,
        testStatus: current.testStatus,
        paused: false,
        latestTest: null,
      });
      setTestPhone("+15555550100");
      return;
    }
    const response = await fetch(`/api/admin/communications?view=whatsapp-controlled-test&key=${encodeURIComponent(current.key)}`, { cache: "no-store" });
    const payload = await response.json();
    if (request !== testRequest.current) return;
    if (!response.ok) {
      setNotice(String(payload.error || "The controlled test could not be prepared."));
      setTestOpen(false);
      return;
    }
    const recipients = Array.isArray(payload.recipients) ? payload.recipients as ControlledTestState["recipients"] : [];
    setTestState({
      approved: payload.approved === true,
      categoryBlockReason: typeof payload.categoryBlockReason === "string" ? payload.categoryBlockReason : null,
      preview: typeof payload.preview === "string" ? payload.preview : current.preview,
      recipients,
      spendAllowed: payload.spendAllowed !== false,
      spendReason: typeof payload.spendReason === "string" ? payload.spendReason : null,
      testStatus: String(payload.testStatus || current.testStatus),
      paused: payload.paused === true,
      latestTest: payload.latestTest ?? null,
    });
    setTestPhone(recipients.length === 1 ? recipients[0].phone : "");
  }

  async function sendControlledTest() {
    if (!current || preview) {
      setNotice("Sample only. Nothing was sent.");
      return;
    }
    if (submittingTest.current || !testIdempotency.current) return;
    submittingTest.current = true;
    setSendingTest(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/communications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "whatsapp-template-test",
          key: current.key,
          phone: testPhone,
          idempotencyKey: testIdempotency.current,
          confirmRecipient,
          confirmSend,
          confirmResend,
        }),
      });
      const payload = await response.json();
      setNotice(String(payload.message || payload.error || "The controlled test was not sent."));
      await load();
      setConfirmRecipient(false);
      setConfirmSend(false);
      setConfirmResend(false);
      if (response.ok) await openControlledTest(false);
      else setTestOpen(false);
    } catch {
      setNotice("The submission result is uncertain. Check recorded tests or Twilio before attempting another send.");
      setConfirmRecipient(false);
      setConfirmSend(false);
      setConfirmResend(false);
      setTestOpen(false);
    } finally {
      submittingTest.current = false;
      setSendingTest(false);
    }
  }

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

  const preparedUtility = Boolean(current && isPreparedUtilityReplacement(current.key));
  const canSubmitPrepared = preparedUtility && canEdit && canRunControlledTest && current?.status === "draft" && !current.providerSid;

  async function submitPrepared() {
    if (!canSubmitPrepared || !confirmPreparedSubmission || preparedSubmissionBusy.current || preview) return;
    preparedSubmissionBusy.current = true;
    setSubmittingPrepared(true);
    try {
      await post("whatsapp-template-submit", { confirmPreparedSubmission: true });
    } catch {
      setNotice("The approval submission outcome is uncertain. Check the recorded Content SID and Twilio before retrying.");
      await load().catch(() => null);
    } finally {
      setConfirmPreparedSubmission(false);
      setSubmittingPrepared(false);
      preparedSubmissionBusy.current = false;
    }
  }

  const counts = templateDashboardCounts(rows);
  const visibleRows = rows.filter((row) => templateDiagnosticMatches(row, templateFilter));
  const replacement = current?.status === "rejected" ? approvedReplacement(current.key, rows) : null;
  const preparedReplacement = current && !replacement && (current.status === "rejected" || (current.providerCategory && current.providerCategory !== current.category))
    ? preparedUtilityReplacement(current.key, rows) : null;
  const retryBlocked = Boolean(testState?.latestTest && (testNeedsReconciliation(testState.latestTest.status) || testState.latestTest.errorCode === "63049"));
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
      setNotice(String(payload.message || payload.error || "Approval and provider category synchronized. Nothing was sent."));
      await load();
    } catch {
      setNotice("Twilio could not be reached. The last recorded approvals and categories were left unchanged.");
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
          {syncFailures === 1 ? "1 template could not be synchronized." : `${syncFailures} templates could not be synchronized.`} Their approval status was left unchanged. A sync failure is not a pending approval or category confirmation.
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
      <p className="comm-muted">{rows.filter(row => row.providerSid).length} linked to Twilio; {rows.filter(row => row.providerSid && row.providerCategory && !row.syncError).length} provider categories confirmed; {rows.filter(row => row.providerCategory && row.providerCategory !== row.category).length} category mismatches. Sync all to reconcile the current approval and category without sending.</p>
      <label className="comm-field">Filter WhatsApp templates
        <select disabled={sendingTest} value={templateFilter} onChange={(event) => {
          const next = event.target.value;
          testRequest.current += 1;
          setTestOpen(false);
          setTestState(null);
          setTemplateFilter(next);
          const nextRows = rows.filter((row) => templateDiagnosticMatches(row, next));
          if (!nextRows.some((row) => row.key === selected)) setSelected(nextRows[0]?.key ?? "");
          setReading(window.innerWidth >= 1024 && nextRows.length > 0);
        }}>
          {([["all", "All templates"], ["approved", "Approved"], ["tested", "Tested / delivered"], ["failed", "Test failed"], ["untested", "Approved, awaiting delivery"], ["rejected", "Rejected"], ["category_review", "Category review"], ["pending", "Pending approval"], ["draft", "Draft"]] as const).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {!loading && !visibleRows.length ? <p className="comm-muted">No templates match this filter.</p> : null}
      <div className={reading ? "tmpl-split is-reading" : "tmpl-split"}>
        <div className="tmpl-index">
          {TEMPLATE_GROUPS.map((group) => {
            const items = visibleRows.filter((row) => row.ministry === group.ministry);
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
                        disabled={sendingTest}
                        aria-pressed={reading && selected === row.key}
                        onClick={() => {
                          testRequest.current += 1;
                          setTestOpen(false);
                          setTestState(null);
                          setSelected(row.key);
                          setReading(true);
                        }}
                      >
                        <span className="tmpl-name">{row.title}</span>
                        <span className="tmpl-facts">
                          <span>{row.providerCategory ? templateCategoryLabel(row.providerCategory) : `Intended ${templateCategoryLabel(row.category)} (unverified)`}</span>
                          {row.providerCategory && row.providerCategory !== row.category ? <span className="tmpl-failed">Category mismatch</span> : null}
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
        {current && visibleRows.some((row) => row.key === current.key) ? (
          <div className="tmpl-detail" ref={detailRef}>
            <button className="tmpl-back" type="button" onClick={() => setReading(false)}>All templates</button>
            <dl className="wa-detail-body">
              <div><dt>Template</dt><dd>{current.title}</dd></div>
              <div><dt>Intended category</dt><dd>{templateCategoryLabel(current.category)}. {current.categoryReason}</dd></div>
              <div><dt>Provider category</dt><dd>{current.providerCategory ? templateCategoryLabel(current.providerCategory) : "Not yet verified"}{current.syncError && current.providerCategory ? " (last recorded; sync failed)" : ""}</dd></div>
              {current.providerCategory && current.providerCategory !== current.category ? <div><dt>Category mismatch</dt><dd className="comm-alert" role="status">Meta classifies this template differently from the catalog. Keep this template off and review the actual use with the provider.</dd></div> : null}
              <div><dt>Submission</dt><dd>{current.priority ? "Priority" : "Held"}</dd></div>
              <div><dt>Content SID</dt><dd>{current.providerSid ?? "Not submitted"}</dd></div>
              <div><dt>Approval status</dt><dd>{templateApprovalLabel(current.status)}</dd></div>
              <div><dt>Synchronization</dt><dd>{current.syncError ? "Sync failed. The recorded approval and provider category were not changed." : current.lastSyncedAt ? new Date(current.lastSyncedAt).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "medium", timeStyle: "short" }) : "Not synchronized"}</dd></div>
              <div><dt>Rejection reason</dt><dd>{current.status === "rejected" ? current.rejectionReason ?? "Rejected by the provider." : "None"}</dd></div>
              {current.providerEvidence ? <div><dt>Provider record</dt><dd>{current.providerEvidence.rejectionReason || "Twilio did not include a rejection reason."}{current.providerEvidence.codes.length ? ` Codes: ${current.providerEvidence.codes.map((item) => `${item.field} ${item.value}`).join(", ")}.` : " No separate error code was returned."}</dd></div> : null}
              <div><dt>Test status</dt><dd>{templateTestLabel(current.testStatus)}</dd></div>
              <div><dt>Workflow</dt><dd>{current.workflowEnabled ? "Ready, not sending" : "Off"}</dd></div>
            </dl>
            {replacement ? <p className="comm-muted">An approved replacement is available. <button type="button" className="comm-button secondary" onClick={() => { setTemplateFilter("all"); setSelected(replacement); setReading(true); }}>View approved replacement</button> The rejected record is preserved.</p> : null}
            {preparedReplacement ? <p className="comm-muted">A Utility replacement draft is prepared, not submitted. <button type="button" className="comm-button secondary" onClick={() => { setTemplateFilter("all"); setSelected(preparedReplacement); setReading(true); }}>View prepared replacement</button> The original record is preserved.</p> : null}
            {preparedUtility ? <p className="comm-alert" role="status">{current.providerSid ? "Provider content is recorded. Sync status to verify approval and classification. Sending and workflow activation remain off." : current.status === "submitting" ? "Submission result is uncertain or in progress. Check Twilio before retrying. Sending and workflows stay off." : "Prepared for review only. The Senior Pastor may authorize submission for Utility approval. No messages will be sent and workflows stay off."}</p> : null}
            {(current.category === "MARKETING" || current.providerCategory === "MARKETING") ? <p className="comm-muted">WhatsApp Marketing templates cannot be delivered to U.S. recipients. Use a separately consented, appropriate channel instead.</p> : null}
            <label className="comm-field">Title<input value={title} onChange={(event) => setTitle(event.target.value)} disabled={!canEdit || preparedUtility} /></label>
            <label className="comm-field">Message<textarea rows={5} value={body} onChange={(event) => setBody(event.target.value)} disabled={!canEdit || preparedUtility} /></label>
            <p className="comm-preview">{current.preview}</p>
            {canSubmitPrepared ? <label className="tmpl-check"><input type="checkbox" checked={confirmPreparedSubmission} disabled={submittingPrepared} onChange={(event) => setConfirmPreparedSubmission(event.target.checked)} /> I authorize this exact Utility draft for provider approval only. No messages or workflows.</label> : null}
            {canEdit ? (
              <div className="wa-tools">
                <button className="comm-button" type="button" disabled={sendingTest || preparedUtility} onClick={() => void post("whatsapp-template-save")}>Save draft</button>
                {preparedUtility ? <button className="comm-button secondary" type="button" disabled={!canSubmitPrepared || !confirmPreparedSubmission || submittingPrepared || preview} onClick={() => void submitPrepared()}>{submittingPrepared || current.status === "submitting" ? "Submitting" : current.providerSid ? "Content recorded" : "Submit Utility for approval"}</button> : <button className="comm-button secondary" type="button" disabled={sendingTest || Boolean(current.submissionHeld)} onClick={() => void post("whatsapp-template-submit")}>{current.submissionHeld ? "Not submitted" : "Submit for approval"}</button>}
                <button className="comm-button secondary" type="button" disabled={sendingTest} onClick={() => void post("whatsapp-template-sync")}>Sync status</button>
                <button className="comm-button secondary" type="button" disabled={sendingTest || !current.workflowEnabled} onClick={() => void post("whatsapp-template-workflow", { enabled: false })}>{current.workflowEnabled ? "Pause workflow" : "Workflow stays off"}</button>
                {canRunControlledTest ? (
                  <button className="comm-button secondary" type="button" disabled={sendingTest || Boolean(current.submissionHeld)} onClick={() => void openControlledTest().catch(() => setNotice("Controlled test details could not be loaded."))}>Controlled test</button>
                ) : (
                  <p className="comm-muted">Only the Senior Pastor can authorize a controlled WhatsApp test.</p>
                )}
              </div>
            ) : <p className="comm-muted">An administrator edits templates.</p>}
            {canRunControlledTest && testOpen && testState ? (
              <section className="tmpl-test" aria-label="Controlled WhatsApp test">
                <h3>Controlled test</h3>
                <p className="comm-muted">This sends one approved template to one consented recipient. Automated workflows stay off.</p>
                <p className="comm-preview">{testState.preview || "The sample preview is not available."}</p>
                {!testState.approved ? <p className="comm-alert" role="status">Only a provider-approved template can be tested.</p> : null}
                {testState.categoryBlockReason ? <p className="comm-alert" role="status">{testState.categoryBlockReason}</p> : null}
                {testState.recipients.length === 0 ? <p className="comm-alert" role="status">No consented WhatsApp recipient is available. SMS consent does not authorize this test.</p> : null}
                {testState.recipients.length > 0 ? (
                  <label className="comm-field">Authorized test recipient
                    <select value={testPhone} onChange={(event) => { setTestPhone(event.target.value); setConfirmRecipient(false); setConfirmSend(false); setConfirmResend(false); }}>
                      <option value="">Choose the consented recipient</option>
                      {testState.recipients.map((recipient) => (
                        <option key={recipient.phone || recipient.last4} value={recipient.phone}>{recipient.label}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <label className="tmpl-check"><input type="checkbox" checked={confirmRecipient} onChange={(event) => setConfirmRecipient(event.target.checked)} /> I authorize this one consented recipient for the controlled test.</label>
                <label className="tmpl-check"><input type="checkbox" checked={confirmSend} onChange={(event) => setConfirmSend(event.target.checked)} /> Send this one controlled test now.</label>
                {testState.latestTest ? (
                  <label className="tmpl-check"><input type="checkbox" checked={confirmResend} onChange={(event) => setConfirmResend(event.target.checked)} /> This template was already tested. I confirm an intentional resend.</label>
                ) : null}
                {!testState.spendAllowed ? <p className="comm-alert" role="status">{testState.spendReason || "This test would exceed the monthly WhatsApp limit."}</p> : null}
                {testState.paused ? <p className="comm-alert" role="status">WhatsApp transmission is paused.</p> : null}
                {retryBlocked ? <p className="comm-alert" role="status">Do not retry while the previous outcome is uncertain or blocked by Meta. Review the delivery record first.</p> : null}
                {testState.latestTest ? <TestDeliveryDetails key={testState.latestTest.id} test={testState.latestTest} sample={preview} /> : null}
                <button className="comm-button" type="button" disabled={preview || sendingTest || testState.paused || retryBlocked || !testState.approved || Boolean(testState.categoryBlockReason) || !testPhone || !confirmRecipient || !confirmSend || !testState.spendAllowed || Boolean(testState.latestTest && !confirmResend)} onClick={() => void sendControlledTest()}>
                  {sendingTest ? "Submitting" : "Send controlled test"}
                </button>
              </section>
            ) : null}
            <p className="comm-muted">If Twilio asks you to finish this in the console, open the <a href={TWILIO_CONTENT_CONSOLE}>Content Template Builder</a>. Automated workflows stay off.</p>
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

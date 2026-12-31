"use client";

import { useEffect, useState } from "react";
import { templateCategoryLabel } from "@/lib/communications/template-catalog";
import { testDeliveryLabel, testErrorHint, type WhatsAppProviderDiagnostic, type WhatsAppTestDiagnostic } from "@/lib/communications/whatsapp-test-diagnostics";

export function diagnosticDate(value: string) {
  return new Date(value).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "medium", timeStyle: "short" });
}

export function TestDeliveryDetails({ test, sample = false }: { test: Pick<WhatsAppTestDiagnostic, "id" | "status" | "recipient" | "messageSid" | "errorCode" | "createdAt" | "updatedAt">; sample?: boolean }) {
  const [provider, setProvider] = useState<WhatsAppProviderDiagnostic | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  async function checkProvider() {
    if (sample || checking) return;
    setChecking(true);
    setError("");
    setProvider(null);
    try {
      const response = await fetch(`/api/admin/communications?view=whatsapp-test-provider&id=${encodeURIComponent(test.id)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok || !payload.provider) throw new Error(payload.error || "Twilio status is unavailable.");
      setProvider(payload.provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Twilio status is unavailable.");
    } finally {
      setChecking(false);
    }
  }
  return (
    <div className="comm-test-diagnostic">
      <p>Recorded status: {testDeliveryLabel(test.status)} ({test.status})</p>
      <p>Recipient: {test.recipient}</p>
      <p>Submitted: {diagnosticDate(test.createdAt)}</p>
      <p>Last recorded update: {diagnosticDate(test.updatedAt)}</p>
      <p>Provider reference: {test.messageSid ?? "Not assigned"}</p>
      <p>Error code: {test.errorCode ?? "None recorded"}</p>
      {testErrorHint(test.errorCode) ? <p>{testErrorHint(test.errorCode)}</p> : null}
      {test.messageSid ? <button className="comm-button secondary" type="button" disabled={checking || sample} onClick={() => void checkProvider()}>{checking ? "Checking Twilio" : "Check current Twilio status"}</button> : <p>Without a reference, check the Twilio console before retrying.</p>}
      {error ? <p role="alert">{error}</p> : null}
      {provider ? <div role="status">
        <p><strong>Current Twilio status: {testDeliveryLabel(provider.status)} ({provider.status})</strong></p>
        <p>Provider error code: {provider.errorCode ?? "None returned"}</p>
        {testErrorHint(provider.errorCode) ? <p>{testErrorHint(provider.errorCode)}</p> : null}
        <p>Checked: {diagnosticDate(provider.checkedAt)}. This lookup does not send a message or change the recorded result.</p>
      </div> : null}
    </div>
  );
}

const SAMPLE_TESTS: WhatsAppTestDiagnostic[] = [
  { id: "example-failed", templateKey: "visitor_welcome", title: "First-time visitor welcome", category: "MARKETING", providerCategory: "MARKETING", recipient: "ending 0100", status: "undelivered", messageSid: "SM00000000000000000000000000000000", errorCode: "63049", createdAt: "2026-12-29T18:00:00Z", updatedAt: "2026-12-29T18:01:00Z" },
  { id: "example-sent", templateKey: "kids_ready_for_pickup_v2", title: "Ready for pickup, version 2", category: "UTILITY", providerCategory: "UTILITY", recipient: "ending 0100", status: "sent", messageSid: "SM00000000000000000000000000000001", errorCode: null, createdAt: "2026-12-29T17:00:00Z", updatedAt: "2026-12-29T17:01:00Z" },
];

export function WhatsAppTestHistory({ filter, sample }: { filter: string; sample: boolean }) {
  const [rows, setRows] = useState<WhatsAppTestDiagnostic[]>(sample ? SAMPLE_TESTS : []);
  const [loading, setLoading] = useState(!sample);
  const [error, setError] = useState("");
  async function refresh() {
    if (sample) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/communications?view=whatsapp-test-history", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok || !Array.isArray(payload.tests)) throw new Error(payload.error || "WhatsApp test history is unavailable.");
      setRows(payload.tests);
    } catch (err) {
      setError(err instanceof Error ? err.message : "WhatsApp test history is unavailable.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void refresh(); }, [sample]);
  const visible = rows.filter((row) => !filter || (filter === "failed" ? ["failed", "undelivered", "canceled"].includes(row.status) : filter === "delivered" ? ["delivered", "read"].includes(row.status) : row.status === filter));
  return <div>
    <h3>WhatsApp controlled tests</h3>
    <p className="comm-muted">Recent test attempts (up to 100). Sent does not mean delivered. Checking Twilio never sends a message.</p>
    <button className="comm-button secondary" type="button" disabled={loading || sample} onClick={() => void refresh()}>{loading ? "Loading tests" : "Refresh recorded tests"}</button>
    {error ? <p className="comm-alert" role="alert">{error}</p> : null}
    {!loading && !error && !visible.length ? <p className="comm-muted">No WhatsApp tests match this report.</p> : null}
    <ul className="comm-list">{visible.map((row) => <li key={row.id}>
      <strong>{row.title}</strong>
      <p>Intended category: {templateCategoryLabel(row.category)}. Current provider category: {row.providerCategory ? templateCategoryLabel(row.providerCategory) : "Not verified"}{row.categorySyncError ? " (last recorded; sync failed)" : ""}.</p>
      <TestDeliveryDetails test={row} sample={sample} />
    </li>)}</ul>
  </div>;
}

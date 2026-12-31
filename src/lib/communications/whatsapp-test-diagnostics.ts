/** Controlled-test diagnostics only. Provider acceptance is not proof of delivery. */
export type WhatsAppTestDiagnostic = {
  id: string;
  templateKey: string;
  title: string;
  category: string;
  providerCategory?: string | null;
  categorySyncError?: string | null;
  recipient: string;
  status: string;
  messageSid: string | null;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WhatsAppProviderDiagnostic = {
  status: string;
  errorCode: string | null;
  checkedAt: string;
};

const FINAL = new Set(["delivered", "read", "failed", "undelivered"]);
const PROVIDER_STATES = new Set(["accepted", "scheduled", "queued", "sending", "sent", "delivered", "read", "failed", "undelivered", "canceled"]);

export function testDeliveryLabel(status: string) {
  if (status === "read") return "Read";
  if (status === "delivered") return "Delivered";
  if (status === "failed" || status === "undelivered" || status === "canceled") return "Failed / not delivered";
  if (status === "sent") return "Sent, delivery unconfirmed";
  return "Delivery not confirmed";
}

export function testNeedsReconciliation(status: string) {
  return !FINAL.has(status.toLowerCase());
}

export function testErrorHint(code: string | null) {
  if (code === "63049") return "Meta blocked delivery under Marketing restrictions. Do not resend to a U.S. number; verify the provider category.";
  if (code === "provider_timeout") return "The request outcome is uncertain. Do not retry until delivery is reconciled.";
  if (code === "sender_missing") return "The WhatsApp sender was not configured.";
  return code ? "Review this error in Twilio's messaging logs before authorizing another test." : null;
}

export function canAdvanceTestDelivery(previous: string, next: string) {
  if (!PROVIDER_STATES.has(next)) return false;
  if (previous === next) return true;
  if (previous === "read") return false;
  if (previous === "delivered") return next === "read";
  if (previous === "failed" || previous === "undelivered" || previous === "canceled") return next === "delivered" || next === "read";
  if (next === "read" || next === "delivered" || next === "failed" || next === "undelivered" || next === "canceled") return true;
  const order = ["accepted", "scheduled", "pending", "queued", "sending", "sent"];
  return order.indexOf(next) >= order.indexOf(previous);
}

export function parseProviderDiagnostic(value: unknown, messageSid: string, phone: string, now: Date): WhatsAppProviderDiagnostic | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (row.sid !== messageSid || row.to !== `whatsapp:${phone}` || typeof row.status !== "string" || !PROVIDER_STATES.has(row.status)) return null;
  const rawCode = String(row.error_code ?? "");
  return { status: row.status, errorCode: /^\d{3,10}$/.test(rawCode) ? rawCode : null, checkedAt: now.toISOString() };
}

export function templateDiagnosticMatches(row: { status: string; testStatus: string; category?: string; providerCategory?: string | null; providerSid?: string | null; syncError?: string | null }, filter: string) {
  if (filter === "all") return true;
  if (filter === "category_review") return Boolean((row.providerCategory && row.providerCategory !== row.category) || (row.providerSid && (!row.providerCategory || row.syncError)));
  if (filter === "tested") return row.status === "approved" && row.testStatus === "passed";
  if (filter === "failed") return row.status === "approved" && row.testStatus === "failed";
  if (filter === "untested") return row.status === "approved" && !["passed", "failed"].includes(row.testStatus);
  return row.status === filter;
}

export function approvedReplacement(key: string, rows: { key: string; status: string }[]) {
  const family = key.replace(/_v\d+$/, "");
  return rows.filter((row) => row.status === "approved" && row.key.replace(/_v\d+$/, "") === family && row.key !== key)
    .sort((a, b) => Number(b.key.match(/_v(\d+)$/)?.[1] ?? 1) - Number(a.key.match(/_v(\d+)$/)?.[1] ?? 1))[0]?.key ?? null;
}


/** Only explicitly linked, unsubmitted held Utility drafts can be recommended for review. */
export function preparedUtilityReplacement(key: string, rows: { key: string; status: string; category?: string; providerSid?: string | null; submissionHeld?: boolean; replacementFor?: readonly string[] }[]) {
  return rows.find((row) => row.key !== key && row.status === "draft" && row.category === "UTILITY"
    && row.submissionHeld === true && !row.providerSid && row.replacementFor?.includes(key))?.key ?? null;
}

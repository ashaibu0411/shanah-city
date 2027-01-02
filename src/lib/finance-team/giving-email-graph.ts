import { consolidateNotices, denverDay, emailMonthRange, FINANCE_EMAIL_START, FINANCE_INBOX, knownNoticeSender, parsePaymentNotice, PAYMENT_SENDERS, type NoticeMessage, type PaymentNotice } from "./giving-email";
import { setTimeout as delay } from "node:timers/promises";

const GRAPH = "https://graph.microsoft.com";
const INBOX_PATH = `/v1.0/users/${encodeURIComponent(FINANCE_INBOX)}/mailFolders/inbox/messages`;
const DETAIL_PATH = `/v1.0/users/${encodeURIComponent(FINANCE_INBOX)}/messages/`;
const MAX_MESSAGES = 100;
const MAX_PAGES = 10;
// Outlook limits concurrent reads per application/mailbox to four. Leave
// headroom for a separate Finance user's on-demand scan.
const DETAIL_CONCURRENCY = 2;
const MAX_RETRIES = 2; // Shared across the entire scan, not per message.
const MAX_RETRY_DELAY_MS = 5_000;
type Env = Record<string, string | undefined>;
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An explicit, separately authorized production-only switch. Never return credentials to a client. */
export function givingEmailConfiguration(env: Env = process.env) {
  const tenant = env.FINANCE_OUTLOOK_TENANT_ID?.trim() ?? "";
  const client = env.FINANCE_OUTLOOK_CLIENT_ID?.trim() ?? "";
  const secret = env.FINANCE_OUTLOOK_CLIENT_SECRET ?? "";
  if (env.VERCEL_ENV !== "production" || env.FINANCE_OUTLOOK_SCAN_ENABLED !== "1" || env.FINANCE_OUTLOOK_SCOPE_VERIFIED !== "1" || !guid.test(tenant) || !guid.test(client) || !secret.trim()) return null;
  return { tenant, client, secret };
}

/** Browser Origin must match the request host, including port. Next's dev server may
 * normalize request.url to localhost; the actual Host header is retained. Production
 * additionally restricts this sensitive endpoint to the three canonical HTTPS aliases. */
export function givingEmailSameOrigin(request: Pick<Request, "url" | "headers">, env: Env = process.env): boolean {
  const rawOrigin = request.headers.get("origin");
  if (!rawOrigin || request.headers.get("x-finance-email-scan") !== "1") return false;
  try {
    const origin = new URL(rawOrigin);
    const requestUrl = new URL(request.url);
    if (rawOrigin !== origin.origin || origin.username || origin.password) return false;
    if (env.VERCEL_ENV === "production" && !["https://shanahcity.org", "https://www.shanahcity.org", "https://shanah-city.vercel.app"].includes(origin.origin)) return false;
    const host = request.headers.get("host");
    if (host) return origin.host.toLowerCase() === host.toLowerCase() && (env.VERCEL_ENV === "production" ? origin.protocol === "https:" : origin.protocol === requestUrl.protocol);
    return origin.origin === requestUrl.origin;
  } catch { return false; }
}

export function emailScanAvailability(env: Env = process.env, now = new Date()) {
  return { configured: Boolean(givingEmailConfiguration(env)), startDate: FINANCE_EMAIL_START, scanStarted: denverDay(now) >= FINANCE_EMAIL_START, month: denverDay(now).slice(0, 7) < "2027-01" ? "2027-01" : denverDay(now).slice(0, 7) };
}
export type ScanResult = ReturnType<typeof consolidateNotices> & { review: number; incomplete: boolean; month: string };
type ProviderStage = "token" | "inbox" | "message" | "pagination";
type ProviderReason = "http" | "transport" | "timeout" | "invalid-json" | "invalid-shape" | "invalid-token" | "unsafe-page";
const SAFE_PROVIDER_CODES = [
  "invalid_client", "unauthorized_client", "invalid_grant", "invalid_scope", "invalid_request",
  "temporarily_unavailable", "server_error", "interaction_required",
  "ErrorAccessDenied", "InvalidAuthenticationToken", "Authorization_RequestDenied",
  "ErrorInvalidRequest", "Request_BadRequest", "ErrorItemNotFound", "ErrorInvalidIdMalformed",
  "MailboxNotEnabledForRESTAPI", "TooManyRequests", "ErrorServerBusy", "ErrorMailboxStoreUnavailable",
] as const;
type ProviderCode = typeof SAFE_PROVIDER_CODES[number];
type ProviderDiagnostic = {
  stage: ProviderStage; reason: ProviderReason; status: number | null; providerCode: ProviderCode | null;
};
export class GivingEmailScanError extends Error {
  constructor(public readonly code: "unavailable" | "invalid-month" | "provider", public readonly diagnostic?: ProviderDiagnostic) { super(code); }
}
function providerFailure(stage: ProviderStage, reason: ProviderReason, status: number | null = null, providerCode: ProviderCode | null = null) {
  return new GivingEmailScanError("provider", { stage, reason, status, providerCode });
}
/** Internal, fixed-schema diagnostic. Never serialize the exception, URLs,
 * request/response bodies, credentials, provider descriptions or receipt data. */
export function givingEmailScanDiagnostic(error: unknown) {
  return error instanceof GivingEmailScanError && error.code === "provider" && error.diagnostic
    ? error.diagnostic : { stage: "unknown", reason: "unexpected", status: null, providerCode: null };
}

function nextPage(value: unknown): URL | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.length > 8192) throw providerFailure("pagination", "unsafe-page");
  try {
    const url = new URL(value);
    if (url.origin !== GRAPH || url.username || url.password || url.hash || decodeURIComponent(url.pathname).toLowerCase() !== decodeURIComponent(INBOX_PATH).toLowerCase()) throw providerFailure("pagination", "unsafe-page");
    return url;
  } catch { throw providerFailure("pagination", "unsafe-page"); }
}

function retryDelay(response: Response): number | null {
  if (![429, 500, 502, 503, 504].includes(response.status)) return null;
  const header = response.headers.get("retry-after");
  if (header === null) return 1_000;
  const ms = /^\d+$/.test(header) ? Number(header) * 1_000 : Date.parse(header) - Date.now();
  // Never retry earlier than requested. A long/invalid delay is outside this
  // on-demand scan's time budget, so fail closed instead.
  return Number.isFinite(ms) && ms <= MAX_RETRY_DELAY_MS ? Math.max(0, ms) : null;
}

async function safeProviderCode(response: Response): Promise<ProviderCode | null> {
  try {
    const declaredSize = Number(response.headers.get("content-length") ?? "0");
    if (declaredSize > 16_384) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    const reader = response.body?.getReader();
    if (!reader) return null;
    let size = 0, content = "";
    const decoder = new TextDecoder();
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > 16_384) { await reader.cancel(); return null; }
        content += decoder.decode(part.value, { stream: true });
      }
      content += decoder.decode();
    } finally { reader.releaseLock(); }
    const value: unknown = JSON.parse(content);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const error = (value as Record<string, unknown>).error;
    const code = typeof error === "string" ? error : error && typeof error === "object" && !Array.isArray(error) ? (error as Record<string, unknown>).code : null;
    return SAFE_PROVIDER_CODES.find(known => known === code) ?? null;
  } catch { return null; }
}

async function providerJson(fetcher: typeof fetch, url: string | URL, init: RequestInit, stage: ProviderStage, retryBudget: { remaining: number }) {
  // Redirects are never followed with an authorization header. Only specific
  // transient HTTP responses may be retried; permission/auth failures are not.
  let retried = false;
  for (;;) {
    let result: Response;
    try { result = await fetcher(url, { ...init, redirect: "error", cache: "no-store" }); }
    catch { throw providerFailure(stage, init.signal?.aborted ? "timeout" : "transport"); }
    if (!result.ok) {
      const wait = retryDelay(result);
      if (!retried && retryBudget.remaining > 0 && wait !== null && !init.signal?.aborted) {
        retried = true;
        retryBudget.remaining--;
        await result.body?.cancel().catch(() => {});
        try { await delay(wait, undefined, { signal: init.signal ?? undefined }); }
        catch { throw providerFailure(stage, "timeout"); }
        continue;
      }
      throw providerFailure(stage, "http", result.status, await safeProviderCode(result));
    }
    let value: unknown;
    try { value = await result.json(); }
    catch { throw providerFailure(stage, init.signal?.aborted ? "timeout" : "invalid-json", result.status); }
    if (!value || typeof value !== "object" || Array.isArray(value)) throw providerFailure(stage, "invalid-shape", result.status);
    return value as Record<string, unknown>;
  }
}

/** Only inbound Microsoft Graph GETs after a scoped-app OAuth token exchange. No mailbox/ledger writes. */
export async function scanGivingEmail(month: string, options: { env?: Env; now?: Date; fetcher?: typeof fetch } = {}): Promise<ScanResult> {
  const now = options.now ?? new Date();
  const config = givingEmailConfiguration(options.env);
  if (!config || denverDay(now) < FINANCE_EMAIL_START) throw new GivingEmailScanError("unavailable");
  const range = emailMonthRange(month, now);
  if (!range) throw new GivingEmailScanError("invalid-month");
  const fetcher = options.fetcher ?? fetch;
  const signal = AbortSignal.timeout(40_000);
  const retryBudget = { remaining: MAX_RETRIES };
  const token = await providerJson(fetcher, `https://login.microsoftonline.com/${config.tenant}/oauth2/v2.0/token`, {
    method: "POST", signal, headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: config.client, client_secret: config.secret, grant_type: "client_credentials", scope: "https://graph.microsoft.com/.default" }),
  }, "token", retryBudget);
  if (typeof token.access_token !== "string" || !token.access_token || token.access_token.length > 16_384 || /[\r\n]/.test(token.access_token) || typeof token.token_type !== "string" || token.token_type.toLowerCase() !== "bearer") throw providerFailure("token", "invalid-token");
  const headers = { Authorization: `Bearer ${token.access_token}`, Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' };
  let url: URL | null = new URL(INBOX_PATH, GRAPH);
  url.searchParams.set("$select", "id,subject,sender,from,sentDateTime,receivedDateTime");
  url.searchParams.set("$filter", `receivedDateTime ge ${range.start} and receivedDateTime lt ${range.end} and (${PAYMENT_SENDERS.map(sender => `from/emailAddress/address eq '${sender}'`).join(" or ")})`);
  url.searchParams.set("$top", "25");
  const notices: PaymentNotice[] = [];
  const ids = new Set<string>();
  let review = 0, pages = 0, incomplete = false;
  while (url) {
    const response = await providerJson(fetcher, url, { method: "GET", headers, signal }, "inbox", retryBudget);
    if (!Array.isArray(response.value) || response.value.length > 100) throw providerFailure("inbox", "invalid-shape");
    const selected: string[] = [];
    for (const raw of response.value) {
      if (!raw || typeof raw !== "object" || !knownNoticeSender(raw as NoticeMessage)) continue;
      const id = (raw as { id?: unknown }).id;
      if (typeof id !== "string" || !/^[A-Za-z0-9_+=\-/]{1,1024}$/.test(id)) { review++; continue; }
      if (ids.has(id)) continue;
      if (ids.size >= MAX_MESSAGES) { incomplete = true; break; }
      ids.add(id); selected.push(id);
    }
    for (let offset = 0; offset < selected.length; offset += DETAIL_CONCURRENCY) {
      const batch = await Promise.all(selected.slice(offset, offset + DETAIL_CONCURRENCY).map(async id => {
        const detail = new URL(DETAIL_PATH + encodeURIComponent(id), GRAPH);
        detail.searchParams.set("$select", "subject,sender,from,sentDateTime,receivedDateTime,body,internetMessageHeaders");
        const raw = await providerJson(fetcher, detail, { method: "GET", headers, signal }, "message", retryBudget);
        return parsePaymentNotice(raw as NoticeMessage, range);
      }));
      for (const row of batch) {
        if (row.kind === "candidate") notices.push(row.notice);
        else if (row.kind === "review") review++;
      }
    }
    url = nextPage(response["@odata.nextLink"]);
    pages++;
    if (incomplete || (url && (pages >= MAX_PAGES || ids.size >= MAX_MESSAGES))) { incomplete = true; break; }
  }
  return { ...consolidateNotices(notices), review, incomplete, month };
}

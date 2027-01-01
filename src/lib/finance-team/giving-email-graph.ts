import { consolidateNotices, denverDay, emailMonthRange, FINANCE_EMAIL_START, FINANCE_INBOX, knownNoticeSender, parsePaymentNotice, PAYMENT_SENDERS, type NoticeMessage, type PaymentNotice } from "./giving-email";

const GRAPH = "https://graph.microsoft.com";
const INBOX_PATH = `/v1.0/users/${encodeURIComponent(FINANCE_INBOX)}/mailFolders/inbox/messages`;
const DETAIL_PATH = `/v1.0/users/${encodeURIComponent(FINANCE_INBOX)}/messages/`;
const MAX_MESSAGES = 100;
const MAX_PAGES = 10;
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
export class GivingEmailScanError extends Error {
  constructor(public readonly code: "unavailable" | "invalid-month" | "provider") { super(code); }
}

function nextPage(value: unknown): URL | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.length > 8192) throw new GivingEmailScanError("provider");
  let url: URL;
  try { url = new URL(value); } catch { throw new GivingEmailScanError("provider"); }
  if (url.origin !== GRAPH || url.username || url.password || url.hash || decodeURIComponent(url.pathname).toLowerCase() !== decodeURIComponent(INBOX_PATH).toLowerCase()) throw new GivingEmailScanError("provider");
  return url;
}

async function providerJson(fetcher: typeof fetch, url: string | URL, init: RequestInit) {
  // Redirects are never followed with an authorization header. Do not log bodies, headers or tokens.
  try {
    const result = await fetcher(url, { ...init, redirect: "error", cache: "no-store" });
    if (!result.ok) throw new GivingEmailScanError("provider");
    const value: unknown = await result.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new GivingEmailScanError("provider");
    return value as Record<string, unknown>;
  } catch { throw new GivingEmailScanError("provider"); }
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
  const token = await providerJson(fetcher, `https://login.microsoftonline.com/${config.tenant}/oauth2/v2.0/token`, {
    method: "POST", signal, headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: config.client, client_secret: config.secret, grant_type: "client_credentials", scope: "https://graph.microsoft.com/.default" }),
  });
  if (typeof token.access_token !== "string" || !token.access_token || token.access_token.length > 16_384 || /[\r\n]/.test(token.access_token) || typeof token.token_type !== "string" || token.token_type.toLowerCase() !== "bearer") throw new GivingEmailScanError("provider");
  const headers = { Authorization: `Bearer ${token.access_token}`, Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' };
  let url: URL | null = new URL(INBOX_PATH, GRAPH);
  url.searchParams.set("$select", "id,subject,sender,from,sentDateTime,receivedDateTime");
  url.searchParams.set("$filter", `receivedDateTime ge ${range.start} and receivedDateTime lt ${range.end} and (${PAYMENT_SENDERS.map(sender => `from/emailAddress/address eq '${sender}'`).join(" or ")})`);
  url.searchParams.set("$top", "25");
  const notices: PaymentNotice[] = [];
  const ids = new Set<string>();
  let review = 0, pages = 0, incomplete = false;
  while (url) {
    const response = await providerJson(fetcher, url, { method: "GET", headers, signal });
    if (!Array.isArray(response.value) || response.value.length > 100) throw new GivingEmailScanError("provider");
    const selected: string[] = [];
    for (const raw of response.value) {
      if (!raw || typeof raw !== "object" || !knownNoticeSender(raw as NoticeMessage)) continue;
      const id = (raw as { id?: unknown }).id;
      if (typeof id !== "string" || !/^[A-Za-z0-9_+=\-/]{1,1024}$/.test(id)) { review++; continue; }
      if (ids.has(id)) continue;
      if (ids.size >= MAX_MESSAGES) { incomplete = true; break; }
      ids.add(id); selected.push(id);
    }
    for (let offset = 0; offset < selected.length; offset += 5) {
      const batch = await Promise.all(selected.slice(offset, offset + 5).map(async id => {
        const detail = new URL(DETAIL_PATH + encodeURIComponent(id), GRAPH);
        detail.searchParams.set("$select", "subject,sender,from,sentDateTime,receivedDateTime,body,internetMessageHeaders");
        const raw = await providerJson(fetcher, detail, { method: "GET", headers, signal });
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

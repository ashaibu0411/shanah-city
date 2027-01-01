/** Finance email notices are candidates only: never settled transactions or ledger entries. */
export const FINANCE_INBOX = "finance@shanahcity.org";
export const FINANCE_EMAIL_START = "2027-01-01";
export const PAYMENT_SENDERS = ["notifications@bellco.org", "noreply@notifications.cash.app"] as const;
export type PaymentMethod = "zelle" | "cashapp";
export type PaymentNotice = {
  method: PaymentMethod;
  reference: string;
  donorName: string;
  amountCents: number;
  feeCents: number | null;
  /** Received/sent date is a clue, not a verified payment date. */
  noticeDate: string;
  suggestedFund: string | null;
  reportedStatus: "Deposited" | "Complete";
};
export type NoticeMessage = {
  subject?: unknown;
  from?: { emailAddress?: { address?: unknown } };
  sender?: { emailAddress?: { address?: unknown } };
  sentDateTime?: unknown;
  receivedDateTime?: unknown;
  body?: { contentType?: unknown; content?: unknown };
  internetMessageHeaders?: { name?: unknown; value?: unknown }[];
};
export type NoticeResult = { kind: "candidate"; notice: PaymentNotice } | { kind: "ignored" | "review" };

export function denverDay(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (key: string) => parts.find(item => item.type === key)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function midnightDenver(year: number, month: number) {
  const utc = new Date(Date.UTC(year, month - 1, 1, 0));
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", timeZoneName: "longOffset" }).formatToParts(utc).find(p => p.type === "timeZoneName")?.value;
  if (offset !== "GMT-07:00" && offset !== "GMT-06:00") throw new Error("Unexpected Denver offset");
  return new Date(Date.UTC(year, month - 1, 1, offset === "GMT-07:00" ? 7 : 6));
}

export function emailMonthRange(month: string, now = new Date()) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month) || month < FINANCE_EMAIL_START.slice(0, 7) || month > denverDay(now).slice(0, 7)) return null;
  const [year, monthNumber] = month.split("-").map(Number);
  const start = midnightDenver(year, monthNumber);
  const next = midnightDenver(monthNumber === 12 ? year + 1 : year, monthNumber === 12 ? 1 : monthNumber + 1);
  return { start: start.toISOString(), end: new Date(Math.min(next.getTime(), now.getTime())).toISOString() };
}

function safeDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function canonicalEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function knownNoticeSender(message: NoticeMessage): PaymentMethod | null {
  const from = canonicalEmail(message.from?.emailAddress?.address);
  const sender = canonicalEmail(message.sender?.emailAddress?.address);
  if (!sender || sender !== from) return null;
  if (from === PAYMENT_SENDERS[0] && message.subject === "We deposited your payment") return "zelle";
  if (from === PAYMENT_SENDERS[1] && message.subject === "Payment received") return "cashapp";
  return null;
}

// A header is screening evidence, not settlement/identity proof. Require a single
// unambiguous DMARC pass aligned with the expected From domain. Never trust a lookalike sender.
function hasAuthenticationEvidence(message: NoticeMessage, method: PaymentMethod) {
  const headers = Array.isArray(message.internetMessageHeaders) ? message.internetMessageHeaders.filter(header => typeof header?.name === "string" && header.name.toLowerCase() === "authentication-results") : [];
  if (headers.length !== 1 || typeof headers[0].value !== "string" || headers[0].value.length > 4096) return false;
  const expected = method === "zelle" ? "bellco.org" : "notifications.cash.app";
  const value = headers[0].value.toLowerCase();
  const results = value.split(";").filter(part => /\bdmarc\s*=/i.test(part));
  if (results.length !== 1 || !/\bdmarc\s*=\s*pass\b/.test(results[0])) return false;
  const domains = [...results[0].matchAll(/\bheader\.from\s*=\s*([a-z0-9.-]+)(?=\s|$)/g)];
  return domains.length === 1 && domains[0][1] === expected;
}

const AMOUNT = "(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,8})\\.[0-9]{2}";
function cents(value: string) {
  if (!new RegExp(`^${AMOUNT}$`).test(value)) return null;
  const [whole, fraction] = value.replace(/,/g, "").split(".");
  const result = Number(whole) * 100 + Number(fraction);
  return Number.isSafeInteger(result) && result <= 100_000_000 ? result : null;
}
function person(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  return name.length > 1 && name.length <= 100 && /^[\p{L}\p{M}\p{N} .'’\-]+$/u.test(name) ? name : null;
}

export function parsePaymentNotice(message: NoticeMessage, range: { start: string; end: string }): NoticeResult {
  const method = knownNoticeSender(message);
  if (!method) return { kind: "ignored" };
  const received = safeDate(message.receivedDateTime);
  const sent = safeDate(message.sentDateTime);
  if (!received || !sent || received.toISOString() < range.start || received.toISOString() >= range.end || sent.toISOString() < "2027-01-01T07:00:00.000Z" || sent > received || denverDay(received) < FINANCE_EMAIL_START) return { kind: "ignored" };
  if (!hasAuthenticationEvidence(message, method)) return { kind: "review" };
  if (message.body?.contentType !== "text" || typeof message.body.content !== "string" || message.body.content.length > 50_000) return { kind: "review" };
  const body = message.body.content.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
  // Do not process forwards, requests, pending transfers, or ambiguous receipt bodies.
  if (/^\s*(?:From:|Forwarded message|Original message|Subject:)\s*/im.test(body)) return { kind: "review" };
  const noticeDate = denverDay(sent);
  if (method === "zelle") {
    const flattened = body.replace(/\s+/g, " ");
    const pattern = new RegExp(`We have successfully deposited the \\$(${AMOUNT}) payment from (.{2,100}?) \\(confirmation number ([0-9]{6,30})\\) into your account \\(Bellco Credit Union, Business Checking, [Xx*]+[0-9]{4}\\)`, "gi");
    const matches = [...flattened.matchAll(pattern)];
    if (matches.length !== 1 || !/Thank you for using Zelle\./i.test(flattened)) return { kind: "review" };
    const [, amount, name, reference] = matches[0];
    const amountCents = cents(amount), donorName = person(name);
    if (!amountCents || !donorName) return { kind: "review" };
    return { kind: "candidate", notice: { method, amountCents, donorName, reference, noticeDate, feeCents: null, suggestedFund: null, reportedStatus: "Deposited" } };
  }
  const lines = body.split("\n").map(line => line.trim()).filter(Boolean);
  const amounts = lines.filter(line => new RegExp(`^\\+\\$${AMOUNT}$`).test(line));
  const names = lines.filter(line => /^Sender:\s*/i.test(line));
  const recipients = lines.filter(line => /^Recipient:\s*/i.test(line));
  const refs = [...body.matchAll(/^\s*Transaction number\s*\n\s*#(D-[A-Z0-9]{6,30})\s*$/gim)];
  if (amounts.length !== 1 || names.length !== 1 || recipients.length !== 1 || !/^Recipient:\s*Shanah City$/i.test(recipients[0]) || refs.length !== 1 || !lines.some(line => /^Complete$/i.test(line)) || !lines.some(line => /^Payment received$/i.test(line)) || !lines.some(line => /^Cash balance$/i.test(line))) return { kind: "review" };
  const donorName = person(names[0].replace(/^Sender:\s*/i, ""));
  const amountCents = cents(amounts[0].slice(2));
  if (!donorName || !amountCents) return { kind: "review" };
  const amountIndex = lines.indexOf(amounts[0]);
  const description = lines[amountIndex - 1] ?? "";
  const fund = /^For (Offering|Tithe|Seed|Building Fund)$/i.exec(description)?.[1];
  // Known exact labels only; Finance will confirm the actual fund in a later phase.
  const feeLines = lines.filter(line => /\bin added fees$/i.test(line));
  const feeMatch = feeLines.length === 1 ? new RegExp(`^\\$(${AMOUNT}) in added fees$`, "i").exec(feeLines[0]) : null;
  if (feeLines.length && !feeMatch) return { kind: "review" };
  const feeCents = feeMatch ? cents(feeMatch[1]) : null;
  if (feeMatch && (feeCents === null || feeCents > amountCents)) return { kind: "review" };
  return { kind: "candidate", notice: { method, amountCents, donorName, reference: refs[0][1].toUpperCase(), noticeDate, feeCents, suggestedFund: fund ? fund.toLowerCase() : null, reportedStatus: "Complete" } };
}

/** Suppress same-reference repeats; conflicting copies require independent review. */
export function consolidateNotices(notices: PaymentNotice[]) {
  const groups = new Map<string, PaymentNotice[]>();
  for (const notice of notices) {
    const key = `${notice.method}:${notice.reference}`;
    const rows = groups.get(key) ?? [];
    rows.push(notice);
    groups.set(key, rows);
  }
  const candidates: PaymentNotice[] = [];
  let duplicates = 0, conflicts = 0;
  for (const rows of groups.values()) {
    const first = rows[0];
    if (rows.some(row => JSON.stringify(row) !== JSON.stringify(first))) { conflicts += 1; continue; }
    candidates.push(first);
    duplicates += rows.length - 1;
  }
  return { candidates: candidates.sort((a, b) => b.noticeDate.localeCompare(a.noticeDate) || a.reference.localeCompare(b.reference)), duplicates, conflicts };
}

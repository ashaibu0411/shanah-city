import { createHmac, timingSafeEqual } from "node:crypto";

const TOKEN_ID = /^[A-Za-z0-9_-]{4,80}$/;
const TOKEN_EXP = /^\d{10}$/;
/** Covers the following tax year. Voiding the contribution revokes the link. */
export const FINANCE_RECEIPT_TTL_SECONDS = 60 * 60 * 24 * 730;

/** Opaque HMAC token. The URL carries no donor name, email, phone, or member id. */
export function financeReceiptToken(contributionId: string, secret: string, now = new Date()) {
  if (!secret.trim() || !TOKEN_ID.test(contributionId)) return null;
  const exp = Math.floor(now.getTime() / 1000) + FINANCE_RECEIPT_TTL_SECONDS;
  const payload = `${contributionId}.${exp}`;
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyFinanceReceiptToken(token: string, secret: string, now = new Date()):
  | { ok: true; contributionId: string }
  | { ok: false; reason: "missing" | "expired" | "invalid" } {
  if (!secret.trim() || !token.trim() || token.startsWith("pickup.")) return { ok: false, reason: token.trim() ? "invalid" : "missing" };
  const [id, expRaw, signature, extra] = token.split(".");
  if (!id || !expRaw || !signature || extra || !TOKEN_ID.test(id) || !TOKEN_EXP.test(expRaw)) return { ok: false, reason: "invalid" };
  const exp = Number(expRaw);
  if (!Number.isSafeInteger(exp)) return { ok: false, reason: "invalid" };
  const expected = createHmac("sha256", secret).update(`${id}.${expRaw}`).digest("base64url");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return { ok: false, reason: "invalid" };
  if (exp * 1000 <= now.getTime()) return { ok: false, reason: "expired" };
  return { ok: true, contributionId: id };
}

export function readFinanceReceiptToken(token: string, secret: string, now = new Date()) {
  const result = verifyFinanceReceiptToken(token, secret, now);
  return result.ok ? result.contributionId : null;
}

export function financeReceiptUrl(contributionId: string, secret: string, origin = "https://shanahcity.org") {
  const token = financeReceiptToken(contributionId, secret);
  if (!token) return null;
  return `${origin.replace(/\/$/, "")}/give/receipt?t=${encodeURIComponent(token)}`;
}

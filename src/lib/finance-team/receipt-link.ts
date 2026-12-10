import { createHmac, timingSafeEqual } from "node:crypto";

export function financeReceiptToken(contributionId: string, secret: string) {
  if (!secret.trim() || !/^[A-Za-z0-9_-]{4,80}$/.test(contributionId)) return null;
  const signature = createHmac("sha256", secret).update(contributionId).digest("base64url");
  return `${contributionId}.${signature}`;
}

export function readFinanceReceiptToken(token: string, secret: string) {
  const separator = token.indexOf(".");
  if (separator < 1 || !secret.trim()) return null;
  const id = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = createHmac("sha256", secret).update(id).digest("base64url");
  const left = Buffer.from(expected);
  const right = Buffer.from(signature);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  return id;
}

export function financeReceiptUrl(contributionId: string, secret: string, origin = "https://shanahcity.org") {
  const token = financeReceiptToken(contributionId, secret);
  if (!token) return null;
  return `${origin.replace(/\/$/, "")}/give/receipt?t=${encodeURIComponent(token)}`;
}

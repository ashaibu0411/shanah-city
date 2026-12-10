import { createHmac, timingSafeEqual } from "node:crypto";

export const FINANCE_THANK_YOU =
  "Thank you for your generous contribution to Shanah City. Your giving helps us advance the Kingdom of God and make a lasting impact in our community. We deeply appreciate your faithfulness and partnership. God bless you abundantly. — Shanah City Finance Team";

export type AckChannel = "in_app" | "email" | "sms" | "none";
export type AckPreference = "auto" | "in_app" | "email" | "sms" | "none";

export function acknowledgmentBody(): string {
  return FINANCE_THANK_YOU;
}

export function acknowledgmentIncludesAmount(channel: AckChannel): boolean {
  return channel === "none" ? false : channel === "email";
}

export function chooseAcknowledgment(input: {
  donorKind: "member" | "non_app" | "anonymous";
  preference: AckPreference;
  hasEmail: boolean;
  smsAllowed: boolean;
}): { channel: AckChannel; reason: string } {
  if (input.donorKind === "anonymous" || input.preference === "none") {
    return { channel: "none", reason: "no_acknowledgment_requested" };
  }
  if (input.preference === "sms") {
    return input.smsAllowed
      ? { channel: "sms", reason: "preference" }
      : { channel: "none", reason: "sms_not_allowed" };
  }
  if (input.preference === "email") {
    return input.hasEmail
      ? { channel: "email", reason: "preference" }
      : { channel: "none", reason: "missing_email" };
  }
  if (input.preference === "in_app" || input.donorKind === "member") {
    return { channel: "in_app", reason: input.preference === "auto" ? "app_member" : "preference" };
  }
  if (input.hasEmail) return { channel: "email", reason: "non_app_email" };
  if (input.smsAllowed) return { channel: "sms", reason: "non_app_sms" };
  return { channel: "none", reason: "no_eligible_channel" };
}

export function acknowledgmentKey(contributionId: string, channel: AckChannel, resend = 0): string {
  return resend > 0 ? `ack:${contributionId}:${channel}:resend:${resend}` : `ack:${contributionId}:${channel}`;
}

export const FINANCE_ACK_METHODS = new Set([
  "cash",
  "check",
  "zelle",
  "cashapp",
  "cash_app",
  "bank",
  "banktransfer",
  "bank_transfer",
  "ach",
  "wire",
  "transfer",
  "stripe",
  "anedot",
]);

export function financeMethodAllowsSms(method: string) {
  return FINANCE_ACK_METHODS.has(method.trim().toLowerCase().replace(/[\s-]/g, "_").replace(/_+/g, "_"));
}

/** Isolated from SMS_SENDING_ENABLED so Covenant Partner fundraising stays off. */
export function financeSmsAckEnabled(env: { FINANCE_SMS_ACK_APPROVED?: string }) {
  return env.FINANCE_SMS_ACK_APPROVED === "true";
}

export function smsThankYouBody(receiptUrl?: string | null): string {
  const link = receiptUrl?.trim();
  const receipt = link ? ` Receipt: ${link}` : "";
  return `${FINANCE_THANK_YOU}${receipt}`;
}

const SETTLED_ACK = new Set(["delivered", "accepted", "queued", "attempted"]);

/** A split, match, or reconciliation must not create a second acknowledgement. */
export function acknowledgmentAlreadySettled(statuses: string[], resend = 0) {
  if (resend > 0) return false;
  return statuses.some((status) => SETTLED_ACK.has(status));
}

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

export function financeAckDedupeKey(contributionId: string) {
  return `finance-ack:${contributionId}`;
}

/** A failed or unfinished delivery can be claimed again. A delivered gift is not sent twice. */
export function shouldAttemptAcknowledgment(status: string | null, resend: number) {
  if (!status) return true;
  if (status === "skipped_preview" || status === "skipped_no_consent") return false;
  if (resend > 0) return status === "failed" || status === "attempted" || status === "queued";
  return status === "queued" || status === "failed" || status === "attempted";
}

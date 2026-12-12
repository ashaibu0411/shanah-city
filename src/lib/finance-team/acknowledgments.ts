import { charitableAcknowledgment } from "@/lib/finance-team/church-legal";

export const FINANCE_THANK_YOU =
  "Thank you for your generous contribution to Shanah City. Your giving helps us advance the Kingdom of God and make a lasting impact in our community. We deeply appreciate your faithfulness and partnership. God bless you abundantly. — Shanah City Finance Team";

export type AckChannel = "in_app" | "email" | "sms" | "whatsapp" | "none";
export type AckPreference = "auto" | "in_app" | "email" | "sms" | "whatsapp" | "none";

export function acknowledgmentBody(): string {
  return charitableAcknowledgment();
}

export function acknowledgmentIncludesAmount(channel: AckChannel): boolean {
  return channel === "none" ? false : channel === "email";
}

export function chooseAcknowledgment(input: {
  donorKind: "member" | "non_app" | "anonymous";
  preference: AckPreference;
  hasEmail: boolean;
  smsAllowed: boolean;
  /** False when the person has an account but no current app installation. Omitted keeps the prior member path. */
  activeApp?: boolean;
  /** True only after the finance template is approved, the workflow is enabled, and a controlled test passed. */
  whatsAppAllowed?: boolean;
}): { channel: AckChannel; reason: string } {
  if (input.donorKind === "anonymous" || input.preference === "none") {
    return { channel: "none", reason: "no_acknowledgment_requested" };
  }
  if (input.preference === "whatsapp") {
    return input.whatsAppAllowed
      ? { channel: "whatsapp", reason: "preference" }
      : { channel: "none", reason: "whatsapp_not_activated" };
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
  const activeApp = input.donorKind === "member" && input.activeApp !== false;
  if (input.preference === "in_app" || (input.donorKind === "member" && activeApp)) {
    return { channel: "in_app", reason: input.preference === "auto" ? "app_member" : "preference" };
  }
  if (input.hasEmail) return { channel: "email", reason: "non_app_email" };
  if (input.smsAllowed) return { channel: "sms", reason: "non_app_sms" };
  if (input.whatsAppAllowed) return { channel: "whatsapp", reason: "non_app_whatsapp" };
  return { channel: "none", reason: "no_eligible_channel" };
}

/** WhatsApp is prepared for donors without the app, or for an explicit request. It does not replace an allowed SMS acknowledgment. */
export function financeWhatsAppAckReady(input: {
  donorKind: "member" | "non_app" | "anonymous";
  status: string;
  explicitWhatsApp: boolean;
  activeApp: boolean;
  phone: string | null;
  whatsAppConsented: boolean;
  whatsAppOptedOut: boolean;
  templateApproved: boolean;
  workflowEnabled: boolean;
  testPassed: boolean;
}) {
  if (input.donorKind === "anonymous" || input.status !== "verified") return false;
  if (input.activeApp && !input.explicitWhatsApp) return false;
  if (input.donorKind === "member" && !input.explicitWhatsApp) return false;
  return Boolean(input.phone)
    && input.whatsAppConsented
    && !input.whatsAppOptedOut
    && input.templateApproved
    && input.workflowEnabled
    && input.testPassed;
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

const NON_MEMBER_CASH_METHODS = new Set(["cash", "check", "zelle", "cashapp", "cash_app"]);

/** A non-member cash-style gift can use SMS only after Finance verifies it and the phone has its own SMS consent. */
export function nonMemberSmsAckReady(input: {
  donorKind: "member" | "non_app" | "anonymous";
  status: string;
  method: string;
  phone: string | null;
  smsConsented: boolean;
  smsOptedOut: boolean;
}) {
  const method = input.method.trim().toLowerCase().replace(/[\s-]/g, "_").replace(/_+/g, "_");
  return input.donorKind === "non_app"
    && input.status === "verified"
    && NON_MEMBER_CASH_METHODS.has(method)
    && Boolean(input.phone)
    && input.smsConsented
    && !input.smsOptedOut;
}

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

const SETTLED_ACK = new Set(["delivered", "accepted", "pending", "queued", "attempted"]);

/** A split, match, or reconciliation must not create a second acknowledgement. */
export function acknowledgmentAlreadySettled(statuses: string[], resend = 0) {
  if (resend > 0) return false;
  return statuses.some((status) => SETTLED_ACK.has(status));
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

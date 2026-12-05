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

export function smsThankYouBody(): string {
  return `${FINANCE_THANK_YOU} Reply STOP to opt out or HELP for help.`;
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

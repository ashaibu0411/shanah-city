import { composeOutboundSms } from "@/lib/communications/sms-compose";
import { canSendSms, normalizeUsPhone, safeKidsSmsBody } from "@/lib/sms-server";

/**
 * Server-side SMS preparation only. Never sends an SMS.
 * Campaign approval and a separate audited transport are required before delivery.
 */
export type ShanahSmsKind =
  | "announcement"
  | "service_reminder"
  | "event_reminder"
  | "ministry_update"
  | "visitor_followup"
  | "kids_checkin"
  | "kids_checkout"
  | "kids_contact";

type SmsDraft = {
  kind: ShanahSmsKind;
  phone: string;
  subject: string;
  body: string;
  purpose: "marketing" | "transactional";
  segments: number;
  encoding: "gsm" | "unicode";
  estimatedUsd: number;
  estimateNote: string;
};

function safePlainText(value: string, max: number): string {
  return value.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function buildShanahSmsDraft(input: {
  kind: ShanahSmsKind;
  phone: string;
  title?: string;
  detail?: string;
}): SmsDraft {
  const phone = normalizeUsPhone(input.phone);
  if (!phone) throw new Error("Valid US mobile number required.");
  const title = safePlainText(input.title ?? "", 70);
  const detail = safePlainText(input.detail ?? "", 240);
  const source = input.kind.startsWith("kids_")
    ? safeKidsSmsBody(input.kind === "kids_checkin" ? "checkin" : input.kind === "kids_checkout" ? "checkout" : "contact")
    : detail;
  if (!input.kind.startsWith("kids_") && (!title || !detail)) throw new Error("Title and message are required.");
  const composed = composeOutboundSms(source);
  return {
    kind: input.kind,
    phone,
    subject: title,
    purpose: input.kind.startsWith("kids_") ? "transactional" : "marketing",
    body: composed.body,
    segments: composed.segments,
    encoding: composed.encoding,
    estimatedUsd: composed.estimatedUsd,
    estimateNote: composed.estimateNote,
  };
}

export async function prepareShanahSms(input: Parameters<typeof buildShanahSmsDraft>[0]) {
  const draft = buildShanahSmsDraft(input);
  const eligible = await canSendSms(draft.phone, draft.purpose);
  return {
    ...draft,
    eligible,
    // Hard stop: preparing a draft never calls Twilio, even if the sending flag is enabled.
    deliveryStatus: "not_sent" as const,
    requiresCampaignApproval: true as const,
  };
}

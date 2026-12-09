/** Carrier and campaign rules that do not touch the database. */

export const SMS_PURPOSES = [
  "announcement",
  "service_reminder",
  "event_reminder",
  "ministry_update",
  "visitor_followup",
  "kids_checkin",
  "kids_checkout",
  "kids_contact",
] as const;

export type SmsPurpose = (typeof SMS_PURPOSES)[number];

export type SmsDeliveryStatus =
  | "queued"
  | "sending"
  | "sent"
  | "delivered"
  | "undelivered"
  | "failed"
  | "suppressed";

const STOP_WORDS = ["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"];
const START_WORDS = ["START", "UNSTOP"];

export function classifySmsKeyword(body: string, optOutType?: string | null): "stop" | "start" | "help" | "ignored" {
  const typed = (optOutType ?? "").trim().toUpperCase();
  if (typed === "STOP") return "stop";
  if (typed === "START") return "start";
  if (typed === "HELP") return "help";
  const keyword = body.trim().split(/\s+/)[0]?.toUpperCase() ?? "";
  if (STOP_WORDS.includes(keyword)) return "stop";
  if (START_WORDS.includes(keyword)) return "start";
  if (keyword === "HELP" || keyword === "INFO") return "help";
  return "ignored";
}

/** START records the carrier keyword and does not grant a new consent category. */
export function startRestoresConsent() {
  return false;
}

const TERMINAL = new Set<SmsDeliveryStatus>(["delivered", "undelivered", "failed", "suppressed"]);
const PROGRESS: Record<string, number> = { queued: 0, sending: 1, sent: 2 };

/** Twilio "accepted" means the API took the message. It is not delivery. */
export function mapTwilioMessageStatus(value: string): SmsDeliveryStatus | null {
  const status = value.trim().toLowerCase();
  if (status === "accepted" || status === "queued" || status === "scheduled") return "queued";
  if (status === "sending") return "sending";
  if (status === "sent") return "sent";
  if (status === "delivered") return "delivered";
  if (status === "undelivered") return "undelivered";
  if (status === "failed") return "failed";
  return null;
}

export function nextDeliveryStatus(current: SmsDeliveryStatus, incoming: SmsDeliveryStatus): SmsDeliveryStatus {
  if (current === incoming) return current;
  if (TERMINAL.has(current)) return current;
  if (TERMINAL.has(incoming)) return incoming;
  return (PROGRESS[incoming] ?? -1) >= (PROGRESS[current] ?? -1) ? incoming : current;
}

const GSM_BASIC = new Set(
  Array.from("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"),
);
const GSM_EXTENDED = new Set(Array.from("^{}\\[~]|€"));

export function smsSegmentCount(body: string) {
  let units = 0;
  let unicode = false;
  for (const char of body) {
    if (GSM_BASIC.has(char)) units += 1;
    else if (GSM_EXTENDED.has(char)) units += 2;
    else {
      unicode = true;
      break;
    }
  }
  const length = Array.from(body).length;
  if (unicode) {
    const segments = length === 0 ? 0 : length <= 70 ? 1 : Math.ceil(length / 67);
    return { encoding: "unicode" as const, length, segments };
  }
  const segments = units === 0 ? 0 : units <= 160 ? 1 : Math.ceil(units / 153);
  return { encoding: "gsm" as const, length: units, segments };
}

export function messagingIdentityMatches(params: { accountSid?: string; messagingServiceSid?: string }, expected: { accountSid: string; messagingServiceSid: string }) {
  if (!expected.accountSid || !expected.messagingServiceSid) return false;
  if (params.accountSid && params.accountSid !== expected.accountSid) return false;
  if (params.messagingServiceSid && params.messagingServiceSid !== expected.messagingServiceSid) return false;
  return true;
}

/** The pastor test is its own switch. It stays off while automatic SMS is enabled. */
export function pastorTestSendingAuthorized(env: { SMS_SENDING_ENABLED?: string; SMS_PASTOR_TEST_SENDING?: string }) {
  return env.SMS_PASTOR_TEST_SENDING === "true" && env.SMS_SENDING_ENABLED !== "true";
}

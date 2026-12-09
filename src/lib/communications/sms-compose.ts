import { smsSegmentCount } from "@/lib/sms-policy";

/** Twilio's published US long-code outbound SMS rate. Carrier fees are not included, and this is not an invoice. */
export const SMS_SEGMENT_USD = 0.0083;

const GSM_PUNCTUATION: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201C": "\"",
  "\u201D": "\"",
  "\u2013": "-",
  "\u2014": "-",
  "\u2026": "...",
  "\u00A0": " ",
  "\u2022": "-",
  "\u00B7": "-",
};

const OPT_OUT = "Reply STOP to opt out.";
export const SMS_BRAND = "SHANAH CITY";

export function foldGsmPunctuation(value: string) {
  let next = "";
  for (const char of value) next += GSM_PUNCTUATION[char] ?? char;
  return next.replace(/[\t\r\n ]+/g, " ").trim();
}

function withoutOptOut(value: string) {
  return value
    .replace(/(?:\s*Reply STOP to opt out\.)+$/i, "")
    .replace(/(?:\s*Reply STOP\b[^.]*\.)+$/i, "")
    .trim();
}

/** The exact SMS body. The subject is not inserted. Branding and the opt-out line appear once. */
export function composeOutboundSms(raw: string, usdPerSegment = SMS_SEGMENT_USD) {
  let text = withoutOptOut(foldGsmPunctuation(raw));
  const kids = /^shanah kids\b/i.test(text);
  text = text.replace(/^(?:shanah city\s*[-:—]\s*)+/i, "");
  text = text.replace(/^[^.]{0,120}\.\s*shanah city:\s*/i, "");
  text = text.replace(/^(?:shanah city:\s*)+/i, "");
  if (kids) text = text.replace(/^shanah kids:\s*/i, "");
  text = text.replace(/\s+/g, " ").trim();
  if (!text) throw new Error("Write the message recipients should read.");
  const body = `${kids ? "Shanah Kids" : SMS_BRAND}: ${text} ${OPT_OUT}`;
  const measured = smsSegmentCount(body);
  const estimatedUsd = Math.round(measured.segments * usdPerSegment * 10000) / 10000;
  return {
    body,
    ...measured,
    estimatedUsd,
    estimateNote: "Estimated from Twilio's published US long-code outbound rate, before carrier fees.",
  };
}

export function communicationsTransmissionEnabled(env: { COMMUNICATIONS_TRANSMISSION_ENABLED?: string; SMS_SENDING_ENABLED?: string }) {
  return env.COMMUNICATIONS_TRANSMISSION_ENABLED === "true" && env.SMS_SENDING_ENABLED === "true";
}

function flagOn(value: string | undefined) {
  return value === "true";
}

/** Individual texts. This flag does not enable finance, covenant, group, bulk, or scheduled SMS. */
export function communicationsIndividualEnabled(env: { COMMUNICATIONS_INDIVIDUAL_ENABLED?: string }) {
  return flagOn(env.COMMUNICATIONS_INDIVIDUAL_ENABLED);
}

export function communicationsGroupEnabled(env: { COMMUNICATIONS_GROUP_ENABLED?: string }) {
  return flagOn(env.COMMUNICATIONS_GROUP_ENABLED);
}

export function communicationsBulkEnabled(env: { COMMUNICATIONS_BULK_ENABLED?: string }) {
  return flagOn(env.COMMUNICATIONS_BULK_ENABLED);
}

export function communicationsSchedulerEnabled(env: { COMMUNICATIONS_SCHEDULER_ENABLED?: string }) {
  return flagOn(env.COMMUNICATIONS_SCHEDULER_ENABLED);
}

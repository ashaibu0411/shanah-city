/** Parent notices for Shanah Kids. SMS never includes a child name, health detail, or pickup code. */

export const KIDS_NOTICE_KINDS = ["check_in", "request", "pickup", "urgent", "checkout"] as const;
export type KidsNoticeKind = (typeof KIDS_NOTICE_KINDS)[number];

const COPY: Record<KidsNoticeKind, string> = {
  check_in: "Check-in is confirmed. Sign in to the church app for private pickup details.",
  request: "Please come to the Shanah Kids desk when you can.",
  pickup: "Please come to the Shanah Kids desk for pickup.",
  urgent: "Please contact the Shanah Kids teacher as soon as you can.",
  checkout: "Checkout is confirmed.",
};

export function kidsNoticeKind(value: string): KidsNoticeKind | null {
  return (KIDS_NOTICE_KINDS as readonly string[]).includes(value) ? (value as KidsNoticeKind) : null;
}

export function kidsNoticeCopy(kind: KidsNoticeKind) {
  return `Shanah Kids: ${COPY[kind]}`;
}

/** Utility template bodies for Meta review. No child name, medical detail, or pickup code. */
export const KIDS_WHATSAPP_TEMPLATE_COPY = {
  kids_checkin_confirmation: `Shanah Kids: ${COPY.check_in}`,
  kids_request_parent: `Shanah Kids: ${COPY.request}`,
  kids_ready_for_pickup: `Shanah Kids: ${COPY.pickup}`,
  kids_urgent_attention: `Shanah Kids: ${COPY.urgent}`,
  kids_checkout_confirmation: `Shanah Kids: ${COPY.checkout}`,
} as const;

const WHATSAPP_TEMPLATE_KIND: Record<string, KidsNoticeKind> = {
  check_in: "check_in",
  kids_checkin_confirmation: "check_in",
  request: "request",
  kids_request_parent: "request",
  pickup: "pickup",
  kids_ready_for_pickup: "pickup",
  urgent: "urgent",
  kids_urgent_attention: "urgent",
  checkout: "checkout",
  kids_checkout_confirmation: "checkout",
};

export function kidsNoticeLeaks(body: string, secrets: string[]) {
  const haystack = body.toLowerCase();
  return secrets.some((secret) => secret.trim().length >= 3 && haystack.includes(secret.trim().toLowerCase()));
}

export type KidsDigitalPreference = "sms" | "whatsapp";

export type KidsChannelChoice = {
  channel: "app" | "sms" | "whatsapp" | "call";
  status: "App notification sent" | "SMS submitted" | "WhatsApp held" | "SMS consent required" | "WhatsApp consent required" | "Call parent";
};

export function kidsSmsPurpose(kind: KidsNoticeKind) {
  if (kind === "check_in") return "kids_checkin";
  if (kind === "checkout") return "kids_checkout";
  return "kids_contact";
}

/** Five approved utility templates, one per parent notice. SMS consent is not accepted here. */
export function kidsWhatsAppTemplates(raw: string | undefined) {
  const templates = new Map<KidsNoticeKind, string>();
  for (const part of (raw ?? "").split(",")) {
    const [kindRaw, sidRaw] = part.split("=");
    const kind = WHATSAPP_TEMPLATE_KIND[(kindRaw ?? "").trim()] ?? null;
    const sid = (sidRaw ?? "").trim();
    if (!kind || !/^HX[0-9a-f]{32}$/i.test(sid)) continue;
    templates.set(kind, sid);
  }
  return templates;
}

export function kidsWhatsAppConfigured(raw: string | undefined) {
  const templates = kidsWhatsAppTemplates(raw);
  return KIDS_NOTICE_KINDS.every((kind) => templates.has(kind));
}

export function kidsWhatsAppTransmissionEnabled(env: {
  COMMUNICATIONS_KIDS_WHATSAPP_ENABLED?: string;
  TWILIO_WHATSAPP_SENDER?: string;
  TWILIO_WHATSAPP_KIDS_TEMPLATE_SIDS?: string;
}) {
  return env.COMMUNICATIONS_KIDS_WHATSAPP_ENABLED === "true"
    && Boolean(env.TWILIO_WHATSAPP_SENDER?.trim())
    && kidsWhatsAppConfigured(env.TWILIO_WHATSAPP_KIDS_TEMPLATE_SIDS);
}

function smsChannelReady(input: { smsEnabled: boolean; paused: boolean; consented: boolean; optedOut: boolean; phone: string | null }) {
  return Boolean(input.phone) && input.smsEnabled && !input.paused && input.consented && !input.optedOut;
}

/** Kids WhatsApp stays held until the matching template is approved, its workflow is enabled, and a controlled test passed. */
export function kidsWhatsAppMaySend(input: { templateApproved: boolean; workflowEnabled: boolean; testPassed: boolean }) {
  return input.templateApproved && input.workflowEnabled && input.testPassed;
}

const KIDS_TEMPLATE_KEYS: Record<KidsNoticeKind, string> = {
  check_in: "kids_checkin_confirmation",
  request: "kids_request_parent",
  pickup: "kids_ready_for_pickup",
  urgent: "kids_urgent_attention",
  checkout: "kids_checkout_confirmation",
};

export function kidsTemplateKey(kind: KidsNoticeKind) {
  return KIDS_TEMPLATE_KEYS[kind];
}

function whatsAppChannelReady(input: { whatsAppEnabled?: boolean; whatsAppReady?: boolean; whatsAppConsented?: boolean; whatsAppOptedOut?: boolean; phone: string | null }) {
  return Boolean(input.phone) && input.whatsAppEnabled === true && input.whatsAppReady === true && input.whatsAppConsented === true && input.whatsAppOptedOut !== true;
}

export function chooseKidsChannel(input: {
  hasAppChannel: boolean;
  smsEnabled: boolean;
  paused: boolean;
  consented: boolean;
  optedOut: boolean;
  phone: string | null;
  preference?: KidsDigitalPreference | null;
  whatsAppEnabled?: boolean;
  whatsAppReady?: boolean;
  whatsAppConsented?: boolean;
  whatsAppOptedOut?: boolean;
}): KidsChannelChoice {
  if (input.hasAppChannel) {
    if (input.preference === "whatsapp" && whatsAppChannelReady(input)) return { channel: "whatsapp", status: "WhatsApp held" };
    if (input.preference === "sms" && smsChannelReady(input)) return { channel: "sms", status: "SMS submitted" };
    return { channel: "app", status: "App notification sent" };
  }
  if (!input.phone) return { channel: "call", status: "Call parent" };
  const sms = smsChannelReady(input);
  const whatsapp = whatsAppChannelReady(input);
  if (input.preference === "whatsapp") {
    if (whatsapp) return { channel: "whatsapp", status: "WhatsApp held" };
    if (input.whatsAppOptedOut || input.whatsAppConsented === false) return { channel: "call", status: "WhatsApp consent required" };
    return { channel: "call", status: "Call parent" };
  }
  if (input.preference === "sms") {
    if (sms) return { channel: "sms", status: "SMS submitted" };
    if (!input.consented || input.optedOut) return { channel: "call", status: "SMS consent required" };
    return { channel: "call", status: "Call parent" };
  }
  if (sms) return { channel: "sms", status: "SMS submitted" };
  if (whatsapp) return { channel: "whatsapp", status: "WhatsApp held" };
  if (!input.consented || input.optedOut) return { channel: "call", status: "SMS consent required" };
  return { channel: "call", status: "Call parent" };
}

/** One routine notice per parent, kind, service, and Denver day. Siblings share it. */
export function kidsNoticeKey(input: { kind: KidsNoticeKind; parentKey: string; service: string; day: string }) {
  return `kids:${input.kind}:${input.parentKey}:${input.service}:${input.day}`;
}

export function denverServiceDay(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

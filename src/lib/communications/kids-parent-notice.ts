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

export function kidsNoticeLeaks(body: string, secrets: string[]) {
  const haystack = body.toLowerCase();
  return secrets.some((secret) => secret.trim().length >= 3 && haystack.includes(secret.trim().toLowerCase()));
}

export type KidsChannelChoice = {
  channel: "app" | "sms" | "call";
  status: "App notification sent" | "SMS submitted" | "SMS consent required" | "Call parent";
};

export function chooseKidsChannel(input: {
  hasAppChannel: boolean;
  smsEnabled: boolean;
  paused: boolean;
  consented: boolean;
  optedOut: boolean;
  phone: string | null;
}): KidsChannelChoice {
  if (input.hasAppChannel) return { channel: "app", status: "App notification sent" };
  if (!input.phone) return { channel: "call", status: "Call parent" };
  if (!input.consented || input.optedOut) return { channel: "call", status: "SMS consent required" };
  if (!input.smsEnabled || input.paused) return { channel: "call", status: "Call parent" };
  return { channel: "sms", status: "SMS submitted" };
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

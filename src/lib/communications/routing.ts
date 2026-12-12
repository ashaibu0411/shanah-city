/** Shared channel decision. A user account is not treated as an active app installation. */

export type RouteChannel = "app" | "whatsapp" | "sms" | "email" | "manual";
export type ExternalChannel = "whatsapp" | "sms" | "email";
export type RoutePurpose = "general" | "announcement" | "giving" | "kids" | "visitor" | "leadership";

export type RouteInput = {
  hasAccount?: boolean;
  activeApp: boolean;
  pushAllowed?: boolean;
  explicitExternal?: ExternalChannel | null;
  preferredExternal?: ExternalChannel | null;
  whatsAppConsented?: boolean;
  smsConsented?: boolean;
  emailConsented?: boolean;
  whatsAppOptedOut?: boolean;
  smsOptedOut?: boolean;
  emailOptedOut?: boolean;
  whatsAppReady?: boolean;
  smsReady?: boolean;
  emailReady?: boolean;
  purposeAllowsEmail?: boolean;
  announcementOptIn?: boolean;
  purpose?: RoutePurpose;
};

export function routeCommunication(input: RouteInput): { channel: RouteChannel; reason: string } {
  if (input.purpose === "announcement" && input.announcementOptIn !== true) {
    return { channel: "manual", reason: "announcements_require_opt_in" };
  }
  const explicit = input.explicitExternal ?? null;
  const allowed = (channel: ExternalChannel) => {
    if (channel === "whatsapp") return input.whatsAppConsented === true && input.whatsAppOptedOut !== true && input.whatsAppReady !== false;
    if (channel === "sms") return input.smsConsented === true && input.smsOptedOut !== true && input.smsReady !== false;
    return input.purposeAllowsEmail !== false && input.emailConsented === true && input.emailOptedOut !== true && input.emailReady !== false;
  };
  if (explicit) {
    if (allowed(explicit)) return { channel: explicit, reason: `explicit_${explicit}` };
    if (input.activeApp && input.pushAllowed !== false) return { channel: "app", reason: "external_unavailable" };
    return { channel: "manual", reason: "explicit_channel_unavailable" };
  }
  if (input.activeApp && input.pushAllowed !== false) {
    return { channel: "app", reason: input.hasAccount ? "active_installation" : "active_app" };
  }
  const order: ExternalChannel[] = [];
  if (input.preferredExternal) order.push(input.preferredExternal);
  for (const channel of ["whatsapp", "sms", "email"] as const) {
    if (!order.includes(channel)) order.push(channel);
  }
  for (const channel of order) {
    if (!allowed(channel)) continue;
    return { channel, reason: `consented_${channel}` };
  }
  if (input.hasAccount && !input.activeApp) return { channel: "manual", reason: "account_without_active_app" };
  return { channel: "manual", reason: "no_permitted_channel" };
}

/** One key per ministry event so a second channel cannot duplicate it. */
export function communicationIdempotencyKey(parts: string[]) {
  return parts.map((part) => part.trim()).filter(Boolean).join(":");
}

export function leadershipReminderDecision(input: {
  activeApp: boolean;
  externalOptIn: ExternalChannel | null;
  whatsAppConsented?: boolean;
  smsConsented?: boolean;
  acknowledged: boolean;
  completed?: boolean;
  quietHours: boolean;
  delayElapsed: boolean;
  cooldownElapsed: boolean;
  /** External leadership reminders stay off until the template is approved and a controlled test is recorded. */
  externalReady?: boolean;
}) {
  if (input.acknowledged || input.completed) return { channel: "manual" as const, reason: input.completed ? "completed" : "acknowledged" };
  if (!input.delayElapsed || !input.cooldownElapsed || input.quietHours) return { channel: "app" as const, reason: "waiting" };
  if (!input.externalOptIn) return { channel: input.activeApp ? "app" as const : "manual" as const, reason: "app_default" };
  if (input.externalReady !== true) return { channel: input.activeApp ? "app" as const : "manual" as const, reason: "external_not_activated" };
  return routeCommunication({
    activeApp: input.activeApp,
    explicitExternal: input.externalOptIn,
    whatsAppConsented: input.whatsAppConsented,
    smsConsented: input.smsConsented,
    whatsAppReady: true,
    smsReady: true,
    purpose: "leadership",
    purposeAllowsEmail: false,
  });
}

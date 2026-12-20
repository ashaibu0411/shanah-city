/**
 * Ask Shepherd — server-side and public UI flags (defaults off).
 */
export function isAskShepherdEnabledServer(): boolean {
  return process.env.ASK_SHEPHERD_ENABLED === "1" || process.env.ASK_SHEPHERD_ENABLED === "true";
}

export function isAskShepherdUiPublicEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ASK_SHEPHERD === "1" || process.env.NEXT_PUBLIC_ASK_SHEPHERD === "true";
}

export function isAskShepherdMeetingIntelligenceEnabled(): boolean {
  return (
    process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED === "1" ||
    process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED === "true"
  );
}

/**
 * Safety gate: production AI meeting intelligence remains disabled until
 * synthetic verification has been completed by leadership and explicitly enabled.
 */
export function isAskShepherdMeetingIntelligenceVerified(): boolean {
  return (
    process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED === "1" ||
    process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED === "true"
  );
}

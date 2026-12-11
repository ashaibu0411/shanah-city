/** Canonical A2P disclosure — keep in sync with /sms-consent and Twilio campaign registration. */
export const SMS_CONSENT_DISCLOSURE_VERSION = "2026-12-10";

/**
 * Verified by the Senior Pastor in the Twilio Console on 2026-12-10.
 * Campaign Shanah City - CHARITY, status Approved.
 */
export const SMS_CONSENT_CAMPAIGN_SID = "CM1d112aec97f24792a1064965d7df4ff2";
export const SMS_CONSENT_CAMPAIGN_DESCRIPTION =
  "Messages include church announcements, service reminders, upcoming events, ministry updates, visitor follow-ups and children's ministry notifications.";
export const SMS_KIDS_SAMPLE_MESSAGE =
  "Shanah City Church Kids Ministry: Your attention is requested at the Kids Ministry check-in station. Please contact a team member. Reply STOP to unsubscribe.";

/** Stored on new opt-ins only. Older consent rows keep the scope they were given. */
export const SMS_KIDS_SCOPE_TOKEN = "childrens-ministry";
export const SMS_CONSENT_CAMPAIGN_SCOPE =
  "shanah-city-church-sms:announcements,events,ministry-updates,visitor-follow-up,childrens-ministry";

export const SMS_PROGRAM_NAME = "Shanah City Church SMS";

export const SMS_CONSENT_DISCLOSURE_TEXT =
  "I agree to receive recurring text messages from Shanah City Church regarding church announcements, upcoming events, ministry updates, visitor follow-ups, and children's ministry notifications, including check-in, checkout, pickup, and parent assistance. Message frequency varies. Message and data rates may apply. Reply STOP to unsubscribe or HELP for assistance. Consent to receive SMS messages is entirely voluntary and is not a condition of membership, account registration, donations, event participation or receiving church services.";

/** A prior opt-in is not rewritten. Kids SMS requires this scope or the disclosure that names it. */
export function smsConsentCoversKids(input: { source?: string | null; disclosureVersion?: string | null }) {
  if (input.disclosureVersion === SMS_CONSENT_DISCLOSURE_VERSION) return true;
  const source = input.source ?? "";
  const scope = source.includes("|") ? source.slice(source.indexOf("|") + 1) : source;
  return scope.split(",").includes(SMS_KIDS_SCOPE_TOKEN);
}

/** What an administrator should see. An older opt-in is not described as covering children's ministry. */
export function smsConsentPurposeSummary(input: { active: boolean; source?: string | null; disclosureVersion?: string | null }) {
  if (!input.active) return "None until a new consent form is submitted.";
  const shared = "Announcements, services, events, ministry updates, and visitor follow-up";
  if (smsConsentCoversKids(input)) return `${shared}, and children's ministry notifications.`;
  return `${shared}. Children's ministry notifications are not included until the current consent form is submitted.`;
}
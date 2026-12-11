/**
 * Senior Pastor authorization on December 11, 2026.
 * This is a church operating decision. It is not a Twilio or Meta approval.
 * The carrier campaign remains the December 10, 2026 CHARITY approval.
 */
export const PASTOR_COMMUNICATIONS_AUTHORIZATION = {
  authorizedBy: "Senior Pastor",
  authorizedOn: "2026-12-11",
  statement:
    "The Senior Pastor authorized use of the existing approved Shanah City CHARITY campaign, Messaging Service, and phone number for church communications already built in Shanah City.",
  carrierApproval:
    "Twilio campaign CM1d112aec97f24792a1064965d7df4ff2 was already Approved on December 10, 2026. No later carrier approval is recorded here.",
  whatsAppSender:
    "The Senior Pastor confirmed the existing WhatsApp sender in the Twilio Console. Display name Shanah City. Status Online. No new sender, phone number, or Meta Business account was created.",
  withheld:
    "Automated WhatsApp notifications stay off until the applicable templates are approved and tested. This authorization does not release historical contribution texts or retrospective Covenant reminders.",
} as const;

/** Quiet-hour finance texts created before this moment are never released. */
export const PASTOR_AUTHORIZATION_AT = new Date("2026-12-11T22:00:00.000Z");

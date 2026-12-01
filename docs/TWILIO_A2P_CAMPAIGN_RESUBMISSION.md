# Twilio A2P 10DLC — campaign message flow (do not resubmit until live verification)

Prior rejection 30923 (forced consent) is addressed on `https://shanahcity.org/sms-consent`. Do not resubmit the campaign until the live page is verified.

## Public URLs (production)

| Resource | URL |
|----------|-----|
| Dedicated SMS opt-in form | https://shanahcity.org/sms-consent |
| Privacy Policy | https://shanahcity.org/privacy |
| Terms & Conditions | https://shanahcity.org/terms |
| Guest form (optional SMS checkbox, separate) | https://shanahcity.org/guest |

All pages are public: no sign-in, no app install, no member shell.

## Enabled opt-in methods (message flow text for Twilio)

Copy for campaign **message flow** field:

```
1. Website form (primary): End users visit https://shanahcity.org/sms-consent. The Optional SMS Consent checkbox is unchecked by default. Privacy Policy and Terms of Service links are beside the disclosure. Subscribe to SMS records consent only when the box is checked. No thanks leaves the page without creating consent. A phone number alone is not consent. Disclosure version 2026-12-01. This form does not create an account, donation, event registration, or guest record.

2. Guest connection form (secondary, optional): On https://shanahcity.org/guest, users may leave the separate SMS checkbox unchecked and still submit. SMS consent is not required. When checked, consent is recorded with source guest-web-form.

3. In-person (documented): Welcome team may offer a connection card or tablet with the same optional unchecked SMS checkbox and disclosure. Staff enter affirmative opt-ins only when the attendee checks the box. Verbal-only opt-in is not used.

4. Carrier keywords: Subscribers may text HELP for assistance or STOP to unsubscribe. STOP remains suppressed. A later START keyword does not restore campaign consent; a new checkbox opt-in is required.

Outbound marketing/campaign SMS remains disabled in production until campaign approval (SMS_SENDING_ENABLED is not set to true).
```

## Consent disclosure (exact checkbox language)

See `src/lib/sms-consent-copy.ts` — version `2026-12-01`.

Checkbox wording:

I agree to receive recurring text messages from Shanah City Church regarding church announcements, upcoming events, ministry updates, visitor follow-ups and ministry-related notifications. Message frequency varies. Message and data rates may apply. Reply STOP to unsubscribe or HELP for assistance. Consent to receive SMS messages is entirely voluntary and is not a condition of membership, account registration, donations, event participation or receiving church services.

## Technical notes

- Consent store: `SmsConsentEvent` + `SmsContactState` (opt-out suppression)
- No duplicate database; dedicated API `POST /api/sms-consent`
- `SMS_SENDING_ENABLED` must remain unset/false until approval
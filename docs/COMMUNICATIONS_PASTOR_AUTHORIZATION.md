# Senior Pastor communications authorization

Recorded December 11, 2026. This is a church operating decision. It does not record a new Twilio or Meta approval.

## Carrier record, unchanged

| Field | Value |
| --- | --- |
| Campaign | Shanah City - CHARITY |
| Campaign SID | CM1d112aec97f24792a1064965d7df4ff2 |
| Status already on file | Approved, verified in the Twilio Console on December 10, 2026 |
| Description already approved | Messages include church announcements, service reminders, upcoming events, ministry updates, visitor follow-ups and children's ministry notifications. |

No later carrier approval has been received, and none is recorded here. The campaign was not resubmitted. No additional phone number was purchased.

## What the Senior Pastor authorized

Use the existing approved brand, campaign, Messaging Service, and phone number for the communications already built in Shanah City:

- Transactional contribution acknowledgment SMS, without a fundraising ask
- Secure contribution receipt links
- Covenant Partners welcome, partial-contribution, fulfillment, reminder, and appreciation messages
- Shanah Kids parent notifications
- Individual, group, and church-wide manual SMS
- WhatsApp conversation management on the sender the Senior Pastor confirmed

## WhatsApp sender confirmed by the Senior Pastor

Confirmed in the Twilio Console on December 11, 2026. This confirmation is not a template approval.

| Field | Value |
| --- | --- |
| Business display name | Shanah City |
| WhatsApp sender | +16626868894 |
| Status | Online |
| Capability | WA Messaging |
| Messaging Account ID | 1676040230741445 |
| Meta Business Portfolio ID | 283248752349986 |
| Throughput | 80 MPS |

Production variable: `TWILIO_WHATSAPP_SENDER=whatsapp:+16626868894`

Automated WhatsApp notifications stay off until the five Shanah Kids utility templates, and any other utility templates, are approved and tested. Session replies still require separate WhatsApp consent and an open 24-hour customer service window.

## What this authorization does not release

- Historical contribution acknowledgments
- Retrospective Covenant Partner reminders
- Church-wide or bulk notifications
- A live test message, until the Senior Pastor authorizes that specific test
- `SMS_SENDING_ENABLED`, which stays unset so Covenant Partner SMS is not started by the existing reminder schedule
- `covenant.automation` and `covenant.smsApproved`, which stay off

Covenant quiet hours remain 9:00 PM to 8:00 AM America/Denver. Nonurgent finance thank-you texts prepared in those hours wait until the morning release. Kids operational notices are not delayed, because they are sent when a parent is needed.

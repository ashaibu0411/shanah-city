# Website contact audit (2026-11-30)

## Phase 1 — Anedot submission recovery

### Public forms audited

| Surface | Route | Endpoint | Stored in DB | Admin email |
|--------|-------|----------|--------------|-------------|
| **Contact (website)** | `shanahcity.org/contact` | *(none before hotfix)* | No | mailto only |
| **Plan Your Visit** | `shanahcity.org/visit` | `POST /api/guests` | `GuestSubmission` | No (in-app follow-up) |
| **Guest connect** | `/guest` | `POST /api/guests` | `GuestSubmission` | No |
| **Kids express check-in** | `/kids-guest` | `POST /api/kids/arrivals` | `KidsArrivalRequest` | No |
| **SMS consent** | `/sms-consent` | SMS consent APIs | `SmsConsentEvent` / contact state | No |

### Latest owner test (Connect form)

- **`guest-1796055873699-t4rmw`** — **zaq nombre** / **zaqnombre@yahoo.com** / phone `17204730530` — submitted **2026-11-30 16:24 UTC**.
- Saved to `GuestSubmission` but **no admin email was sent** (pre-hotfix: route stored only; no Resend call).

### Production database search (`shanah-city-db`)

Queries for `anedot`, `anedot.com`, `help@anedot.com`, `underwriting`, and `payment verification`:

- **`GuestSubmission`**: 4 rows total (latest 2026-11-27). **No Anedot matches.**
- **`KidsArrivalRequest`**: No Anedot matches.
- No `WebsiteInquiry` table existed prior to this hotfix.

### Conclusion

The public **Contact** page did not include a form—only `mailto:admin@shanahcity.org` and phone links. Anedot likely:

1. Sent email directly to the church inbox (outside app retention), or
2. Did not complete `/guest` (requires phone + visitor-oriented fields).

**No application record of the Anedot submission was found.** Check the `admin@shanahcity.org` mailbox, Resend dashboard, and any forwarded aliases for the underwriting message.

### Follow-up

After deploy, use **Admin → Website inquiries** for all `shanahcity.org/contact` submissions with DB persistence, Resend notifications, sender acknowledgment, and in-app admin alerts.
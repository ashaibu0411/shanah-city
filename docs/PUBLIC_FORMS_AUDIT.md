# Public forms audit — shanahcity.org & shanah-city.vercel.app

**Date:** 2026-11-30  
**Database:** Neon project `red-surf-98807264` (production)  
**Scope:** All visitor-accessible submission surfaces (current routes, church-domain rewrites, direct `/church-site/*` paths on Vercel, and third-party hosted flows). Member-only forms are listed separately for boundary clarity.

---

## Domain routing (how URLs map)

| Host | Path | Serves |
|------|------|--------|
| `shanahcity.org` / `www` | `/`, `/visit`, `/contact`, `/giving`, `/events`, … | Rewritten to `/church-site/*` (church marketing layout) |
| Any host | `/sms-consent`, `/privacy`, `/terms` | Standalone public legal/consent pages (`x-shanah-standalone-public`) |
| `shanah-city.vercel.app` | `/church-site/contact`, `/church-site/visit`, … | Same pages without custom-domain rewrite |
| `shanah-city.vercel.app` | `/visit` (no app route) | **Not** a church page — use `shanahcity.org/visit` or `/church-site/visit` |
| Either | `/guest`, `/kids-guest`, `/give`, `/sign-in`, … | App routes (member/guest tooling) |

**Legacy (pre–Contact Us hotfix):** `shanahcity.org/contact` had **no POST endpoint**—only `mailto:admin@shanahcity.org`, phone, and address. Inquiries were **not** stored in the application database.

---

## Public submission forms (no sign-in required)

| # | Public URL(s) | UI component / notes | Submission endpoint | Storage | Admin / staff retrieval | Email notifications |
|---|---------------|----------------------|---------------------|---------|-------------------------|---------------------|
| 1 | `https://shanahcity.org/contact` · `…/church-site/contact` on Vercel | `WebsiteContactForm` — categories: general, administration, **finance**, **prayer**, partnership, other | `POST /api/website-inquiries` | `WebsiteInquiry` | **Admin → Website inquiries** (`/admin/website-inquiries`) | **Yes** — Resend to `admin@shanahcity.org` + submitter acknowledgment; optional admin reply email; in-app admin push inbox |
| 2 | `https://shanahcity.org/visit` · `/church-site/visit` | `GuestCaptureForm` (Plan Your Visit) — visit date, prayer/pastoral flags, ministry interest, optional SMS/WhatsApp consent | `POST /api/guests` | `GuestSubmission` + `GuestCareProfile` (+ optional `GuestFeedback`, `SmsConsentEvent`, `WhatsAppContactState`) | **Admin → Guests** (`/admin/guests`), **Follow-up → Guests** (`/follow-up/guests`) | **Yes (post hotfix)** — Resend admin + submitter ack to `site.email`; in-app follow-up/admin inbox |
| 3 | `https://shanah-city.vercel.app/guest` · QR `/guest/qr` | Same `GuestCaptureForm` (app shell) | `POST /api/guests` | Same as #2 | Same as #2 | Same as #2 |
| 4 | `https://shanahcity.org/sms-consent` · Vercel `/sms-consent` | `SmsConsentForm` | `POST /api/sms-consent` | `SmsConsentEvent` + `SmsContactState` | **Admin → SMS notifications** workspace; compliance audit via DB | **No** transactional email; Twilio program for SMS |
| 5 | `/kids-guest` · `/kids-guest/qr` | Kids express arrival (guardian + children) | `POST /api/kids/arrivals` (token `PUT` to add children) | `KidsArrivalRequest` | Kids ministry leaders via `GET /api/kids/arrivals` (signed-in) | **No** |
| 6 | `https://shanahcity.org/giving` → links to `/give` | `GivePageView` — amount/fund/frequency UI | Stripe: `POST /api/giving/checkout` → Stripe Checkout; Anedot: `POST /api/giving/anedot/intent` → redirect | Stripe: sessions/webhooks → `GivingRecord`; Anedot: `GivingAnedotIntent` → hosted page → `POST /api/giving/webhook/anedot` → `GivingAnedotDonationLedger`, `GivingAnedotWebhookEvent` | **Admin → Finance / giving** tools; member history when signed in | Stripe/Anedot receipt flows (provider); church thank-you flows for recorded gifts |
| 7 | `/shop` (if Stripe shop enabled) | `ShopGrid` cart | `POST /api/shop/checkout` (optional session) | Stripe Checkout (external) | Order fulfillment via Stripe dashboard | Stripe receipts |
| 8 | `/sign-in`, `/forgot-password`, `/reset-password` | `AuthForms` | `POST /api/auth`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` | `User`, `Session`, `PasswordResetToken` | Not an “inquiry” queue; account support | **Forgot password:** Resend reset email when configured |
| 9 | **Third-party (embedded redirect)** | Anedot Action Page `https://secure.anedot.com/shanah-city/donate` | Hosted by **Anedot** (not church origin) | Anedot platform; church DB only on **donation** webhooks | Anedot dashboard; church ledger when webhook fires | Anedot / donor receipt emails |
| 10 | **Non-form contact** | Church pages: email/phone links on contact, footer, SMS page | `mailto:admin@shanahcity.org`, `tel:` | **None in app** | Church email inbox / phone | Depends on mail provider (e.g. Google Workspace) |

### Prayer requests & ministry inquiries (public)

| Intent | Public path today | Stored where |
|--------|-------------------|--------------|
| Prayer request (free text) | **Contact** form, category **Prayer** | `WebsiteInquiry` |
| Prayer flag on visit | **Plan Your Visit** / **Guest** — `wantsPrayer` | `GuestCareProfile` (linked to `GuestSubmission`) |
| Pastoral contact | Guest form — `wantsPastoralContact` | `GuestCareProfile` |
| Ministry interest | Guest form — `ministryInterest` dropdown | `GuestCareProfile` |
| Finance / partnerships | Contact form categories **Finance**, **Partnership** | `WebsiteInquiry` |

There is **no** separate public “ministry inquiry” or “prayer wall” form on the marketing site without signing in.

### Event registration (public website)

| Surface | Behavior |
|---------|----------|
| `shanahcity.org/events` | Lists events; links to `/calendar` for “Event Details & RSVP” |
| RSVP submission | **`POST /api/events/[id]/rsvp` requires sign-in** (`401` if anonymous) |
| Data | `EventRsvp` |

Public visitors see events but **cannot RSVP without a member account**.

### SMS consent on guest form

Optional SMS checkbox on `GuestCaptureForm` calls the same consent pipeline as the dedicated SMS page (`recordSmsConsent` with source `guest-web-form`).

---

## Member-only forms (not public marketing, included for completeness)

| URL | Endpoint | Table | Notes |
|-----|----------|-------|-------|
| `/comms/request` | `POST /api/comms/requests` | `CommsRequest` | Sign-in required; in-app status notifications |
| `/calendar` (RSVP) | `POST /api/events/[id]/rsvp` | `EventRsvp` | Sign-in required |
| Community / group prayer posts | Various `/api/community`, group APIs | `CommunityPost`, `GroupMinistryPrayerPost`, etc. | Authenticated |
| `/profile` delete account | `DELETE /api/profile` | User cascade | Authenticated |
| Giving history, recurring, billing portal | `/api/giving/*` | `GivingRecord`, Stripe customer | Authenticated optional on checkout; history requires session |

---

## Production record counts (2026-11-30)

| Store | Row count |
|-------|-----------|
| `GuestSubmission` | 5 |
| `WebsiteInquiry` | 0 |
| `SmsConsentEvent` | 1 |
| `KidsArrivalRequest` | 2 |
| `CommsRequest` | (queried; no Anedot hits) |
| `GivingAnedotWebhookEvent` | 0 |
| `GivingAnedotIntent` | (no underwriting-style payloads) |

Latest owner test guest: `guest-1796055873699-t4rmw` (zaqnombre@yahoo.com) — saved; `adminEmailStatus` / `ackEmailStatus` still **null** (submitted before notification hotfix was live).

---

## Anedot underwriting search (all relevant stores)

Searched production SQL for `anedot`, `help@anedot`, `underwriting`, `payment verification` in:

- `GuestSubmission`, `GuestCareProfile` (join), `GuestFeedback`
- `WebsiteInquiry`
- `KidsArrivalRequest`
- `CommsRequest`
- `User`
- `Message`, `MessageReport`
- `SmsConsentEvent`
- `CommunityPost`
- `GivingAnedotWebhookEvent` (no raw payload column; event log empty)
- Additional giving tables via targeted queries where schema allowed

**Result: zero matches** in the application database. No archived JSON guest-export files exist in the repo (`guest-submission-json` is DB-backed in production).

### Interpretation for missing Anedot message

1. **Contact page (legacy):** Only `mailto:` — message would exist only in **email**, not in Neon.
2. **Wrong form:** Anedot may have used email or phone directly, not `/guest` (which requires phone + visitor fields and does not expose a free-text “underwriting” field unless placed in `notes`).
3. **Donation / vendor channel:** Anedot **donation** data would appear in `GivingAnedot*` only after webhook checkout; **underwriting onboarding** is not modeled as a donation webhook (ledger count = 0).
4. **Third-party hosted form:** Submissions on `secure.anedot.com` stay in Anedot unless they trigger a configured email to the church.

### Recommended off-app checks

- `admin@shanahcity.org` mailbox (and any forwarding aliases)
- Resend dashboard (outbound/inbound if configured)
- Anedot organization inbox / underwriting ticket history
- Google Workspace spam / quarantine

---

## Embedded third-party / external providers

| Provider | Where linked | Data returns to church app? |
|----------|--------------|----------------------------|
| **Anedot** | `/give` → Action Page URL | Donations via `POST /api/giving/webhook/anedot` only |
| **Stripe** | `/give`, `/shop` | `POST /api/giving/webhook`, shop checkout sessions |
| **Twilio** | Inbound `POST /api/twilio/inbound` | SMS keywords (STOP/HELP), not a public HTML form |
| **Resend** | Email delivery for contact/guest/auth | Message IDs stored on inquiry/guest rows when sent |
| **Zoom** | `/meetings` | Join links only; no submission storage |

No Typeform, Jotform, Google Forms embeds found in `church-site` or public app routes.

---

## Related docs

- [`WEBSITE_INQUIRY_AUDIT.md`](./WEBSITE_INQUIRY_AUDIT.md) — initial Anedot recovery notes (superseded by this inventory for form coverage)
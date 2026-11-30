# Form notifications — production verification

## Environment (Vercel)

| Variable | Purpose |
|----------|---------|
| `RESEND_API_KEY` | Admin and acknowledgment email |
| `RESEND_FROM_EMAIL` | Verified sending domain |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web push (PWA) |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Android FCM (full service account JSON, one line) |
| `APNS_KEY_P8`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`, `APNS_PRODUCTION` | iOS native push |

Check `/api/health` on production: `push.web`, `push.android`, and `push.ios` should be `true`.

### Android FCM setup

1. Firebase Console → Project settings → Service accounts → Generate new private key.
2. In Vercel, set `FIREBASE_SERVICE_ACCOUNT_JSON` to the **minified JSON object** (not double-quoted unless escaped correctly).
3. Ensure `android/app/google-services.json` matches the same Firebase project (app build — not Vercel).
4. The native app registers FCM tokens via existing Capacitor flow; tokens are stored in `NativePushToken`.

If deliveries show `Firebase is not configured`, the server cannot parse `FIREBASE_SERVICE_ACCOUNT_JSON` at runtime. Re-paste the JSON or verify `push.android` on `/api/health`.

### Connect / guest routing

Default rule `guest_connect` routes to **Admin Group** and **Follow-Up Ministry** with `includeAllGroupMembers: true`. Recipients are members with approved ministry access (training complete), not leaders only.

Staff inbox items and device push deep-link to `/follow-up/guests/{submissionId}`.

## Verification checklist

1. **Guests intact** — `SELECT COUNT(*) FROM "GuestSubmission";` (production should match historical count).
2. **Connect email** — Admin retry from `/admin/form-notifications` or guest profile retry; confirm `adminEmailId` / `ackEmailId` in DB and delivery rows `status = sent`.
3. **Inbox** — Six+ follow-up staff users with `channel = inbox` and `status = sent` for the submission.
4. **Device push** — Delivery `device_push` `status = sent` when at least one web or native token receives the notification (see error message on failure).
5. **Idempotent retry** — Retry without force must skip channels already `sent` in `FormNotificationDelivery`.
6. **Badge** — Unread inbox count drives `appBadgeCount` on native pushes (`syncNativeAppBadgeForUser`).

## Guest Connect email note

Admin notification emails use a `mailto:` link for the guest address instead of Resend `reply_to`, avoiding rejections when the guest address is outside the Resend account’s allowed test recipients.
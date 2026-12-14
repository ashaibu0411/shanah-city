# Couples Hub tracker

Separate from the 2027 website audit. Do not change `feature/digital-experience-2027-audit` from this work.

## Phase 1 — devotion formatting and partner alerts

Status: implemented on `feature/couples-hub-phase1`. Not a visual redesign.

### Root causes

- Today's reading puts the stored devotion manuscript in `teaching` and rendered it as plain text. Authors already write `**Prayer Points**`, `**Daily Declaration**`, and numbered lines. The couples reader did not keep those line breaks, so the markers stayed visible and the numbered points ran together.
- The church reader turned single-line bold into HTML, but it did not build real headings or numbered lists. The same manuscript now uses one text-only reader on Today's reading, the church devotion page, and the admin preview.
- Love notes already called push, with the wrong title and body, a link to the list rather than the note, no duplicate claim, and a swallowed result. The note screen ignored `?note=`.
- Creating, changing, or cancelling a shared calendar event never called push. The service worker already opens `notification.data.url`. Reminder jobs do not exist yet.
- Push still requires the partner's own push preference and a registered device. A missed device or a turned-off preference is recorded as a skip. The in-app notice stays. A failed send releases the claim so a later retry can deliver once.

### What shipped

- Structured devotion reading for headings, paragraphs, numbered and bulleted lines, scripture blocks, bold, and italic. HTML is text, not markup.
- Reading size and a device-local bookmark. Partner completion stays on the existing read record. Mark as Read still saves for the couple.
- Love-note push title: `You have a new love note ❤️`
- Love-note push body: `Your partner has sent you something special. Tap to open.`
- The note text is not in the push payload. The tap opens `/couples/marriage/love-notes?note={id}` only when that note is in the signed-in partner's authorized list.
- Calendar create, reschedule, and cancel notify only the other linked partner. The payload does not include the title or notes. The tap opens the calendar on that date.
- Duplicate claims use `PushInboxItem` (`couple-love-note:{id}`, `couple-calendar:created|cancelled:{id}`, `couple-calendar:updated:{id}:{fingerprint}`).

## Phase 2 and 3 — visual workspace, notes, and recurring calendar

Status: implemented on `feature/couples-hub-phase2`. Not deployed. Production migration has not been applied. No production test push was sent.

### What this branch adds

- Couples Hub palette on the existing pages: burgundy `#682D42`, dusty rose `#C98D9D`, champagne gold `#D6B78A`, ivory `#FFF8F4`, with a dark burgundy surface. One Couples Hub bar (Us, Notes, Calendar, Play, More) replaces the app bottom bar on these routes. More includes a return to Shanah City. Desktop keeps that bar in the page instead of stacking a second fixed bar.
- Homepage status uses the signed-in couple's unread notes, the next stored calendar item, today's devotion read record, and a Know Your Spouse waiting state when the partner has submitted. It does not invent dates or anniversaries.
- Love notes keep the Phase 1 push copy and `/couples/marriage/love-notes?note={id}` link. Added unread and read labels, replies, the five reactions, saved notes, writing prompts, and a send-later time. A future note stays hidden from the partner until the reminder job marks it delivered and sends the same love-note push.
- Calendar repeats: never, daily, weekly, every two weeks, monthly, yearly, and custom, with an optional end date, all-day, more than one reminder, categories, and edit or cancel for one date, this and future dates, or the series.
- Reminders run on `/api/cron/couples-reminders` every five minutes. Both partners are notified only when their own push preference allows it. The dedupe key includes the occurrence time, so an edit does not reuse a stale reminder and a cancelled date is not expanded. Copy stays generic.
- Partner-only notification diagnostics record push enabled, web subscription, native token, whether delivery was attempted, provider accepted or rejected, duplicate prevention, and the path. They do not store note text or event details. Provider acceptance is not treated as proof the phone displayed the alert.

### Still open

- Game engine, the 1,000-item library, a marriage-only devotional feed, and Intimacy Corner. See `docs/couples-hub/GAMES-AUDIT.md`.
- A physical phone check. Automated tests cover recurrence, daylight saving, month length, leap day, reminder keys, and the unchanged love-note payload.

Phase 1 left the redesign, recurrence, and games for later. Those first two are in the Phase 2 section above. The church devotion feed is still what couples read. A live push to a production phone was not sent.

### Privacy

- Notifications go to `partnerIdFromLink` for the active couple, not to church administrators.
- Push bodies are generic. Logs record delivery counts and dedupe keys, not note text or event notes.
- A former partner is not in the active link, so the love-note list used by the deep link does not include the new note.

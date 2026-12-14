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

### Not in this phase

- Burgundy Couples Hub redesign.
- A separate marriage devotional feed, admin schedule, and partner reading invites. The church feed is still what couples read. A `couples` tag already exists on devotion records and was not changed.
- Recurring reminders, biweekly/monthly/yearly/custom recurrence, daylight-saving series expansion, and private surprise events. Date labels use the event time zone. The series engine is still daily or weekly only.
- Game engine, question library, and Intimacy Corner.
- A live push to a production phone. Automated checks use fixtures and mocked payload rules only.

### Privacy

- Notifications go to `partnerIdFromLink` for the active couple, not to church administrators.
- Push bodies are generic. Logs record delivery counts and dedupe keys, not note text or event notes.
- A former partner is not in the active link, so the love-note list used by the deep link does not include the new note.

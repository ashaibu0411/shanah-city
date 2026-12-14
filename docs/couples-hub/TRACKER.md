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

Status: released. Pull request #354 merged at `93579b076331157a71b17c07ce13435e3d7bc69d`. Production deployment `dpl_XMZefhnrxqcPkJ14ZTe1i1P5wymy` on shanahcity.org. Migration `20261214020000_couples_hub_phase2` was applied after snapshot `snap-still-star-aux9f8jm`. No production test push was sent.

The reminder job is configured in `vercel.json` as `*/5 * * * *` on `/api/cron/couples-reminders`. Production request logs show vercel-cron HTTP 200 at 2026-12-14T03:20:14.147Z and 2026-12-14T03:25:14.090Z on that deployment. No `CoupleNotifyDiagnostic` rows were written in that window, so the job found nothing due. An unauthenticated check returned 401. Physical phone display is still unconfirmed by the receiving partners.

### What this branch adds

- Couples Hub palette on the existing pages: burgundy `#682D42`, dusty rose `#C98D9D`, champagne gold `#D6B78A`, ivory `#FFF8F4`, with a dark burgundy surface. One Couples Hub bar (Us, Notes, Calendar, Play, More) replaces the app bottom bar on these routes. More includes a return to Shanah City. Desktop keeps that bar in the page instead of stacking a second fixed bar.
- Homepage status uses the signed-in couple's unread notes, the next stored calendar item, today's devotion read record, and a Know Your Spouse waiting state when the partner has submitted. It does not invent dates or anniversaries.
- Love notes keep the Phase 1 push copy and `/couples/marriage/love-notes?note={id}` link. Added unread and read labels, replies, the five reactions, saved notes, writing prompts, and a send-later time. A future note stays hidden from the partner until the reminder job marks it delivered and sends the same love-note push.
- Calendar repeats: never, daily, weekly, every two weeks, monthly, yearly, and custom, with an optional end date, all-day, more than one reminder, categories, and edit or cancel for one date, this and future dates, or the series.
- Reminders run on `/api/cron/couples-reminders` every five minutes. Both partners are notified only when their own push preference allows it. The dedupe key includes the occurrence time, so an edit does not reuse a stale reminder and a cancelled date is not expanded. Copy stays generic.
- Partner-only notification diagnostics record push enabled, web subscription, native token, whether delivery was attempted, provider accepted or rejected, duplicate prevention, and the path. They do not store note text or event details. Provider acceptance is not treated as proof the phone displayed the alert.

### Still open from the visual release

- A physical phone check. Automated tests cover recurrence, daylight saving, month length, leap day, reminder keys, and the unchanged love-note payload.

## Games engine

Status: released. Pull request #356 merged at `3a99c5154bd8b45b3e9c27601f0a5502572f5fb9`. Production deployment `dpl_GWWbSG8q252EkFBhrmXDsmQem3iK` on shanahcity.org. Migration `20261214040000_couples_game_engine` was applied after snapshot `snap-shiny-morning-aue0xfbb`. Existing couple links, love notes, and calendar events were unchanged (4, 2, and 3). No production test push was sent.

### What this branch adds

- A server-persisted two-player engine for private written answers, matching choices, simultaneous votes, a shared spin, activity boards, multi-day challenges, and a blind date plan. Sessions, answers, seen prompts, favorites, and a chosen mood survive closing the app.
- Games homepage sections come from that stored state: daily challenge, featured game, continue, invitations, recently played, new games, favorites, a recommendation, and mood categories. If no mood is stored, the moods are a picker.
- Nineteen live formats. Intimacy Conversation Cards stay in the catalog with `live: false` and the server refuses to start them.
- Partner alerts use the existing private notification path. Titles and bodies are generic. The link is `/couples/marriage/games?session={id}` and opens only for the signed-in couple. Dedupe keys are `couple-game:{kind}:{sessionId}:{marker}`.
- A date-night idea can be saved to the existing calendar only after an explicit confirm. The event title is the published prompt, not a private answer.
- The existing Know Your Spouse game and the on-this-phone decks stay.

### Content library

Verified unique published prompts: 53. That is not the 1,000-item library. No intimacy prompts are published. Completed prompts are marked seen when the round is finished, and an exhausted game offers a replay or another game.

### Not in this release

- The content center, daily challenges, and marriage library that followed this release are in the next section. At the time of the games release they were not shipped.
- Shared Memories, Date Night Planner, Marriage Check-ins, Shared Dreams and Goals, Gratitude Journal, Couples Prayer Journal, Love Language Profiles, and relationship milestones. Intimacy Corner stays disabled until its privacy controls and content are reviewed.

Phase 1 left the redesign, recurrence, and games for later. Those first two are in the Phase 2 section above. The church devotion feed is still what couples read. A live push to a production phone was not sent.

### Privacy

- Notifications go to `partnerIdFromLink` for the active couple, not to church administrators.
- Push bodies are generic. Logs record delivery counts and dedupe keys, not note text or event notes.
- A former partner is not in the active link, so the love-note list used by the deep link does not include the new note.

## Content library and daily connection

Status: released. Pull request #358 merged at `805574190d7e48f40b458a45748c8d1267aa0a1e`. Production deployment `dpl_3keYQycPfyg1oR4Ujt3PLKvLZqNw` on shanahcity.org. Migration `20261214050000_couples_content_center` was applied after snapshot `snap-round-sky-au704lr4` (`pre-couples-content-center-20261214`, 2026-12-14T04:48:26Z). Existing couple links, love notes, calendar events, and game sessions were unchanged (4, 2, 3, and 0). The new tables were empty. No production test push was sent.

### Library

Verified unique items: 1,016. Published and playable: 914. Restricted: 100. Draft: 2. Reviewed in the built-in library: 0. Editors can move items through draft, reviewed, published, and archived without a deploy.

| Category | Items | Notes |
| --- | --- | --- |
| Fun and laughter | 152 | Published |
| Know your partner | 152 | Published |
| Deep conversations | 150 | Published |
| Romance and affection | 150 | Published |
| Faith and marriage | 100 published cards | Plus 2 draft marriage devotionals in the same category |
| Relationship challenges | 107 | Includes Seven Days of Love and the separate daily practices |
| Date night | 103 | Published |
| Adult intimacy | 100 | Restricted. Not playable |

Formats still served by the existing engine: know-me, match-me, most-likely, rather, truth-dare, wheel, date-roulette, firsts, finish, appreciation, love-language, dream, bingo, faith, heart, mystery-date, adventure, this-or-that, and seven-days. Daily practices use format `daily` and are not part of the seven-day deck. Intimacy cards stay off.

### What this slice adds

- Couples Content Management Center at `/admin/couples-content` for church admins. Search, filters, drafts, scheduled review, bulk import, duplicate detection, preview, revision history, and counts. The content module does not read game answers, love notes, calendars, or intimacy consent answers.
- Published and due reviewed items join the existing two-player engine. Archived or edited items still open inside a session that already stored their id. Unseen prompts are preferred. An exhausted game can replay or offer another format. The featured game rotates by week.
- Daily Love Challenges at `/couples/marriage/daily`, separate from Seven Days of Love. One stored practice per couple per day, individual completion, an invitation, optional reminders that default off, favorites, and history. No streak.
- Marriage library at `/couples/marriage/devotionals/library`, separate from the church devotional feed. The two sample devotionals stay draft until an editor publishes them. Reading uses the Phase 1 reader. Each spouse marks their own reading.
- Intimacy Corner at `/couples/marriage/intimacy` records an independent opt-in, decline, or withdrawal and shows no cards. `INTIMACY_CORNER_ENABLED` is false. The engine still refuses to start intimacy cards. Intimate prompts are not put in pushes, the content admin export of couple data, or the player view.

### Still open after the content release

The shared-life section below is the next release. Intimacy Corner activation still waits for an explicit privacy and content review. A live push to a production phone was not sent. Physical-device checks for love-note, calendar, game, and daily reminders remain open.

## Shared life and relationship growth

Status: released. Pull request #360 merged at `00963b4a275542c7feec37d10d2715406c26eb2a`. Production deployment `dpl_CZSi4maSJYHqYG4TurMb7sZ2VU5S` on shanahcity.org. Migration `20261214060000_couples_shared_life` was applied after snapshot `snap-aged-wave-auziiuqx` (`pre-couples-shared-life-20261214`, 2026-12-14T05:45:59Z). Existing couple links, love notes, calendar events, and game sessions were unchanged (4, 2, 3, and 0). The new tables were empty. No production test push was sent.

### What this branch adds

- Private memories at `/couples/marriage/memories` for the two linked partners. A memory can include a caption, a date, a location, a photograph, a favorite, and a partner correction. Anniversary reminders default off and say only that a saved date is today. Photographs are stored in the database and are not readable by church administrators, outsiders, or a former partner. While the link is active, either partner can export or delete. After unlink, the rows stay stored and become inaccessible. There is no admin archive and no automatic purge.
- Date Night plans use published date ideas plus a custom plan. An invitation is sent only when invite is chosen. A calendar event is created only when confirm is chosen. Preparation notes, a reusable favorite, and a link to a memory do not replace a planned date.
- Weekly check-in keeps private reflections and an explicit share control. The 1–5 scale is no longer saved or shown. A support question was added. History shows earlier weeks and only the reflections a spouse chose to share. There is no score, ranking, or required streak.
- Goals can stay personal. Sharing one requires the other partner to accept. Categories now include experiences and travel, service and ministry, home and lifestyle, personal growth, and relationship development, without removing the older categories. Existing goals with no share record stay shared.
- Gratitude journal entries are personal unless that entry is marked shared. The prayer journal already in Couples Hub is unchanged. Love-language words are a self-description, not a diagnosis, and stay hidden until shared.
- Marriage devotionals cannot be published until scripture, writing, prayer format, and pastoral approval are each recorded. Saving the checklist does not publish. The two draft devotionals stay draft. The marriage library stays separate from the church daily feed.
- Intimacy Corner stays closed. All 100 intimacy items stay restricted.

### Rollback

Drop only the new tables, in this order: `CoupleDevotionReview`, `CoupleDatePlanExtra`, `CoupleGoalShare`, `CoupleLoveLanguageProfile`, `CoupleGratitudeEntry`, `CoupleAnniversaryReminder`, `CoupleMemoryFavorite`, `CoupleMemoryMedia`, `CoupleMemory`. Do not drop check-ins, goals, date plans, prayer entries, or content tables. A recovery snapshot is taken before the migration is applied.

### Still open

Intimacy Corner activation. Publishing the two marriage devotionals, which still need the editorial checklist and pastoral approval. Physical-device checks for love-note, calendar, game, daily, anniversary, and goal reminders.

## Production quality pass

Status: released. Pull request #362 merged at `513216eab9b921bdcd3368fec4e22e2485cfd917`. Production deployment `dpl_5EGNpiaEeEvfYyKXuaGZTAEvrEws` on shanahcity.org. Migration `20261214070000_couple_prayer_photo` was applied after snapshot `snap-patient-scene-audioskc` (`pre-couples-hub-qa-20261214`, 2026-12-14T06:33:34Z). Existing couple links, love notes, calendar events, reviews, and prayer photographs were 4, 2, 3, 0, and 0. No production test push was sent. The two marriage devotionals stay unpublished and Intimacy Corner stays closed.

### What was verified without a production push

Isolated linked accounts walked the hub, devotion reader gate, love notes (reply, reaction, and a scheduled note), a weekly calendar event, a private game answer, the daily practice, a memory photograph, date-night invite and calendar confirm gates, a private check-in, a personal goal that becomes shared only after the other partner accepts, gratitude, prayer, and love-language words. Re-reading the stores returned the same records. Push was not configured. Provider status in those logs was `not-configured` and `attempted: false`. That is not a phone delivery.

Notification copy for love notes, calendar reminders, daily practice, date invitations, anniversaries, and goals does not include the private text. Deep links stay on the signed-in couple routes. A cancelled calendar event leaves the reminder candidate list. Push is skipped when that person's push preference is off. Production duplicate prevention is the `PushInboxItem` unique key. Diagnostics record the recipient, preference, device flags, attempt, provider status, and path, not the private text.

Outsiders, a content editor who is not one of the two partners, and both former partners after unlink are rejected from memories, notes, and the prayer journal. The content editor list does not contain those private strings. The two marriage devotionals stay out of the marriage library. Restricted intimacy items remain 100 and Intimacy Corner stays closed.

Phone-width layouts were checked at 390×844 and 412×915, in light and dark, including a long caption, the upload form, back navigation, and the single Couples Hub bar. Physical phones were not used.

### Retention

While the link is active, both partners can read, correct, export, and delete shared memories and photographs. A person can delete their own notes, check-in reflections, gratitude entries, and prayer entries. Personal goals, unshared gratitude, unshared check-in reflections, unshared love-language words, and personal prayers stay with the person who wrote them.

After unlink, the rows remain in the database and are not readable by either former partner, an outsider, a general administrator, or a Senior Pastor who is not one of the two partners. There is no administrator archive. Nothing is deleted automatically. Deleting a photograph, memory, note, check-in, or journal entry is available only while the link is active. Removing retained rows later needs its own reviewed migration and approval.

### Fixes

- A scheduled love note can no longer be opened, reacted to, or deleted by the partner before it is delivered.
- Check-in history skips weeks where nobody wrote a reflection and nothing was shared.
- New prayer photographs are stored in `CouplePrayerPhoto` when the database is on. The previous files lived on disk, which the production host does not keep. Disk files that already disappeared are not reconstructed.
- Check-in, goals, prayer, games, and the devotion reader keep enough space above the Couples Hub bar. Fields on these pages use 16px type so a phone keyboard does not zoom the page.

### Rollback for the photograph table

`DROP TABLE IF EXISTS "CouplePrayerPhoto";` Do not drop memories, notes, check-ins, journals, goals, or content. A recovery snapshot is taken before this table is created. Existing couple rows are not deleted.

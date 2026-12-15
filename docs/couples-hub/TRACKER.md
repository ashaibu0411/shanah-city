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

## Physical iPhone corrections

Status: released. Pull request #364 merged at `1adc1aeb9ad67735f1035f4a270612c33896c538`. Production deployment `dpl_CEYxfw6aScjSNv32yFkoefp5zzBi` on shanahcity.org. These change the existing Couples Hub. They do not rebuild it. The Senior Pastor's physical retest is still open.

Snapshot before the shared-photograph table: `snap-rapid-feather-au7q525v` (`pre-couples-iphone-20261214`, 2026-12-14T15:00:16Z) on `br-shy-math-aujxfhs0`. Migration `20261214140000_couple_shared_portrait` creates only `CoupleSharedPortrait`. After the table was created the counts were couple links 4, love notes 2, calendar events 5, prayer photographs 0, shared portraits 0, and devotion reviews 0. This statement did not insert or delete those rows. The earlier quality pass had recorded 3 calendar events; the two additional events were already stored before this migration. The two marriage devotionals stay unpublished. Intimacy Corner stays closed. No production test push.

### Root causes

- The Power Couples hero used the original Shanah City photograph at `object-cover` with a 1.35 scale and a high focal point. That zoom cut the tops of both heads, and the title sat on the faces. The photograph is kept. It is now contained on a burgundy field, with the title and tagline underneath.
- The homepage told an administrator to open Manage, then replaced the group header that owned the Manage action and hid the tab row. The existing member directory, add-member form, leader actions, and group settings were still in Group Manage. The homepage now has a Manage Power Couples button that opens that same panel. It does not open marriage records, photographs, journals, game answers, or intimacy content.
- Plan Your Date was a short bottom sheet. Cancel sat below the fold, there was no back or close control, and the date and time fields stacked. New plans already left the surprise invitation and shared calendar unchecked, and the server still requires an explicit invite and confirm. The form is now a full-screen sheet with back, close, cancel, an unsaved-changes confirmation, side-by-side date and time, and the save action above the safe area. The sheet lifts when the keyboard changes the visual viewport.
- Date Night used `/home/home-gallery-15.jpg`, a person on stage with a microphone. The devotionals banner used `/devotions/daily-word-portrait.jpg`, a sermon photograph. Both Couples Hub banners now use an original candlelight photograph made for this correction. The original church files stay on the church pages. The headline and supporting line are unchanged.
- Our Marriage had no shared couple photograph. Profile pictures used `next/image` against an avatar URL that can 404, so a broken image stayed up. A private `CoupleSharedPortrait` row, readable only by the two linked partners, now holds one landscape photograph with a focal point. A missing profile photograph falls back to initials. Names and anniversaries are not invented.
- Opening Our Marriage or Couples Community from the Power Couples group removed `CouplesHubChrome`, which cleared `data-couples-hub` and let the Shanah City bar (Home, Devotions, Media, More) return. A direct `/couples/marriage` visit stayed inside the couples layout, so that route kept Us, Notes, Calendar, Play, and More. The service worker does not cache the app shell. The couples chrome now stays mounted for every Power Couples section, including chat, and the main mobile bar does not render on Couples Hub routes. Leaving those routes brings the Shanah City bar back. The five couples labels have icons.
- Today's Marriage Devotion could invite a reading from the church daily feed, or show a design-preview manuscript, when the marriage library had no published item. The invitation now follows `/api/couples/marriage-devotions`. With `mdev-001` and `mdev-002` still draft, the page says no marriage devotional is published and links to the church daily word separately.

### Rollback for the shared photograph

`DROP TABLE IF EXISTS "CoupleSharedPortrait";` Do not drop prayer photographs, memories, notes, check-ins, journals, goals, or content.

## Device push for Couples Hub

Status: released. Pull request #368 merged at `6a5293445b1be849bc338833547ec548299afc85`. Production deployment `dpl_JD5UNqStLoJN91wRACTkm3pxp74h` on shanahcity.org. Snapshot before the preference table: `snap-sweet-truth-aufbburw` (`pre-couples-device-push-20261214`, 2026-12-14T18:36:51Z) on `br-shy-math-aujxfhs0`. Migration `20261214180000_couple_notify_preference` creates `CoupleNotifyPreference` and an index on existing delivery diagnostics. After the table existed, couple links were 4, love notes 5, and calendar events 5. This statement did not insert or delete those rows. The two marriage devotionals stay unpublished. Intimacy Corner stays closed. No production test push was sent. Physical phone display is not verified.

### Root cause

Couples Hub events that already called `notifyLinkedPartner` do transmit through the shared Web Push and native push path. They also write an in-app inbox row first. That inbox row is not phone delivery.

Production has VAPID, Firebase, and Apple push credentials. The database has 0 Web Push subscriptions and 97 native tokens across 44 accounts. Every stored Couples Hub diagnostic had a native token and no web subscription: 10 provider acceptances (love notes, calendar changes, game invitations and rounds) and 1 rejection. Provider acceptance does not prove a phone displayed the alert.

iPhone Safari was told that web push required the App Store app. A Home Screen install can receive Web Push on iOS 16.4 and later, but nobody had a stored web subscription.

These events never called the push path: a new shared memory, a gratitude entry marked shared, a prayer marked for the couple, a check-in reflection marked shared, a goal share invitation and its acceptance, date-night acceptance, a date reminder, and an optional marriage devotional reminder. Personal gratitude, personal prayers, unshared check-ins, and unpublished devotionals stay silent.

### What shipped

- Those missing events use the same partner-only path, generic lock-screen copy, and a deep link that still requires an active couple link.
- Power Couples → More → Notification preferences. Each partner has their own master phone switch, category switches, quiet hours, permission status, Enable Notifications, Repair registration, registered-device count, and Send a test notification. The test goes only to the signed-in member's devices, and only after that tap. Optional devotion reminders stay off until chosen. Daily, anniversary, and goal reminders still require the switches already on those pages.
- Quiet hours skip the phone and keep the in-app record. A turned-off category does not send.
- Turning Couples Hub phone alerts off does not change church devotion, prayer, or other topic switches.
- The delivery note separates inbox, subscription, permission, attempt, provider accepted, provider rejected, expired registration, and opened. Opened means the alert was tapped, not that it was displayed.
- On iPhone, Enable Notifications explains Add to Home Screen and does not ask again after a denial.

### Phone test for the Senior Pastor and spouse

Do this yourselves. Do not treat this tracker as a completed phone test.

1. On each phone, open Power Couples → More → Notification preferences.
2. iPhone: if Shanah City is not on the Home Screen, add it from Safari and open it from that icon. Tap Enable Notifications once. If the phone already refused, turn notifications on in Settings and tap Repair registration.
3. Android: tap Enable Notifications.
4. Close the app, lock the screen, and tap Send a test notification on that same phone. Repeat with the app closed and with the screen locked. The page may say the push service accepted the test. That still does not prove the banner appeared.
5. Send a love note, change a shared calendar event, and invite a game. Only the other linked partner should be alerted. The lock screen must not show the note, the place, or an answer.
6. Turn one category off and repeat that action. It should not alert.
7. A scheduled love note or reminder waits until its time.

### Rollback

`DROP TABLE IF EXISTS "CoupleNotifyPreference";` Do not drop inbox rows, subscriptions, native tokens, memories, notes, or calendar events.

## Marriage Academy

Status: released as draft infrastructure. Pull request #370 merged at `6ffc7e92b00a028f515a5b3befcb0191aba523cd`. Production deployment `dpl_JBmvq8m5C84t5iHXJB6cQBrjVbYX` on shanahcity.org. Snapshot before the tables: `snap-gentle-cherry-aum8t1kd` (`pre-couples-academy-20261214`, 2026-12-14T21:22:04Z) on `br-shy-math-aujxfhs0`. Migration `20261214200000_couple_academy` adds course, lesson, progress, reflection, assignment, and certificate tables. After the tables existed, couple links were still 4. Course rows were 0, lesson rows were 0, and reflections were 0. The migration did not insert teaching and did not change existing couple records.

### What shipped

- Power Couples → More → Academy. The library, a course, and a lesson page are in place. Both partners can learn separately. Completion is shared as a yes or no. A saved lesson stays with the person who saved it.
- Twelve courses and 76 lessons are written in the application as draft teaching. They are not published. Members see that courses are being prepared. Opening a draft address does not start the course. No video address is attached, and the lesson page says no video has been added.
- The same Couples content page now includes the academy editor: create a course or lesson, edit teaching, reorder lessons, preview, mark reviewed, publish, schedule a future publication time, archive, and set the certificate title. Publication requires review first. A future publication time stays hidden from members until that time.
- A private reflection is stored only for the person who wrote it. The editor list and the spouse's lesson do not receive it. A practical assignment is shared only when that person offers it. The lock-screen text for an invitation or a shared assignment does not include the writing.
- A certificate is created only after that person finishes every lesson of a published course. The name on it is the member's own name.
- Academy invitations and shared assignments use the existing phone-alert path and the new Marriage Academy preference, which starts on. Quiet hours and the master phone switch still apply. No production test alert was sent.

### Editorial status

The teaching is draft. It has not had editorial or pastoral approval. Do not publish a course from the content center until that review is done. Intimacy Corner stays closed. The romance course is modest teaching and does not open Intimacy Corner.

### Phone check still open

Physical iPhone and Android display of an academy invitation is not verified. An inbox row or a provider acceptance is not proof the phone showed it.

### Rollback

Drop only the academy tables, in this order: `CoupleAcademyCertificate`, `CoupleAcademyAssignment`, `CoupleAcademyReflection`, `CoupleAcademyProgress`, `CoupleAcademyLesson`, `CoupleAcademyCourse`. Do not drop love notes, calendars, memories, notification preferences, or couple links.

## Love Studio

Status: released for member use. Pull request #372 merged at `04e89a382a8ab51fe85a430bfab6355743444df1`. Production deployment `dpl_EsxgCpN5MsULi2GDMrY7w5icJWmR` on shanahcity.org. Snapshot before the tables: `snap-holy-block-aufqfgym` (`pre-couples-love-studio-20261214`, 2026-12-14T23:14:21Z) on `br-shy-math-aujxfhs0`. Migration `20261214220000_couple_love_studio` adds template, card, draft, media, and favorite tables. After the tables existed, couple links were 4 and love notes were 5. Template rows were 0, cards 0, drafts 0, media 0, and favorites 0. Academy courses were still 0 and lessons were still 0. The migration did not insert templates and did not change existing couple records. Templates are inserted the first time a linked member or a content editor opens Love Studio, and only when a slug is missing.

### What shipped

- Power Couples → More → Love Studio, and Love Notes → Open Love Studio. The studio uses the existing love-note inbox, schedule, and linked-partner check. It does not create a second message list.
- The card library has 190 original designs: romantic 30, appreciation 20, good morning 15, good night 15, anniversary 20, birthday 15, encouragement 20, forgiveness and reconciliation 15, scripture and blessings 20, and just because 20. Each card has its own message. Artwork is original line motifs and the couples typefaces. They are published so a linked couple can send one. An editor can revise, unpublish, or archive a template in the existing Couples content page. A sent card keeps the design that was sent.
- The editor is a full-screen sheet with back, cancel, and send or schedule. The footer stays above the keyboard inset and the home-indicator safe area. A member can change the message, the spouse's name, an approved paper, ink, or accent, and the type style, then preview, save a draft, send now, or schedule. A photograph can include a short caption. A failed send leaves the card on screen.
- Voice recording starts only after Record is tapped. The page shows a fallback when the phone cannot record. Playback uses controls and does not start by itself. Recordings stop at 45 seconds and stay under about 1 MB. Photographs are re-encoded as JPEG, location metadata is removed, and the file stays under about 900 KB. Media is served only to the signed-in sender, or to the linked recipient after the note is delivered. A scheduled attachment stays unavailable to the recipient until delivery. Unlinking removes that access. Existing rows are kept until the broader retention decision.
- Alerts use the existing love-notes preference, quiet hours, and one delivery key per note. The lock screen says a love card, a voice message, or a surprise is waiting. It does not include the message, a photograph, a recording, or relationship detail. A scheduled card does not alert at the moment it is scheduled. No production test alert was sent.

### Editorial status

The 190 templates are published for member testing and can be edited in Couples content. They are original designs, not licensed photographs of people. The 12 Academy courses and 76 lessons stay unpublished. Intimacy Corner stays closed. Content editors can manage templates and cannot open private messages, drafts, photographs, or recordings.

### Phone check still open

Physical iPhone and Android recording, playback, photograph upload, keyboard behavior, and lock-screen display are not verified on a real phone. An inbox row or a provider acceptance is not proof the phone showed an alert.

### Rollback

Drop only the Love Studio tables, in this order: `CoupleLoveStudioFavorite`, `CoupleLoveStudioMedia`, `CoupleLoveStudioDraft`, `CoupleLoveStudioCard`, `CoupleLoveStudioTemplate`. Do not drop love notes, academy rows, calendars, memories, or notification preferences.

## Marriage dashboard and Our Love Stories

Status: released for member use. Pull request #374 merged at `cc7f0949d70c406a2154d38b36070f05ed9795e3`. Production deployment `dpl_Bp47B37rZEho2GuAmWdvkaVzDw8m` on shanahcity.org. Snapshot before the tables: `snap-nameless-wildflower-auz6w0x5` (`pre-couples-dashboard-stories-20261215`, 2026-12-15T01:04:55Z) on `br-shy-math-aujxfhs0`. Migration `20261215010000_couple_dashboard_stories` adds a per-person dashboard layout and the community story tables. After the tables existed, story profiles were 0 and dashboard layouts were 0. Academy courses were still 0. Love Studio already held 190 distinct published templates. The migration did not insert a community profile and did not rewrite those templates.

### What shipped

- Our Marriage is one signed-in daily page. It keeps the shared photograph, both names, and a wedding date only when that date is already stored. Years, months, days, and a countdown appear only for a valid date. The page lists real pending actions, today's existing love challenge, Love Notes, Love Studio, games, and the shared calendar, the next real date or an empty plan-a-date state, a published marriage devotional, Academy when a course is published, and links into goals, check-ins, gratitude, love language, memories, and milestones. Private journal entries and reflections are not summarized for the spouse.
- Each spouse can hide or reorder the optional sections. The other spouse keeps a separate layout. The photograph, the heading, and pending actions stay. Opening the page does not send an alert.
- Our Love Stories is a separate Power Couples page, linked from the ministry home, Community, and More. A profile stays a private draft until both spouses approve the same version. A later edit stays private until both approve it again. Either spouse can hide the profile or remove a photograph immediately. Unlinking hides the profile and does not publish it again after a new link. Photographs are chosen for the community; Love Studio and private memories are not copied in. A photograph requires a permission confirmation, is re-encoded as JPEG, and is served only to a signed-in Power Couples member when the profile is visible, or to the couple while they are editing.
- Leaders can review published profiles, reports, comments, and a spotlight. A spotlight waits until both spouses accept. Leaders do not see a private draft and cannot publish one. Anniversary recognition uses the stored wedding date only when both spouses opt in, and it stays on this page.
- Story alerts use the existing phone path, a new Our Love Stories preference that starts on, quiet hours, and generic lock-screen copy. A reaction does not send a push. No production test alert was sent. No community profile was created for an existing couple.

### Privacy checks

Isolated accounts covered a new link, an unread note, a Love Studio card, a calendar event, a quiet couple, an unlinked account, and a member outside Power Couples. One approval did not publish. Both approvals did. A community member could not read a photograph before publication or after the profile was hidden. Unlinking hid the profile, and linking again left it hidden. The dashboard summary did not include a note body, a card message, or a draft course title. The 190 Love Studio templates stayed unique, and a later editorial change survived a second open.

### Phone check still open

Physical iPhone and Android layout, photograph upload, pinch-to-zoom, keyboard behavior, and lock-screen display are not verified on a real phone. An inbox row or a provider acceptance is not proof the phone showed an alert.

### Rollback

Drop only the new tables, in this order: `CoupleStoryAnniversaryOptIn`, `CoupleStorySpotlight`, `CoupleStoryReport`, `CoupleStoryReaction`, `CoupleStoryComment`, `CoupleStoryMedia`, `CoupleStoryApproval`, `CoupleStoryProfile`, `CoupleDashboardLayout`. Do not drop love notes, Love Studio, academy, calendars, memories, or notification preferences.

## Photograph framing and Couples page shell

Status: released for member use. Pull request #376 merged at `14b43d98bb0a8332691972a66e996bac439301a4`. Production deployment `dpl_34DQVEJBoP7Ddxz7AH4AiJXDMAFF` on shanahcity.org. Snapshot before the columns: `snap-lingering-dream-auryzb1g` (`pre-couples-photo-shell-20261215`, 2026-12-15T05:45:39Z) on `br-shy-math-aujxfhs0`. Migration `20261215023000_couple_portrait_frame` adds `zoom` and `displayMode` to the existing shared portrait. It does not replace the photograph. After the columns existed, one shared photograph was still stored. Its earlier crop was kept as Fill Frame. Academy courses were still unpublished. Intimacy Corner stays closed.

### What was wrong

Moving the photograph changed only the open page. Save crop stored a horizontal and vertical percentage, with no zoom and no display mode, and the page always cropped the picture to fill the frame. The next visit read that percentage from a custom header on the image itself. The image address did not change, so a return visit could show the default crop again. Gratitude and Intimacy Corner used a short fixed header pad, so on an installed iPhone the title sat under the status bar, and the page background stopped before the Couples dock.

### What shipped

- Fit Entire Photo, Fill Frame, and Custom Position. A new photograph starts as Fit Entire Photo. Drag, pinch, a zoom slider, reset, preview, cancel, and Save Position. The preview uses the same 16:9 frame as Our Marriage. The page says the position is saved only after the server returns it. Both spouses read the same record. Change photo, Reposition, and Remove photo sit in one Photo menu. Remove asks for confirmation.
- One Couples header includes the iPhone status-bar inset. The back control is at least 44 pixels. The title stays centered. The page background continues to the dock. The same header is used on Our Marriage, Love Notes, Love Studio, the calendar, games, the daily challenge, Academy, devotionals, date night, memories, check-ins, goals, gratitude, prayer, love language, Intimacy Corner, notification preferences, and the community stories pages.
- Gratitude is A Grateful Heart: the date, an optional prompt, a labeled entry, private unless Share with my spouse is checked, previous entries, and edit or delete for the author. A private entry does not notify the spouse.
- Intimacy Corner is Closer Together, marked under review. It shows only that person's choice and whether the section is available to both. The spouse's separate decision is not shown. The restricted items stay off.

### Phone check still open

These corrections are on production. They are not confirmed on a physical iPhone. The browser used for layout checks does not supply the iPhone status-bar inset, so the gap above Gratitude and Intimacy Corner still needs the pastor's phone. Saved framing was confirmed by leaving Our Marriage and returning in a signed-in browser, and by the other spouse reading the same record in an isolated test. That is not a phone test.

### Rollback

`ALTER TABLE "CoupleSharedPortrait" DROP COLUMN IF EXISTS "displayMode";` then `ALTER TABLE "CoupleSharedPortrait" DROP COLUMN IF EXISTS "zoom";`. Do not drop the photograph column or any other Couples table.

## Premium Couples UI shell and design system

Status: released for member use. Pull request #378 merged at `a688b37085da98d7ecfb7b716bce454355845c70` (app commits `7b865042` and TypeScript fix `ce8a4d21`). Production deployment `dpl_9yLNWdwaszpk1SNfbSvUocFFa3gJ` on shanahcity.org and www.shanahcity.org. No database migration. Academy courses stay unpublished. Intimacy Corner stays restricted. Website redesign PR #352 was not changed.

### Root cause

- Missing side margins: `padding: 0 !important` on `.app-main:has(.couples-hub-page)` removed the app gutters, and the Power Couples group page also used `-mx-4` on mobile, so text, cards, and photographs could sit on the screen edge.
- Status-bar overlap: headers were `position: sticky` inside the same document scroll as the page content. With `viewport-fit: cover`, scrolled content could pass under the iPhone status bar. The earlier sticky safe-area pad painted the bar only while the sticky header covered that region.

### What shipped

- Fixed Couples page headers with a solid deep-wine fill (`#42232E`), reserved page `padding-top` for the header band, full-bleed ivory background, and 16–20px padded content. Dialog and full-screen editor headers stay inside their overlays. Power Couples no longer uses the mobile `-mx-4` breakout.
- Couples-only palette: wine `#42232E`, muted rose `#79515D`, antique gold ornament `#B49A72`, ivory `#F7F4EF`, porcelain `#FFFFFF`, text `#262124` / `#62565B`, border `#E5DFDA`; dark `#191619` / `#292226` / accent `#D5BFA0`. Pastel feature-tile gradients removed. Functional labels and links use wine or muted rose, not gold on ivory.
- Figtree for UI; Cormorant Garamond for editorial headings. Refined dock selected state (muted rose surface instead of a solid burgundy pill). Theme-color `#42232E` while Couples Hub is open.
- Power Couples homepage: shorter editorial hero with the existing ministry photograph, line-icon marriage shortcuts, Our Love Stories as a visual feature, Manage demoted for leaders, enrichment links.
- Our Marriage: compact Growing Together card, Memories / Milestones / Our Story actions, activity rows, editorial Love Challenge with Begin / Continue / Complete. Shared portrait framing from PR #376 is preserved.
- Route inventory: `docs/couples-hub/PREMIUM-UI-ROUTE-INVENTORY.md`.

### Checks

Both verify jobs and critical theme checks passed on `ce8a4d21`. Isolated portrait test `scripts/couples-iphone-corrections.test.ts` passed. Signed-in browser review at 390px covered the ministry home, Our Marriage, and Gratitude: fixed header stayed at the top while scrolling, measured 18px gutters, no horizontal overflow. Browser emulation does not supply the iPhone status-bar inset.

### Phone check still open

Physical iPhone confirmation is still required for status-bar clearance, gutters, saved photograph framing, keyboard clearance above Save/Send, and the dock. Do not treat this release as complete on a phone until the pastor confirms it.

## Marriage Bible Trivia content and engine upgrade

Status: **300 published / playable** under Senior Pastor authorization for bulk publication with progressive live review. Academy unpublished. Intimacy Corner restricted. Website redesign PR #352 unchanged. Premium UI from PR #378 / #380 preserved.

### Root cause

Incorrect choices such as “Love covers a multitude of sins” and “Bear with one another…” repeated across unrelated cards because `buildTriviaOptions` borrowed other cards’ correct answers from the tiny client `BIBLE_TRIVIA` pool and truncated labels at 72 characters. Documented in `docs/couples-hub/TRIVIA_ROOT_CAUSE.md`.

### Completed

- Client distractor pooling and 72-character truncation removed.
- Server rounds: sizes 5 / 10 / 20 / 30; filters; alone / together / challenge; unseen rotation; stable order; server scoring by choice id; correct id withheld until answer.
- Premium trivia UI (A–D, wrap, safe areas, results review).
- Admin trivia review queue on Couples content.
- Additive migration `20261215160000_couple_trivia` after snapshot `snap-wandering-rice-aua3dhnx`.
- Bank of **300 unique published** questions (category targets met). **Play uses published only.**
- Batches 1–10 authored and published under Senior Pastor authorization (not recorded as individual manual pastoral checklists).
- Member **Report Question** on answer review → Couples Content Administration.
- Admin edit / unpublish / republish with **revision snapshots**; completed game results preserved.
- Pastor / editor gameplay deep link: `/admin/couples-content?editTrivia=<id>`.
- Migration `20261215190000_couple_trivia_reports` for reports + revision history (Neon snapshot before apply: `snap-floral-credit-aug5xhz5`).

### Authorization note

Senior Pastor authorized publication of the Marriage Bible Trivia bank without individual manual pastoral approval before release. Progressive pastoral review continues during live gameplay. Do not mark rows as individually pastor-reviewed unless an editor actually reviewed that question.

### Deployment

- Infrastructure PR #381 → production `dpl_8N3hLMGMi1PfyEZk2a7UjVosytKs`.
- Batch 1 hotfix PR #382 → production `dpl_Gy7uB3EuMyVESz5yYYrWoHZJmiGJ` on shanahcity.org.
- Batch 2 (review) PR #384 → production `dpl_2RPK7T8xd6Z57v88nncW2vn1udKG`.
- Full bank publish + Report Question PR #386 → production `dpl_HBePu7W8YuEZKdfKMST61KvHN8Wg` on shanahcity.org.
- Neon snapshot before trivia tables: `snap-wandering-rice-aua3dhnx`. Migration `20261215160000_couple_trivia` applied.

## Couples Games completion (Phase 1 continued)

Status: in progress on `feature/couples-games-complete`. Trivia engine left untouched. Intimacy Corner remains restricted. PR #352 untouched. Senior Pastor deferred physical phone acceptance until a later stage.

### Shipped

- PR #388 → production `dpl_6rndhCSpk5QhPXE4SXLCKMFdZPR8` on shanahcity.org.
- Pre-start instructions for every live format, with play-mode choice (both phones / together on device / invite).
- Multi-round decks (5 prompts) for private-reveal, choice-match, and vote formats (was 1).
- Distinct mechanic presentation (theme chip, layout, results, conversation starter, completion encouragement without scores).
- Pastoral display titles aligned (Match Your Answers, Appreciation Challenge, Love Language Discovery, Couples Bingo, Heart-to-Heart, Seven-Day Marriage Challenge, etc.).
- Expanded Dream / Bingo / Adventure boards; reduced-motion-safe fade-in.
- All-games list on the Couples Games home for discovery beyond mood filters.

### Deferred physical acceptance tests

Recorded for later pastoral phone validation (do not block production deploys):

- [ ] Games home: featured, continue, favorites, mood filter, all-games list on a physical iPhone.
- [ ] Pre-start instructions + start for at least one private-reveal, choice-match, vote, wheel, board, challenge, and blind-plan format.
- [ ] Mutual reveal and generic partner notification on a linked pair of devices.
- [ ] Resume unfinished session after killing the app.
- [ ] Unseen-first rotation and replay-when-exhausted.
- [ ] Date Night Roulette calendar confirm path.
- [ ] Reduced-motion: no jarring motion when system setting is on.
- [ ] Safe-area / keyboard clearance on answer textareas.
- [ ] Marriage Academy unpublished surfaces (after Phase 2): browse only, no public publish.

### Next

- Phase 2 Marriage Academy premium UX (in progress; courses remain unpublished until separate authorization).

## Marriage Academy Phase 2 (premium UX, unpublished)

Status: released. PR #389 → production `dpl_2GdEEouo1wQP7UVZH8EypgCL14VQ` on shanahcity.org. Curriculum remains **12 courses / 76 lessons as draft** (not published). Members see a premium homepage and upcoming-course discovery (titles/summaries only). Lesson teaching stays closed until separate publication authorization. Intimacy Corner restricted. PR #352 untouched. Trivia engine untouched.

## Growing Together Phase 3 (spiritual growth & family altar)

Status: released. PR #391 → production `dpl_HQ51uzVY6az578gruGdtymo79U2T` on shanahcity.org. Extends existing prayer, devotion, gratitude, and shared-goal surfaces. Does not invent a competing spirituality stack. Marriage Academy stays unpublished (76 lessons). Intimacy Corner stays restricted. PR #352 untouched. Trivia engine untouched.

### What shipped

- Growing Together homepage at `/couples/marriage/growing` with subtitle “One marriage. One altar. One purpose.”
- Becoming One 31-day series structure + Day 1 authored sample + ChatGPT import validation (`POST /api/couples/growing` action `import-days`). Days 2–31 remain unpublished placeholders until imported. Each spouse marks their own completion; never auto-completes the partner.
- Our Prayer Altar extensions: pray-for-spouse / spiritual-growth / children / financial categories, voluntary “I prayed”, optional scheduled prayer time + reminder preference, answered-prayer → private Our Testimonies conversion.
- Scripture Together via existing Bible API (`WEB` in-app text, independent reading progress, private-by-default reflections).
- Our Testimonies private couple journal (categories, favorites, personal vs spouse-shared). Never auto-published to the church community.
- Spiritual goal templates wired into Shared Goals (`?focus=spiritual`); spouse acceptance still required for shared goals.
- Additive migration `20261215193000_couple_growing_together` after Neon snapshot `snap-long-firefly-auumv2xj` (`pre-couples-growing-together-20261215`, 2026-12-15T19:17:03Z) on `br-shy-math-aujxfhs0`. After apply: couple links 4; Growing series/progress/testimony/scripture rows 0 (seeded on first open).

### Deferred physical acceptance tests

Recorded for later pastoral phone validation (do not block production deploys):

- [ ] Growing Together homepage tiles and safe-area navigation on a physical iPhone.
- [ ] Becoming One Day 1 read, bookmark, favorite, invite, independent complete for both spouses.
- [ ] Prayer Altar “I prayed”, optional reminder preference, and spouse-category deep link.
- [ ] Scripture Together of-the-day load with caching / rate-limit behavior.
- [ ] Testimony create with personal vs shared visibility.
- [ ] Spiritual goal template → spouse acceptance path.
- [ ] Generic partner notification bodies (no prayer/reflection text in push).
- [ ] Reduced-motion and keyboard clearance on devotion / reflection textareas.


# Messaging V4 review

The desktop layout has a compact navigation rail, an independently scrolling chat directory, and one conversation panel. Mobile retains the app navigation in the directory and uses the visual viewport for the active conversation. The presentation uses Shanah City’s warm surfaces, sage outgoing bubbles, and light and dark themes.

## Rendered screenshots

The screenshots use synthetic conversations served through intercepted API responses in Chromium. The owner-supplied WhatsApp desktop screenshot was not in the pull request or the files available for this correction, so this comparison uses the previous V4 desktop render beside the corrected one. The layout follows that desktop chat structure: a narrow navigation rail, a compact directory, a conversation header, bottom-aligned bubbles, and a single composer. Shanah City colors, type, and wording stay in place. WhatsApp artwork and branding are not copied.

![Corrected desktop density beside the previous V4 screen](screenshots/desktop-density-comparison.png)

![Corrected phone conversation beside the previous V4 screen](screenshots/mobile-density-comparison.png)

![Shanah City desktop before and after](screenshots/desktop-before-after.png)

| Viewport | Directory | Direct chat | Group chat |
| --- | --- | --- | --- |
| 1440 × 900 | [Directory](screenshots/1440-directory.png) | [Direct](screenshots/1440-direct.png) | [Group](screenshots/1440-group.png) |
| 1280 × 800 | [Directory](screenshots/1280-directory.png) | [Direct](screenshots/1280-direct.png) | [Group](screenshots/1280-group.png) |
| 768 × 900 | [Directory](screenshots/768-directory.png) | [Direct](screenshots/768-direct.png) | [Group](screenshots/768-group.png) |
| 360 × 800 | [Directory](screenshots/360-directory.png) | [Direct](screenshots/360-direct.png) | [Group](screenshots/360-group.png) |
| 390 × 844 | [Directory](screenshots/390-directory.png) | [Direct](screenshots/390-direct.png) | [Group](screenshots/390-group.png) |
| 430 × 932 | [Directory](screenshots/430-directory.png) | [Direct](screenshots/430-direct.png) | [Group](screenshots/430-group.png) |

- [Multiline and quoted reply](screenshots/1440-direct.png), [reply composer](screenshots/390-reply.png), [attachment viewer](screenshots/390-attachment.png), and [message actions](screenshots/390-actions.png)
- [Voice recording](screenshots/390-voice-recording.png), [photo composer](screenshots/390-composer-attachment.png), [camera composer](screenshots/390-camera-attachment.png), [directory search](screenshots/1440-directory-search.png), [simulated keyboard viewport](screenshots/390-keyboard-viewport-simulation.png), [desktop dark theme](screenshots/1440-dark.png), [mobile dark directory](screenshots/390-dark-directory.png), and [mobile dark conversation](screenshots/390-dark-direct.png)
- [Original desktop directory](screenshots/before-1440-directory.png), [original mobile directory](screenshots/before-390-directory.png), and [original mobile chat](screenshots/before-390-direct.png)

## Audit

- The main entry point is `/messages`. Group chat also appears on group detail, team connect, and ministry surfaces. The hub uses the existing chat bubble, composer, attachment viewer, message action sheet, participant list, and privacy controls. V4 styles apply inside the hub.
- Direct and group data continue through `/api/messages`, `/api/groups/chat`, and the existing Prisma or local JSON stores. Attachment uploads and retrieval use `/api/chat/attachment` with the existing media validation and authorization. Existing block, report, membership, readiness, reaction, edit, and deletion authorization remains in those routes.
- The current direct and group screens poll their respective APIs. V4 guards against stale conversation responses, avoids polling hidden tabs, preserves reading position, and updates the directory and badges from the existing notification summary. Inbox counts use raw messaging unread state even when a notification has been dismissed.
- Search covers messages and attachment names loaded in the conversation. The current messaging backend supports photos and audio uploads. It has no general-purpose video or document uploads, persistent pinned messages, or forward action. Those controls are omitted so the screen does not offer actions the server cannot complete.

## Later release

These stay out of the interface until the backend can store and authorize them:

- Forwarding a message into another conversation
- Persistent pinned messages
- Document uploads
- General video uploads

Photos, camera capture, and voice messages remain available. YouTube links already in a message can still render as clips.
- Direct sends show a pending row and reconcile against the server response by message ID. A rejected send keeps the draft and attachment available. An unconfirmed response advises checking chat history before retrying. Direct read status uses the server timestamp. Group chat uses the server’s seen count where provided.

## Reproduction

Start the app on port 3100 and run `node scripts/messaging-v4-visual.cjs`. Set `CHAT_CHROMIUM_EXECUTABLE` to use a system Chromium installation. The script defaults to writing under `test-results/messaging-v4`. It also checks search, failed send and retry, a single visible sent message, voice controls, and restoration of primary navigation.

Run `npx tsc --noEmit --incremental false`, `npm run test:design:skills`, `npm run test:chat:long-press`, and `npx tsx scripts/chat-attachment-storage.test.ts` for the local checks. The existing Chromium long-press integration suite also needs isolated sender, recipient, and outsider sessions and seeded direct and group conversations.

Verify the actual native keyboard and safe-area behavior with iOS Safari or Capacitor and Android Chrome or Capacitor, including keyboard dismissal, opening an attachment, and recording and playing back a voice message. The keyboard screenshot simulates a visual viewport resize in Chromium. No physical iPhone or Android device was available for final acceptance, so native keyboard, safe-area, camera capture, and voice playback on those devices remain unverified. Browser captures confirm the composer stays above a reduced visual viewport, the camera file input accepts a photo, and a voice message renders the browser audio control.

The synchronized staging preview is https://shanah-city-staging-git-feature-3866d0-zaqnombre-9816s-projects.vercel.app (deployment `dpl_8RhsviRuL8EP1BctBy2ueXGkwrFR`). Authenticated QA checks on that preview confirmed direct and group delivery, unread counts, read timestamps, photo and voice uploads, recipient retrieval, and outsider denial. The temporary group was removed afterward. Staging chat files use the isolated private store `store_nvnpyZ5fKzAYVIol`. Production does not have chat Blob variables, so production chat storage is unchanged. Forwarding, persistent pins, documents, and general video uploads remain out of the interface until a later release.

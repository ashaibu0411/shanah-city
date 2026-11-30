# Devotional Audio Experience V2

## PR #179 review responses (2026-11-30)

| Review item | Status |
|-------------|--------|
| Merge `main` without regressing notifications / form models | Resolved — `DevotionRecording` kept alongside `WebsiteInquiry` + `FormNotificationDelivery` |
| Blob Range `200` / `206` for verify + stream | Fixed — `devotionBlobHttpOk()`; unit tests in `npm run test:devotions:audio:v2` |
| `devotionNarrationSections` completeness | Covered by existing narration test (5 prayers, declaration, studies) |
| AI billing / activation | **Off for v2 release** — `DEVOTION_NARRATION_ENABLED` unset; Studio hides AI controls; record/upload + device TTS only |
| Physical device QA | `docs/devotions/DEVICE_TEST_MATRIX.md` (outstanding on hardware) |
| Screenshot contact sheet | `docs/devotions/audio-v2-screenshots/CONTACT_SHEET.html` — listen/read/home/offline/studio/AI voices captured; **archive + mini-player** need stable DB or staging with `VERCEL_AUTOMATION_BYPASS_SECRET` |
| Staging DB migration | Owner/staging deploy must run `npm run db:deploy` (`20261130150000_devotion_recording`) + `DEVOTION_BLOB_READ_WRITE_TOKEN` (or approved shared private store) |
| Blob range integration | `npm run test:devotions:blob-smoke` against live private Blob (200 on range probe) |

**Staging preview:** https://shanah-city-staging-git-feature-465a22-zaqnombre-9816s-projects.vercel.app

**Migration:** run `npm run db:deploy` on staging before Studio QA (`20261130150000_devotion_recording`).

## Review and operations

The existing devotional writer group controls Studio access. Save a draft or select an existing devotion. Make or upload a recording, preview it, and approve it alongside the saved written schedule. For a live devotion, approval changes the recording immediately. Drafts and future releases remain private. The public reader and audio route use the same publication gate. Audio operations do not call the written publishing or notification routines.

Apply the additive `DevotionRecording` migration to the target database before enabling the new Studio. Production audio requires persistent private Vercel Blob credentials. The app can reuse its existing private store, or use `DEVOTION_BLOB_READ_WRITE_TOKEN` for a dedicated private store already approved by the owner. Only the devotional object namespace is used. The normal server-upload path accepts up to 4 MiB, and a scoped direct upload token handles recordings up to 25 MiB on configured deployments. The development filesystem fallback serves only isolated local runs.

Generated assets are reused per devotion, transcript, voice and pacing. A database lock serializes generation reservations. The default ceilings are four reservations per UTC day and forty per UTC month, with up to three attempts per combination. Preview requests count toward those limits. Draft previews and errors stay within the writer workflow. A changed normalized transcript flags the previous recording for review.

Google Neural2 is the first provider adapter. Configure `DEVOTION_NARRATION_GOOGLE_CREDENTIALS` with a dedicated, least-privilege Google Cloud service account and set `DEVOTION_NARRATION_ENABLED=true` only after owner approval. Use an editor-approved voice, verify the complete pronunciation and pacing, and approve the resulting audio. Long texts beyond the current 5,000-byte provider input limit can use publisher recording or upload. Original scripture quotations and authored prayer, declaration and study text are retained. Sections absent from the original devotion receive no invented content. AI audio is labeled in the member player.

## Provider comparison

| Provider | Fit | Published cost |
| --- | --- | --- |
| Google Neural2 | Mature model with male and female voice options, explicit SSML pauses and timing marks for read-along. Recommended first for faithful section timing. | 1 million characters of monthly free usage, then $16 per million. Billing must be enabled. |
| ElevenLabs Flash or Multilingual | Worth auditioning for warmth and cadence. Pronunciation tools and model controls differ, so check scripture pronunciation and pause behavior with a real reading. | Published API burst rates of $0.05 per thousand characters for Flash or Turbo and $0.10 for v2 or v3. Plan terms also apply. |
| OpenAI speech | Expressive voice steering. The existing Speech models are listed for shutdown on January 6, 2027, so a future adapter should evaluate the successor Realtime API and its exact-transcript behavior. | Check successor pricing before adoption. |

[Google pricing](https://cloud.google.com/text-to-speech/pricing) · [Google SSML](https://cloud.google.com/text-to-speech/docs/ssml) · [ElevenLabs API pricing](https://elevenlabs.io/pricing/api) · [OpenAI Speech API](https://developers.openai.com/api/reference/resources/audio/subresources/speech/methods/create)

At 30 recordings × 3,500 billable characters, the post-free-tier equivalent is **$1.68 per month** for Google generation. The same volume at published ElevenLabs Flash burst rates is **$5.25**, before plan charges. Give the owner a one-reading comparison before enabling a live provider. Repeated listening reuses the stored recording.

At 30 × 3 MB, the library grows by about **0.09 GB per month**. At the published Pro overage rate of $0.023/GB-month that is about **$0.002 per month for each month’s new collection**, excluding existing content. At 10,000 full listens × 3 MB, plan for roughly **30 GB** of private Blob reads and up to **30 GB** of application delivery. At Vercel’s published starting rates of $0.05 and $0.15 per GB, the illustrative overage is **$6** before included usage, caching, regional prices and request charges. [Blob storage and transfer](https://vercel.com/docs/vercel-blob/usage-and-pricing) · [Vercel pricing](https://vercel.com/pricing)

## Device behavior

Online audio uses the existing Shanah media player. Supported installed Android builds can use the existing native media bridge. iOS uses its existing WebView audio playback and configured background audio session. Browser and PWA downloads stay in browser storage. The standalone downloads screen uses a service worker and works on an offline reload where the browser supports and retains that storage. Site data removal, operating system eviction, or a WebView without service-worker support may limit offline access.

Optional audio underneath narration is off by default. Configure `NEXT_PUBLIC_DEVOTION_LICENSED_MUSIC_URL` only after confirming rights. This setting is for web playback on browsers that allow programmatic media volume and simultaneous audio. Installed native app playback keeps a single narration session.

The upgrade introduces no native dependencies. Verify an installed iPhone and Android build for microphone permission, focus and interruptions, Bluetooth and headphone switching, lock-screen controls, and cold offline access. Native-only downloads that survive WebView storage eviction would require a device bridge and a new store build.

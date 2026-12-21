# Vision Meeting AI Enablement (Secure Rollout)

This checklist enables the Leadership Workspace AI meeting assistant without exposing credentials or weakening safeguards.

## 1) Keep AI disabled until prerequisites pass

Default state remains disabled unless **all** are true:

- `ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1`
- `ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED=1`
- `ASK_SHEPHERD_AI_API_KEY` (or `OPENAI_API_KEY`) is set in Vercel
- `VISION_MEETING_BLOB_READ_WRITE_TOKEN` is set
- `VISION_MEETING_BLOB_STORE_ID` is set (recommended and enforceable)
- security verification and synthetic end-to-end tests are complete

If any item is missing, AI stays off and the UI/API return a safe configuration hint.

## 2) Vercel configuration (no secret exposure)

Set the following in Vercel project environment variables (Production + Staging as needed):

- `ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=0` (initially keep disabled)
- `ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED=0` (keep off until synthetic verification is complete)
- `ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY=1` in isolated staging/sandbox only during synthetic verification (never in production)
- `ASK_SHEPHERD_AI_API_KEY=<OpenAI-compatible provider secret>`
- `ASK_SHEPHERD_AI_API_URL=<existing Ask Shepherd chat endpoint>` (if already set, keep)
- `ASK_SHEPHERD_AI_TRANSCRIBE_API_URL=<provider transcription endpoint>` (required if provider does not derive `/audio/transcriptions` from chat URL)
- `ASK_SHEPHERD_AI_TRANSCRIBE_MODEL=gpt-4o-mini-transcribe` (optional override)
- `ASK_SHEPHERD_AI_STRUCTURED_MODEL=gpt-4o-mini` (optional override)
- `ASK_SHEPHERD_AI_TIMEOUT_MS=90000` (optional)
- `ASK_SHEPHERD_AI_RETRIES=2` (optional)
- `VISION_MEETING_BLOB_READ_WRITE_TOKEN=<private blob token>`
- `VISION_MEETING_BLOB_STORE_ID=<dedicated private store id>`
- `VISION_MEETING_REQUIRE_STORE_ID=1`
- `VISION_MEETING_RECORDING_RETENTION_DAYS=90`
- `CRON_SECRET=<shared cron bearer token>`

Security notes:

- Never commit secrets to git, screenshots, logs, `.env.example`, or PR comments.
- Rotate keys if leaked and redeploy.
- Restrict access to Vercel environment settings to trusted administrators only.

## 3) Dedicated private storage and retention controls

- Meeting recordings are stored only through private storage references (`private://...`).
- Production should enforce dedicated blob store usage with `VISION_MEETING_REQUIRE_STORE_ID=1`.
- Daily retention cleanup is scheduled via:
  - `/api/cron/vision-meeting-retention?dryRun=1&batch=200` (dry-run by default pending Pastor approval)
- Cleanup is conservative:
  - skips any recording linked to transcript drafts
  - skips processing meetings
  - updates meeting recording status atomically

Manual retention run:

- `GET /api/cron/vision-meeting-retention?dryRun=1&batch=50`
- Header: `Authorization: Bearer <CRON_SECRET>`

After policy approval, switch to active deletion by setting `dryRun=0` in the cron path.

## 4) Synthetic end-to-end verification before enablement

Use synthetic recordings (no real pastoral/member data):

- `npm run test:vision:ai:synthetic -- --audio <file1.wav> --audio <file2.m4a> --min-long-mb 30 --strict`

Synthetic verification mode requirements:

- `ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1`
- `ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY=1`
- non-production environment (`VERCEL_ENV` must not be `production`)
- Ask Shepherd credentials configured

For realistic long-form simulation, generate or provide synthetic files approximating:

- 30-minute meeting segment
- 60-minute meeting segment
- 120-minute meeting (as one file if under 100 MB, or as multiple sequential segments)

What it verifies:

- upload-size/type policy (100 MB max)
- private storage write/read/delete cycle
- long-recording threshold presence (size-based check; supports multi-segment meeting upload strategy)
- OpenAI transcription request path (if enabled/configured)
- Ask Shepherd structured meeting intelligence extraction structure

Long-meeting strategy:

- Upload each contiguous segment independently (resumable by design: failed segment can be retried without replacing existing segments).
- Run AI transcription on selected meeting segments in order; transcript combines segments into one draft.
- Processing recovery is safe: meeting lock + processing status prevents duplicate concurrent runs; failed runs reset to draft/uploaded states without releasing actions.

If configuration is incomplete, the script fails fast with a non-secret hint.

## 5) Operational safeguards to keep

- explicit participant consent required before upload/transcription
- meeting edits/regeneration invalidate prior approval automatically
- action release requires fresh Senior Pastor approval
- no auto-publish of AI minutes or action assignments
- Shanah Care confidentiality and ministry-scoped access controls remain enforced

## 6) Production enablement sequence

1. Apply Vercel secrets and storage settings.
2. Keep `ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=0`.
3. Run synthetic verification in staging.
4. Validate mobile + desktop authenticated flows (light/dark).
5. Confirm approval/release audit behavior.
6. Switch `ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1` and `ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY=1` in staging and repeat verification.
7. Set `ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED=1` only after synthetic transcription/import/minutes/action extraction checks pass.
8. Set `ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY=0` and promote verified settings to production.
9. Perform production synthetic verification.
10. Announce availability only after successful verification evidence is captured.

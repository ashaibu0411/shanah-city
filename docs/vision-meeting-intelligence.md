# Vision meeting intelligence
Current baseline: private meeting library with consent acknowledgement, local microphone capture/playback/download, private audio upload storage, AI-assisted transcription/minutes drafts (explicitly feature-flag gated), and human-reviewed action release into existing milestones.

Next-phase baseline:
- Unified meeting import flow supports Microsoft Teams, Zoom, TXT, VTT, SRT, DOCX, PDF and pasted transcript/summary inputs.
- Transcript-only imports remain independent of private audio blob storage; secure recording infrastructure is only required for audio upload/transcription paths.
- Teams/Zoom action exports can be imported into editable draft suggestions without running audio transcription or AI.
- Ask Shepherd can analyze imported transcript text (feature-gated) and produce draft-only structured meeting review output.
- Meeting library now supports source platform metadata, search/filtering, approval visibility and action progress indicators.
- Meeting continuity briefing surfaces prior decisions and outstanding released actions before the next meeting starts.

Guardrails enforced:
- Minutes/transcript edits or draft regeneration automatically invalidate prior Senior Pastor approval.
- Action release checks approval state transactionally to avoid stale-release races.
- Ministry membership or reviewer assignment does not automatically open confidential meeting records.
- Shanah Care leadership records remain Senior Pastor scoped.
- No automatic publication, assignment, reminder send, or event scheduling from generated content.
- AI generation is centralized through Ask Shepherd and requires explicit enablement (`ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1`) plus Ask Shepherd provider credentials.
- Production AI activation also requires explicit synthetic verification acknowledgement (`ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED=1`).
- Synthetic verification runs in isolated non-production mode only (`ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY=1` and non-production `VERCEL_ENV`).
- Recording storage in production requires private blob credentials; dedicated store enforcement is supported with `VISION_MEETING_REQUIRE_STORE_ID=1`.
- Retention cleanup is run via `/api/cron/vision-meeting-retention` and defaults to dry-run mode until policy approval.
- Long meetings can be uploaded as multiple sequential recording segments and transcribed into one combined draft.

Known constraints:
- Speaker attribution is not yet guaranteed and should remain manual verification.
- AI output remains draft-only until explicit Senior Pastor approval.
- Cross-ministry or Shanah Care confidential access remains blocked by role and ministry checks.

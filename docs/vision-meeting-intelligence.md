# Vision meeting intelligence
Current baseline: private meeting library with consent acknowledgement, local microphone capture/playback/download, private audio upload storage, AI-assisted transcription/minutes drafts (explicitly feature-flag gated), and human-reviewed action release into existing milestones.

Guardrails enforced:
- Minutes/transcript edits or draft regeneration automatically invalidate prior Senior Pastor approval.
- Action release checks approval state transactionally to avoid stale-release races.
- Ministry membership or reviewer assignment does not automatically open confidential meeting records.
- Shanah Care leadership records remain Senior Pastor scoped.
- No automatic publication, assignment, reminder send, or event scheduling from generated content.
- AI generation is centralized through Ask Shepherd and requires explicit enablement (`ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1`) plus Ask Shepherd provider credentials.
- Recording storage in production requires private blob credentials; dedicated store enforcement is supported with `VISION_MEETING_REQUIRE_STORE_ID=1`.
- Retention cleanup is run via `/api/cron/vision-meeting-retention` and defaults to dry-run mode until policy approval.
- Long meetings can be uploaded as multiple sequential recording segments and transcribed into one combined draft.

Known constraints:
- Speaker attribution is not yet guaranteed and should remain manual verification.
- AI output remains draft-only until explicit Senior Pastor approval.
- Cross-ministry or Shanah Care confidential access remains blocked by role and ministry checks.

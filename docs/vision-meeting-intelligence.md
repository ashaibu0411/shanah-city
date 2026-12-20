# Vision meeting intelligence
Current baseline: private meeting library with consent acknowledgement, local microphone capture/playback/download, private transcript text storage, rule-based minutes draft helper, and human-reviewed action release into existing milestones.

Guardrails now enforced:
- Minutes/transcript edits or draft regeneration automatically invalidate prior Senior Pastor approval.
- Action release checks approval state transactionally to avoid stale-release races.
- Ministry membership or reviewer assignment does not automatically open confidential meeting records.
- Shanah Care leadership records remain Senior Pastor scoped.
- No automatic publication, assignment, reminder send, or event scheduling from generated content.

Current limitation:
- The minutes helper is deterministic and keyword-based. It is not AI transcription, AI summarization, or speaker attribution.

Next secure phases:
- encrypted private audio upload + retention/deletion lifecycle controls;
- explicit transcription request queue with consent verification;
- ministry-specific transcript speaker labeling where feasible;
- review/edit/approve workflow before any action proposal can be released;
- stronger audit trail for approval resets and release decisions.

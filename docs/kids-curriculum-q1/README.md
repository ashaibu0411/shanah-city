# Kids Q1 Verification Artifacts

This folder stores documentation-only verification evidence for the Kids Q1 curriculum workflow.

## Included artifacts

- `staging-verification-report.json` - sanitized pass/fail results for authenticated staging verification.
- `staging-screenshots/` - mobile screenshots at 375/390/430 widths, light and dark themes, teacher and leader views.

## Data handling and sanitization

- Session cookies, auth tokens, and credential values are excluded.
- User IDs and personal names are removed from the report.
- Raw API payload snippets that may include identifiers are removed.
- Screenshots are captured from isolated QA accounts and retained only for UI verification evidence.

## Verification coverage

- Teacher and leader authentication.
- Quarter resource visibility.
- Permission boundaries (`teacher` denied approve/publish; `leader` allowed).
- Curriculum feedback persistence.
- Curriculum approval and publish persistence with audit fields.
- Mobile visual snapshots in light and dark modes.

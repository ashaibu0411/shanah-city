# Marriage Bible Trivia — phased content expansion

## Rules

- Play serves **published** questions only.
- Expand in **batches of 30**, with validation after each batch.
- Do not auto-publish review rows.
- Seeding inserts missing ids and syncs published seed rows only when `revision === 1` (never overwrites pastoral edits).

## Batch status

| Batch | Published target | Status |
|-------|------------------|--------|
| 1 | 30 | Authored distractors; ready for hotfix deploy |
| 2–10 | +30 each | Remaining review stems; rewrite distractors before publish |

## Validation per batch

1. Unique question stems.
2. Four distinct authored choices; no `(set N)` template labels.
3. Exactly one correct choice id.
4. No recycled 1 Peter 4:8 / Colossians 3:13 lines as distractors on unrelated cards.
5. `npm run test:couples:trivia`.

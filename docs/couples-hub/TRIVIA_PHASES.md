# Marriage Bible Trivia — phased content expansion

## Rules

- Play serves **published** questions only.
- Expand in **batches of 30**, with validation after each batch.
- Do not auto-publish review rows.
- Seeding inserts missing ids and syncs Batch 1 published + Batch 2 authored rows only when `revision === 1` (never overwrites pastoral edits).

## Batch status

| Batch | Scope | Status |
|-------|--------|--------|
| 1 | 30 published (mixed categories) | Live in play |
| 2 | `trivia-biblical-couples-011`–`040` | Authored distractors; **review** pending pastoral publish — see `TRIVIA_BATCH2_REVIEW.md` |
| 3–10 | Next review stems | Not started |

## Validation per batch

1. Unique question stems.
2. Four distinct authored choices; no `(set N)` template labels.
3. Exactly one correct choice id.
4. No recycled 1 Peter 4:8 / Colossians 3:13 lines as distractors on unrelated cards.
5. No semantic duplicate stems vs already published batches.
6. `npm run test:couples:trivia`.

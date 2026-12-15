# Marriage Bible Trivia — phased content expansion

## Rules

- Play serves **published** questions only.
- Expand in **batches of 30**, with validation after each batch.
- **Publication authorization (Senior Pastor):** bulk publication of the authored bank is authorized without requiring individual manual pastoral checklist approval before release. Progressive pastoral review continues during live gameplay via Couples Content Administration and member “Report Question.”
- Do **not** record individual questions as manually pastor-reviewed unless an editor actually reviewed that row.
- Seeding inserts missing ids and syncs bank seed rows only when `revision === 1` (never overwrites pastoral edits or archived rows).

## Batch status

| Batch | Scope | Status |
|-------|--------|--------|
| 1 | 30 published (mixed categories) | Live in play |
| 2 | `trivia-biblical-couples-011`–`040` | **Published** (pastor-authorized) |
| 3 | next 30 authored stems | **Published** (pastor-authorized) |
| 4 | next 30 authored stems | **Published** (pastor-authorized) |
| 5 | next 30 authored stems | **Published** (pastor-authorized) |
| 6 | next 30 authored stems | **Published** (pastor-authorized) |
| 7 | next 30 authored stems | **Published** (pastor-authorized) |
| 8 | next 30 authored stems | **Published** (pastor-authorized) |
| 9 | next 30 authored stems | **Published** (pastor-authorized) |
| 10 | final 30 authored stems | **Published** (pastor-authorized) |

**Playable bank:** 300 published questions.

## Ongoing correction

- Members can report biblical inaccuracy, ambiguous answers, repeated questions, or spelling from the answer review screen.
- Reports open in Couples Content Administration (`/admin/couples-content`).
- Editors may edit, unpublish, correct, and republish. Prior revisions are snapshotted. Completed round results stay intact.
- Senior Pastor / content editors get “Edit in Couples Content” deep links during gameplay (`?editTrivia=<id>`).

## Validation per batch

1. Unique question stems.
2. Four distinct authored choices; no `(set N)` template labels.
3. Exactly one correct choice id.
4. No recycled filler distractors as placeholders.
5. No semantic duplicate stems across the bank.
6. Scripture, explanation, and marriage takeaway present.
7. `npm run test:couples:trivia`.

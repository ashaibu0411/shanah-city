# Marriage Bible Trivia — root cause

## Defect

Players saw the same incorrect choices across unrelated questions, especially:

- “Love covers a multitude of sins.”
- “Bear with one another and forgive each other; as the Lord forgave you.”

Answers were also truncated near 72 characters, which made options look repetitive and caused layout pressure.

## Actual root cause

The on-device Marriage Bible Trivia deck (`BIBLE_TRIVIA` in `couple-games-catalog.ts`) stored only a short correct `answer` string per card. At play time, `buildTriviaOptions` in `couple-games-ui.tsx`:

1. Took the current card’s correct answer.
2. Built incorrect options by borrowing **other cards’ correct answers** from the same tiny pool.
3. Truncated every option with `triviaAnswerLabel` (72-character cap).

So the most memorable correct answers (1 Peter 4:8 and Colossians 3:13) repeatedly appeared as distractors on unrelated prompts. This was not a database seed bug and not a simple shuffle issue.

## Fix direction

- Retire client-side distractor pooling.
- Persist authored questions with four fixed choices and stable choice IDs.
- Score on the server by choice ID.
- Persist per-round question order and choice order.
- Keep the expanded bank in `review` until pastoral publish (eight corrected screenshot questions ship as `published` for the live defect fix).

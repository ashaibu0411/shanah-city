# Couples games audit

This is the current games surface. It is not the two-player engine or the 1,000-item library. Those stay on the tracker.

## Existing game types

| Type | Source | How it is played |
| --- | --- | --- |
| How well do you know your spouse? | `KNOW_SPOUSE_QUESTIONS` | Both partners answer. Answers stay hidden until both consent to reveal. |
| Marriage Bible trivia | `BIBLE_TRIVIA` | One device shuffles a deck and shows one card at a time. |
| Conversation cards | `CONVERSATION_PROMPTS` | One device shuffles prompts. |
| This or that | `THIS_OR_THAT` | One device shuffles choices. |
| Challenge of the week | `WEEKLY_CHALLENGES` | One device shuffles challenges. |

## How completion is recorded

Only Know Your Spouse writes `CoupleGameState`, unique on `(coupleLinkId, gameType)`, with `stateJson`. The stored shape is a shuffled deck of question indexes, `currentIndex`, and the current round (`answers` and `revealConsent` by user id). Phases shown to a partner are `answer`, `waiting`, `consent`, and `revealed`.

The other four games keep their deck and index in component state. Closing the screen drops that position. Nothing is written for a completed trivia card, conversation prompt, this-or-that pair, or weekly challenge.

## Whether completed questions repeat

Know Your Spouse advances `currentIndex`, so a finished question is not shown again until the deck ends. At the end of the deck the client builds a new shuffle and starts at the first card, so questions can return in a later pass.

The other games also walk a shuffled deck and then can be shuffled again from the screen. There is no record of which prompts a couple has already finished, so a new visit can show a prompt they already used.

## Simultaneous or asynchronous

Know Your Spouse is asynchronous. Each partner submits on their own device. The spouse's answer is withheld until both have answered and both have consented. A partner can leave and return to the same round.

The other four games are local to the open screen. Two partners do not share a turn, a score, or an invitation for those games. The homepage shows a Know Your Spouse line only when the stored round says the partner has submitted and the round is not yet revealed.

## Whether progress survives closing the application

Know Your Spouse progress is stored on the server, so it survives closing the app and signing in again on another device.

Trivia, conversation, this-or-that, and the weekly challenge do not. Their position lives in memory for that visit.

## Architecture reserved for the next game phase

Do not build this in the current release.

- A shared session per couple and game, with a turn owned by one partner or open to both, and a stored phase so either partner can resume.
- A content library of about 1,000 items, separated by game type, with a stable id, the prompt, and any answer or scripture reference. Completed ids are stored per couple so a finished item is not drawn again until the unused pool is empty, then the pool can be reshuffled.
- Invitations and results as records on that session, not as a second local deck.
- The same privacy rule as love notes: push copy stays generic, and church administrators do not read private answers.

The marriage-only devotional feed and the adult-only Intimacy Corner stay on the tracker and are not part of this games pass.

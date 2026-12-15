"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CouplesPrimaryButton,
  CouplesSecondaryButton,
} from "@/components/couples/design-system";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";
import {
  TRIVIA_CATEGORIES,
  TRIVIA_DIFFICULTIES,
  TRIVIA_REPORT_REASON_LABELS,
  TRIVIA_REPORT_REASONS,
  TRIVIA_ROUND_SIZES,
  type TriviaCategory,
  type TriviaDifficulty,
  type TriviaPlayCard,
  type TriviaReportReason,
  type TriviaRoundMode,
  type TriviaRoundResults,
  type TriviaRoundSize,
} from "@/lib/couple-trivia-types";

const CATEGORY_LABELS: Record<TriviaCategory, string> = {
  "biblical-couples": "Biblical couples",
  covenant: "Covenant",
  love: "Love",
  communication: "Communication",
  forgiveness: "Forgiveness",
  "faith-prayer": "Faith & prayer",
  family: "Family",
  wisdom: "Wisdom",
  faithfulness: "Faithfulness",
  unity: "Unity",
};

const SIZE_LABELS: Record<TriviaRoundSize, string> = {
  5: "Quick · 5",
  10: "Standard · 10",
  20: "Extended · 20",
  30: "Challenge · 30",
};

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

type Props = {
  initialRoundId?: string | null;
  onExit: () => void;
};

async function postTrivia(body: Record<string, unknown>) {
  const response = await fetch("/api/couples/trivia", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as Record<string, unknown>;
}

export function CouplesBibleTrivia({ initialRoundId = null, onExit }: Props) {
  const [phase, setPhase] = useState<"setup" | "play" | "results">(
    initialRoundId ? "play" : "setup",
  );
  const [size, setSize] = useState<TriviaRoundSize>(10);
  const [difficulty, setDifficulty] = useState<TriviaDifficulty | "">("");
  const [category, setCategory] = useState<TriviaCategory | "">("");
  const [mode, setMode] = useState<TriviaRoundMode>("alone");
  const [roundId, setRoundId] = useState<string | null>(initialRoundId);
  const [card, setCard] = useState<TriviaPlayCard | null>(null);
  const [results, setResults] = useState<TriviaRoundResults | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingChoice, setPendingChoice] = useState<string | null>(null);
  const [canEditQuestions, setCanEditQuestions] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<TriviaReportReason>("biblical-inaccuracy");
  const [reportDetails, setReportDetails] = useState("");
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const loadRound = useCallback(async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/couples/trivia?round=${encodeURIComponent(id)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not open this round.");
      if (typeof data.canEditQuestions === "boolean") setCanEditQuestions(data.canEditQuestions);
      if (data.results) {
        setResults(data.results as TriviaRoundResults);
        setPhase("results");
        setCard(null);
      } else {
        setCard(data.card as TriviaPlayCard);
        setRoundId(id);
        setPhase("play");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this round.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (initialRoundId) void loadRound(initialRoundId);
  }, [initialRoundId, loadRound]);

  const progressPct = useMemo(() => {
    if (!card || card.total <= 0) return 0;
    return Math.min(100, Math.round(((card.index + (card.answered ? 1 : 0)) / card.total) * 100));
  }, [card]);

  async function startRound() {
    setBusy(true);
    setError(null);
    setResults(null);
    try {
      const data = await postTrivia({
        action: "start",
        size,
        mode,
        category: category || null,
        difficulty: difficulty || null,
      });
      const nextCard = data.card as TriviaPlayCard;
      const round = data.round as { id: string };
      if (typeof data.canEditQuestions === "boolean") setCanEditQuestions(data.canEditQuestions);
      setRoundId(round.id);
      setCard(nextCard);
      setPendingChoice(null);
      setReportOpen(false);
      setReportNotice(null);
      setPhase("play");
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("trivia", round.id);
        window.history.replaceState({}, "", url.toString());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the round.");
    } finally {
      setBusy(false);
    }
  }

  async function submitAnswer(choiceId: string) {
    if (!roundId || !card || card.answered || busy) return;
    setPendingChoice(choiceId);
    setBusy(true);
    setError(null);
    try {
      const data = await postTrivia({ action: "answer", roundId, choiceId });
      setCard(data.card as TriviaPlayCard);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not score that answer.");
      setPendingChoice(null);
    } finally {
      setBusy(false);
    }
  }

  async function nextQuestion() {
    if (!roundId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await postTrivia({ action: "advance", roundId });
      if (data.done) {
        setResults(data.results as TriviaRoundResults);
        setPhase("results");
        setCard(null);
      } else {
        setCard(data.card as TriviaPlayCard);
        setPendingChoice(null);
        setReportOpen(false);
        setReportNotice(null);
        setReportDetails("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not continue.");
    } finally {
      setBusy(false);
    }
  }

  async function submitReport(questionId: string) {
    if (!questionId || busy) return;
    setBusy(true);
    setError(null);
    setReportNotice(null);
    try {
      await postTrivia({
        action: "report",
        questionId,
        roundId,
        reason: reportReason,
        details: reportDetails,
      });
      setReportNotice("Thanks — your report was sent to Couples Content Administration.");
      setReportOpen(false);
      setReportDetails("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the report.");
    } finally {
      setBusy(false);
    }
  }

  function playAgain() {
    setPhase("setup");
    setRoundId(null);
    setCard(null);
    setResults(null);
    setPendingChoice(null);
    setError(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("trivia");
      window.history.replaceState({}, "", url.toString());
    }
  }

  if (phase === "setup") {
    return (
      <div className="min-w-0">
        <p className="text-sm leading-relaxed text-[var(--couples-muted)]">
          Marriage Bible Trivia uses authored questions with fixed answer choices — no recycled distractors from other cards.
        </p>

        <label className="mt-5 block text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
          Round length
        </label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {TRIVIA_ROUND_SIZES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSize(value)}
              className={`min-h-11 rounded-2xl px-3 text-sm font-semibold ring-1 transition ${
                size === value
                  ? "bg-[var(--couples-midnight)] text-white ring-[var(--couples-midnight)]"
                  : "bg-white text-[var(--couples-text)] ring-[var(--couples-border)]"
              }`}
            >
              {SIZE_LABELS[value]}
            </button>
          ))}
        </div>

        <label className="mt-5 block text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
          Difficulty
        </label>
        <select
          className="mt-2 min-h-11 w-full rounded-2xl border border-[var(--couples-border)] bg-white px-3 text-sm"
          value={difficulty}
          onChange={(event) => setDifficulty(event.target.value as TriviaDifficulty | "")}
          aria-label="Difficulty"
        >
          <option value="">Mixed</option>
          {TRIVIA_DIFFICULTIES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>

        <label className="mt-5 block text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
          Category
        </label>
        <select
          className="mt-2 min-h-11 w-full rounded-2xl border border-[var(--couples-border)] bg-white px-3 text-sm"
          value={category}
          onChange={(event) => setCategory(event.target.value as TriviaCategory | "")}
          aria-label="Category"
        >
          <option value="">Mixed categories</option>
          {TRIVIA_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {CATEGORY_LABELS[value]}
            </option>
          ))}
        </select>

        <label className="mt-5 block text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
          How you play
        </label>
        <div className="mt-2 grid gap-2">
          {(
            [
              ["alone", "Play alone"],
              ["together", "Play together on one device"],
              ["challenge", "Challenge spouse"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`min-h-11 rounded-2xl px-4 text-left text-sm font-semibold ring-1 transition ${
                mode === value
                  ? "bg-[color-mix(in_srgb,var(--couples-blush)_18%,white)] text-[var(--couples-midnight)] ring-[var(--couples-blush)]"
                  : "bg-white text-[var(--couples-text)] ring-[var(--couples-border)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error ? <p className={couplesHubPremium.sheetStatusError}>{error}</p> : null}
        <CouplesPrimaryButton className="mt-6" disabled={busy} onClick={() => void startRound()}>
          {busy ? "Starting…" : "Start round"}
        </CouplesPrimaryButton>
        <CouplesSecondaryButton className="mt-3" onClick={onExit}>
          Exit
        </CouplesSecondaryButton>
      </div>
    );
  }

  if (phase === "results" && results) {
    return (
      <div className="min-w-0">
        <div className="rounded-[1.35rem] bg-[var(--couples-midnight)] px-5 py-6 text-center text-[#fff8f4]">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-200/90">Round complete</p>
          <p className="mt-2 font-[family-name:var(--font-couples-display)] text-3xl font-semibold">
            {results.score}/{results.total}
          </p>
          <p className="mt-2 text-sm text-white/80">Keep growing in Scripture together.</p>
        </div>

        {results.incorrect.length > 0 ? (
          <section className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Review missed questions
            </h3>
            <ul className="mt-3 space-y-3">
              {results.incorrect.map((item) => (
                <li
                  key={item.questionId}
                  className="rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]"
                >
                  <p className="text-sm font-medium leading-relaxed text-[var(--couples-text)]">
                    {item.question}
                  </p>
                  <p className="mt-2 text-xs text-[var(--couples-muted)]">You chose: {item.selectedLabel}</p>
                  <p className="mt-1 text-sm font-semibold text-[var(--couples-midnight)]">
                    Correct: {item.correctLabel}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-[var(--couples-blush)]">{item.scriptureRef}</p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--couples-text)]">{item.explanation}</p>
                  <p className="mt-2 text-sm italic leading-relaxed text-[var(--couples-muted)]">
                    {item.takeaway}
                  </p>
                  {canEditQuestions ? (
                    <a
                      className="mt-3 inline-block text-xs font-semibold text-[var(--couples-midnight)] underline"
                      href={`/admin/couples-content?editTrivia=${encodeURIComponent(item.questionId)}`}
                    >
                      Edit in Couples Content
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            Perfect round — every answer was correct.
          </p>
        )}

        <CouplesPrimaryButton className="mt-6" onClick={playAgain}>
          Play again
        </CouplesPrimaryButton>
        <CouplesSecondaryButton
          className="mt-3"
          onClick={() => {
            setMode("challenge");
            playAgain();
          }}
        >
          Challenge spouse
        </CouplesSecondaryButton>
        <CouplesSecondaryButton className="mt-3" onClick={onExit}>
          Done
        </CouplesSecondaryButton>
      </div>
    );
  }

  if (!card) {
    return (
      <div>
        {error ? <p className={couplesHubPremium.sheetStatusError}>{error}</p> : null}
        <p className="text-sm text-[var(--couples-muted)]">{busy ? "Loading…" : "Preparing your round…"}</p>
        <CouplesSecondaryButton className="mt-4" onClick={onExit}>
          Exit
        </CouplesSecondaryButton>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--couples-muted)]">
        <span>
          Question {card.index + 1} of {card.total}
        </span>
        <span>Score {card.score}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--couples-blush)_18%,#f3e6ea)]">
        <div
          className="h-full rounded-full bg-[var(--couples-midnight)] transition-[width] duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold text-[var(--couples-blush)]">
        <span className="rounded-full bg-[color-mix(in_srgb,var(--couples-blush)_12%,white)] px-2.5 py-1">
          {CATEGORY_LABELS[card.category]}
        </span>
        <span className="rounded-full bg-[color-mix(in_srgb,var(--couples-blush)_12%,white)] px-2.5 py-1 capitalize">
          {card.difficulty}
        </span>
      </div>

      <p className="mt-5 text-lg font-medium leading-relaxed text-[var(--couples-text)] [overflow-wrap:anywhere]">
        {card.question}
      </p>

      <div className="mt-5 grid gap-3">
        {card.choices.map((choice, index) => {
          const letter = OPTION_LETTERS[index] ?? String(index + 1);
          const selected = (card.selectedChoiceId ?? pendingChoice) === choice.id;
          const showState = card.answered;
          const isCorrect = showState && choice.id === card.correctChoiceId;
          const isWrong = showState && selected && choice.id !== card.correctChoiceId;
          return (
            <button
              key={choice.id}
              type="button"
              disabled={card.answered || busy}
              onClick={() => void submitAnswer(choice.id)}
              className={`flex min-h-12 w-full min-w-0 items-start gap-3 rounded-2xl px-3.5 py-3 text-left ring-1 transition ${
                isCorrect
                  ? "bg-emerald-50 ring-emerald-600"
                  : isWrong
                    ? "bg-rose-50 ring-rose-500"
                    : selected
                      ? "bg-[color-mix(in_srgb,var(--couples-blush)_14%,white)] ring-[var(--couples-blush)]"
                      : "bg-white ring-[var(--couples-border)] hover:ring-[var(--couples-blush)]"
              }`}
            >
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isCorrect
                    ? "bg-emerald-600 text-white"
                    : isWrong
                      ? "bg-rose-500 text-white"
                      : "bg-[var(--couples-midnight)] text-white"
                }`}
                aria-hidden
              >
                {isCorrect ? "✓" : isWrong ? "✕" : letter}
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium leading-relaxed text-[var(--couples-text)] [overflow-wrap:anywhere]">
                {choice.label}
              </span>
            </button>
          );
        })}
      </div>

      {card.answered ? (
        <div className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]">
          <p className="text-sm font-semibold text-[var(--couples-midnight)]">
            {card.wasCorrect ? "Correct" : "Not quite"}
          </p>
          {card.scriptureRef ? (
            <p className="mt-2 text-xs font-semibold text-[var(--couples-blush)]">
              {card.scriptureRef}
              {card.translation ? ` · ${card.translation}` : ""}
            </p>
          ) : null}
          {card.explanation ? (
            <p className="mt-2 text-sm leading-relaxed text-[var(--couples-text)]">{card.explanation}</p>
          ) : null}
          {card.takeaway ? (
            <p className="mt-2 text-sm italic leading-relaxed text-[var(--couples-muted)]">{card.takeaway}</p>
          ) : null}

          <div className="mt-4 border-t border-[var(--couples-border)] pt-3">
            {!reportOpen ? (
              <button
                type="button"
                className="text-xs font-medium text-[var(--couples-muted)] underline-offset-2 hover:underline"
                onClick={() => {
                  setReportOpen(true);
                  setReportNotice(null);
                }}
              >
                Report question
              </button>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--couples-muted)]">
                  Report question
                </p>
                <select
                  className="min-h-10 w-full rounded-xl border border-[var(--couples-border)] bg-white px-3 text-sm"
                  value={reportReason}
                  onChange={(event) => setReportReason(event.target.value as TriviaReportReason)}
                  aria-label="Report reason"
                >
                  {TRIVIA_REPORT_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {TRIVIA_REPORT_REASON_LABELS[reason]}
                    </option>
                  ))}
                </select>
                <textarea
                  className="min-h-20 w-full rounded-xl border border-[var(--couples-border)] bg-white px-3 py-2 text-sm"
                  value={reportDetails}
                  onChange={(event) => setReportDetails(event.target.value)}
                  placeholder="Optional details"
                  aria-label="Report details"
                />
                <div className="flex flex-wrap gap-2">
                  <CouplesPrimaryButton
                    disabled={busy}
                    onClick={() => void submitReport(card.questionId)}
                  >
                    {busy ? "Sending…" : "Send report"}
                  </CouplesPrimaryButton>
                  <CouplesSecondaryButton onClick={() => setReportOpen(false)}>
                    Cancel
                  </CouplesSecondaryButton>
                </div>
              </div>
            )}
            {reportNotice ? (
              <p className="mt-2 text-xs text-[var(--couples-muted)]">{reportNotice}</p>
            ) : null}
            {canEditQuestions ? (
              <a
                className="mt-3 inline-block text-xs font-semibold text-[var(--couples-midnight)] underline"
                href={`/admin/couples-content?editTrivia=${encodeURIComponent(card.questionId)}`}
              >
                Edit in Couples Content
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {error ? <p className={couplesHubPremium.sheetStatusError}>{error}</p> : null}

      {card.answered ? (
        <CouplesPrimaryButton className="mt-5" disabled={busy} onClick={() => void nextQuestion()}>
          {card.index + 1 >= card.total ? "See results" : "Next question"}
        </CouplesPrimaryButton>
      ) : null}
    </div>
  );
}

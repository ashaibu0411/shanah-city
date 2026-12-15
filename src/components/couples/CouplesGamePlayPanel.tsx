"use client";

import { CouplesPrimaryButton, CouplesSecondaryButton } from "@/components/couples/design-system";
import { GameAnswerOption } from "@/lib/couple-games-ui";
import { roundComplete, type EngineCardView } from "@/lib/couple-game-engine";
import { themeForMechanic } from "@/lib/couple-game-format-meta";

type Props = {
  view: EngineCardView;
  needsSpin: boolean;
  draft: string;
  busy: boolean;
  notice: string | null;
  confirmDate: boolean;
  onDraftChange: (value: string) => void;
  onAct: (body: Record<string, unknown>) => void;
  onConfirmDate: (value: boolean) => void;
  onFavorite: () => void;
  onRefresh: () => void;
};

export function CouplesGamePlayPanel({
  view,
  needsSpin,
  draft,
  busy,
  notice,
  confirmDate,
  onDraftChange,
  onAct,
  onConfirmDate,
  onFavorite,
  onRefresh,
}: Props) {
  const theme = themeForMechanic(view.mechanic);
  const showResults =
    view.revealed ||
    view.mechanic === "wheel" ||
    (view.mechanic === "board" && view.iSubmitted) ||
    (view.mechanic === "challenge" && view.iSubmitted && view.partnerSubmitted);

  return (
    <div className="couples-game-play motion-safe:animate-[couplesFadeIn_280ms_ease-out]">
      <div
        className="mb-4 rounded-[1.25rem] px-4 py-3 ring-1 ring-[var(--couples-border)]"
        style={{ background: theme.soft }}
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: theme.accent }}>
          {theme.label}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--couples-muted)]">
          Round {view.cursor + 1} of {view.total}
          {view.matched === true ? " · You matched" : view.matched === false ? " · Different picks" : ""}
        </p>
      </div>

      {(needsSpin || (view.mechanic === "wheel" && !view.revealed && !view.prompt)) && (
        <div className="mb-5 flex flex-col items-center gap-3 rounded-[1.5rem] bg-[var(--couples-midnight)] px-5 py-8 text-center text-[#fff8f4]">
          <p className="font-[family-name:var(--font-couples-display)] text-2xl font-semibold">Ready to spin</p>
          <p className="text-sm text-white/80">Both phones will show the same result.</p>
          <CouplesPrimaryButton
            className="!bg-[var(--couples-blush)] !text-white"
            disabled={busy}
            onClick={() => onAct({ action: "spin" })}
          >
            Spin
          </CouplesPrimaryButton>
        </div>
      )}

      {view.prompt ? (
        <p className="text-lg font-medium leading-relaxed text-[var(--couples-text)] [overflow-wrap:anywhere]">
          {view.prompt}
        </p>
      ) : null}

      {view.choices.length > 0 && !view.iSubmitted ? (
        <div
          className={`mt-4 grid gap-3 ${
            view.mechanic === "vote" || view.mechanic === "choice-match" ? "sm:grid-cols-2" : ""
          }`}
        >
          {view.choices.map((choice) => (
            <GameAnswerOption
              key={choice.id}
              label={choice.label}
              selected={view.myChoiceId === choice.id}
              disabled={busy}
              onSelect={() => onAct({ action: "submit", choiceId: choice.id })}
            />
          ))}
        </div>
      ) : null}

      {view.board.length > 0 ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {view.board.map((square) => (
            <button
              key={square.id}
              type="button"
              disabled={busy}
              onClick={() => {
                const next = square.mine
                  ? view.board.filter((item) => item.mine && item.id !== square.id).map((item) => item.id)
                  : [...view.board.filter((item) => item.mine).map((item) => item.id), square.id];
                onAct({ action: "submit", squares: next });
              }}
              className={`min-h-12 rounded-2xl px-4 py-3 text-left text-sm ring-1 transition motion-safe:active:scale-[0.99] ${
                square.mine
                  ? "bg-[var(--couples-midnight)] text-[#fff8f4] ring-[var(--couples-midnight)]"
                  : "bg-white text-[var(--couples-text)] ring-[var(--couples-border)]"
              }`}
            >
              <span className="block font-semibold">{square.label}</span>
              {square.partner ? (
                <span className="mt-1 block text-xs opacity-80">Your spouse marked this too</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}

      {(view.mechanic === "private-reveal" || view.mechanic === "blind-plan" || view.mechanic === "challenge") &&
      view.choices.length === 0 &&
      view.board.length === 0 ? (
        <div className="mt-4">
          {view.mechanic === "blind-plan" && !view.revealed && view.prompt.startsWith("A surprise") ? (
            <CouplesPrimaryButton disabled={busy} onClick={() => onAct({ action: "submit", text: "accepted" })}>
              Accept the surprise
            </CouplesPrimaryButton>
          ) : view.mechanic === "challenge" ? (
            <CouplesPrimaryButton
              disabled={busy || view.iSubmitted}
              onClick={() => onAct({ action: "submit", text: "done" })}
            >
              {view.iSubmitted ? "Marked done" : "We did this"}
            </CouplesPrimaryButton>
          ) : (
            <>
              <textarea
                className="min-h-[7rem] w-full rounded-2xl border border-[var(--couples-border)] bg-white px-3 py-3 text-sm text-[var(--couples-text)]"
                value={draft}
                maxLength={2000}
                onChange={(event) => onDraftChange(event.target.value)}
                placeholder="Your private answer…"
                aria-label="Private answer"
              />
              <CouplesPrimaryButton
                className="mt-3"
                disabled={busy || !draft.trim()}
                onClick={() => onAct({ action: "submit", text: draft })}
              >
                Save privately
              </CouplesPrimaryButton>
            </>
          )}
        </div>
      ) : null}

      {view.iSubmitted && !view.revealed && (view.mechanic === "private-reveal" || view.mechanic === "blind-plan") ? (
        <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]">
          <p className="text-sm text-[var(--couples-muted)]">
            {view.partnerSubmitted
              ? "You both answered. Open the answers only if you both agree."
              : "Waiting on your spouse. Their answer stays hidden."}
          </p>
          <CouplesPrimaryButton
            className="mt-3"
            disabled={busy || view.myReveal}
            onClick={() => onAct({ action: "submit", reveal: true })}
          >
            {view.myReveal ? "Waiting on their yes" : "I agree to reveal"}
          </CouplesPrimaryButton>
        </div>
      ) : null}

      {view.iSubmitted && !view.revealed && (view.mechanic === "choice-match" || view.mechanic === "vote") ? (
        <p className="mt-4 text-sm text-[var(--couples-muted)]">
          {view.partnerSubmitted ? "Comparing…" : "Saved. Waiting for your spouse’s choice."}
        </p>
      ) : null}

      {showResults && view.revealed ? (
        <div className="mt-5 space-y-3 motion-safe:animate-[couplesFadeIn_320ms_ease-out]">
          {view.partnerChoiceId ? (
            <p className="text-sm text-[var(--couples-text)]">
              Your spouse chose{" "}
              <span className="font-semibold">
                {view.choices.find((choice) => choice.id === view.partnerChoiceId)?.label ?? "an option"}
              </span>
              .
            </p>
          ) : null}
          {view.partnerText ? (
            <div className="rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--couples-muted)]">Your spouse</p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--couples-text)]">{view.partnerText}</p>
            </div>
          ) : null}
          {view.matched !== undefined ? (
            <p className="text-sm font-medium text-[var(--couples-midnight)]">
              {view.matched
                ? "You picked the same option — enjoy that connection."
                : "You picked different options — that is a conversation, not a penalty."}
            </p>
          ) : null}
          {view.conversationStarter ? (
            <div className="rounded-2xl px-4 py-3" style={{ background: theme.soft }}>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--couples-muted)]">
                Talk about it
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--couples-text)]">{view.conversationStarter}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {view.sessionComplete && roundComplete(view) ? (
        <div className="mt-5 rounded-[1.35rem] bg-[var(--couples-midnight)] px-5 py-6 text-center text-[#fff8f4] motion-safe:animate-[couplesFadeIn_360ms_ease-out]">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-200/90">Round complete</p>
          <p className="mt-2 font-[family-name:var(--font-couples-display)] text-2xl font-semibold">Well done</p>
          <p className="mt-2 text-sm leading-relaxed text-white/85">
            {view.completionEncouragement ?? "Thank you for investing in your marriage tonight."}
          </p>
        </div>
      ) : null}

      {view.canSaveToCalendar ? (
        <div className="mt-5">
          {confirmDate ? (
            <CouplesPrimaryButton disabled={busy} onClick={() => onAct({ action: "calendar", confirm: true })}>
              Confirm and add to the calendar
            </CouplesPrimaryButton>
          ) : (
            <CouplesSecondaryButton disabled={busy} onClick={() => onConfirmDate(true)}>
              Save this plan
            </CouplesSecondaryButton>
          )}
        </div>
      ) : null}
      {notice ? <p className="mt-3 text-sm text-[var(--couples-muted)]">{notice}</p> : null}

      <div className="mt-5 flex flex-wrap gap-2">
        <CouplesSecondaryButton
          disabled={busy || !roundComplete(view) || Boolean(view.sessionComplete)}
          onClick={() => onAct({ action: "advance" })}
        >
          Next
        </CouplesSecondaryButton>
        <CouplesSecondaryButton disabled={busy} onClick={onFavorite}>
          Favorite
        </CouplesSecondaryButton>
        <CouplesSecondaryButton disabled={busy} onClick={onRefresh}>
          Refresh
        </CouplesSecondaryButton>
      </div>
    </div>
  );
}

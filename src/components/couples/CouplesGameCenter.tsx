"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CouplesGameOverlay } from "@/components/couples/CouplesGameOverlay";
import { CouplesPrimaryButton, CouplesSecondaryButton } from "@/components/couples/design-system";
import { GameAnswerOption } from "@/lib/couple-games-ui";
import { roundComplete, type EngineCardView } from "@/lib/couple-game-engine";

type FormatCard = {
  id: string;
  title: string;
  summary: string;
  category: string;
  played: boolean;
  favorite: boolean;
};

type GamesHome = {
  moods: { id: string; label: string }[];
  mood: string | null;
  library: { total: number };
  featured: { id: string; title: string; summary: string } | null;
  formats: FormatCard[];
  favorites: { id: string; title: string }[];
  fresh: { id: string; title: string }[];
  continueSession: { id: string; formatId: string; title: string } | null;
  invitations: { id: string; title: string }[];
  recent: { id: string; title: string; status: string }[];
  daily: { href?: string; title: string; prompt?: string };
};

async function postEngine(body: Record<string, unknown>) {
  const response = await fetch("/api/couples/games/engine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as Record<string, unknown>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function RowButton({ label, detail, onClick }: { label: string; detail?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-[var(--couples-border)]"
    >
      <span>
        <span className="block text-sm font-semibold text-[var(--couples-text)]">{label}</span>
        {detail ? <span className="mt-0.5 block text-xs text-[var(--couples-muted)]">{detail}</span> : null}
      </span>
      <span aria-hidden className="text-[var(--couples-midnight)]">›</span>
    </button>
  );
}

export function CouplesGameCenter({
  locked,
  initialSessionId,
}: {
  locked: boolean;
  initialSessionId?: string | null;
}) {
  const [home, setHome] = useState<GamesHome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<EngineCardView | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [needsSpin, setNeedsSpin] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDate, setConfirmDate] = useState(false);
  const [exhausted, setExhausted] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<{ id: string; title: string }[]>([]);

  const loadHome = useCallback(() => {
    if (locked) return Promise.resolve();
    return fetch("/api/couples/games/engine")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load games.");
        setHome(data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load games."));
  }, [locked]);

  const openSession = useCallback(async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/couples/games/engine?session=${encodeURIComponent(id)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "That game is not available.");
      setSessionId(id);
      setView(data.view ?? null);
      setNeedsSpin(Boolean(data.needsSpin));
      setDraft(data.view?.myText ?? "");
      setConfirmDate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That game is not available.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadHome();
  }, [loadHome]);

  useEffect(() => {
    if (locked || !initialSessionId) return;
    void openSession(initialSessionId);
  }, [locked, initialSessionId, openSession]);

  async function start(formatId: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setNotice(null);
    setExhausted(null);
    try {
      const data = await postEngine({ action: "start", formatId, ...extra });
      if (data.exhausted) {
        setExhausted(formatId);
        setAlternatives(Array.isArray(data.alternatives) ? (data.alternatives as { id: string; title: string }[]) : []);
        return;
      }
      const session = data.session as { id: string };
      setSessionId(session.id);
      setView((data.view as EngineCardView | null) ?? null);
      setNeedsSpin(!(data.view as EngineCardView | null));
      setDraft("");
      await loadHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start.");
    } finally {
      setBusy(false);
    }
  }

  async function act(body: Record<string, unknown>) {
    if (!sessionId) return;
    setBusy(true);
    setError(null);
    try {
      const data = await postEngine({ ...body, sessionId });
      if (data.view) {
        const next = data.view as EngineCardView;
        setView(next);
        setNeedsSpin(false);
        if (next.myText) setDraft(next.myText);
      }
      if (data.saved) setNotice("Added to your calendar.");
      await loadHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const moodFormats = home?.mood ? home.formats.filter((format) => format.category === home.mood) : [];
  const recommended = moodFormats.find((format) => !format.played) ?? home?.featured ?? null;

  return (
    <div className="mb-8">
      <p className="text-sm leading-relaxed text-[var(--couples-muted)]">
        Play on your own phones. Answers stay between the two of you until you both agree to look.
        {home ? ` ${home.library.total} published prompts so far.` : ""}
      </p>
      {error ? <p className="mt-3 text-sm text-[var(--couples-midnight)]">{error}</p> : null}

      {home?.daily ? (
        <Section title="Daily Love Challenge">
          <Link
            href={home.daily.href ?? "/couples/marriage/daily"}
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-[var(--couples-border)]"
          >
            <span>
              <span className="block text-sm font-semibold text-[var(--couples-text)]">{home.daily.title}</span>
              {home.daily.prompt ? <span className="mt-0.5 block text-xs text-[var(--couples-muted)]">{home.daily.prompt}</span> : null}
            </span>
            <span aria-hidden className="text-[var(--couples-midnight)]">›</span>
          </Link>
        </Section>
      ) : null}

      {home?.featured ? (
        <Section title="Featured">
          <RowButton
            label={home.featured.title}
            detail={home.featured.summary}
            onClick={() => void start(home.featured!.id)}
          />
        </Section>
      ) : null}

      {home?.continueSession ? (
        <Section title="Continue">
          <RowButton
            label={home.continueSession.title}
            detail="Pick up where you left off."
            onClick={() => void openSession(home.continueSession!.id)}
          />
        </Section>
      ) : null}

      {home && home.invitations.length > 0 ? (
        <Section title="Waiting on you">
          <div className="space-y-2">
            {home.invitations.map((invite) => (
              <div key={invite.id} className="rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]">
                <p className="text-sm font-semibold text-[var(--couples-text)]">{invite.title}</p>
                <div className="mt-3 flex gap-2">
                  <CouplesPrimaryButton
                    disabled={busy}
                    onClick={() =>
                      void postEngine({ action: "accept", sessionId: invite.id })
                        .then(() => openSession(invite.id))
                        .catch((err) => setError(err instanceof Error ? err.message : "Could not accept."))
                    }
                  >
                    Accept
                  </CouplesPrimaryButton>
                  <CouplesSecondaryButton
                    disabled={busy}
                    onClick={() => void postEngine({ action: "decline", sessionId: invite.id }).then(() => loadHome())}
                  >
                    Decline
                  </CouplesSecondaryButton>
                </div>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {home && home.recent.length > 0 ? (
        <Section title="Recently played">
          <div className="space-y-2">
            {home.recent.map((item) => (
              <RowButton key={item.id} label={item.title} detail={item.status} onClick={() => void openSession(item.id)} />
            ))}
          </div>
        </Section>
      ) : null}

      {home && home.fresh.filter((item) => item.id !== home.featured?.id).length > 0 ? (
        <Section title="New games">
          <div className="space-y-2">
            {home.fresh.filter((item) => item.id !== home.featured?.id).slice(0, 4).map((item) => (
              <RowButton key={item.id} label={item.title} onClick={() => void start(item.id)} />
            ))}
          </div>
        </Section>
      ) : null}

      {home && home.favorites.length > 0 ? (
        <Section title="Favorites">
          <div className="space-y-2">
            {home.favorites.map((item) => (
              <RowButton key={item.id} label={item.title} onClick={() => void start(item.id)} />
            ))}
          </div>
        </Section>
      ) : null}

      {recommended && recommended.id !== home?.featured?.id ? (
        <Section title="Recommended">
          <RowButton
            label={recommended.title}
            detail={"summary" in recommended ? recommended.summary : undefined}
            onClick={() => void start(recommended.id)}
          />
        </Section>
      ) : null}

      <Section title={home?.mood ? "For this mood" : "Choose a mood"}>
        <div className="flex flex-wrap gap-2">
          {(home?.moods ?? []).map((mood) => (
            <button
              key={mood.id}
              type="button"
              disabled={busy}
              onClick={() => void postEngine({ action: "mood", mood: mood.id }).then((data) => setHome(data as unknown as GamesHome))}
              className={`min-h-11 rounded-full px-3 text-sm ${
                home?.mood === mood.id
                  ? "bg-[var(--couples-midnight)] text-[#fff8f4]"
                  : "bg-white text-[var(--couples-text)] ring-1 ring-[var(--couples-border)]"
              }`}
            >
              {mood.label}
            </button>
          ))}
        </div>
        {home?.mood ? (
          <div className="mt-3 space-y-2">
            {moodFormats.map((format) => (
              <RowButton key={format.id} label={format.title} detail={format.summary} onClick={() => void start(format.id)} />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--couples-muted)]">Pick a mood when you want the list to follow it.</p>
        )}
      </Section>

      {exhausted ? (
        <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]">
          <p className="text-sm text-[var(--couples-text)]">You have seen the published prompts in this game.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CouplesSecondaryButton disabled={busy} onClick={() => void start(exhausted, { replay: true })}>
              Replay them
            </CouplesSecondaryButton>
            <CouplesSecondaryButton disabled={busy} onClick={() => setExhausted(null)}>
              Choose another
            </CouplesSecondaryButton>
            {alternatives.map((format) => (
              <CouplesSecondaryButton key={format.id} disabled={busy} onClick={() => void start(format.id)}>
                {format.title}
              </CouplesSecondaryButton>
            ))}
          </div>
        </div>
      ) : null}

      <CouplesGameOverlay
        open={Boolean(sessionId)}
        title={view?.title ?? "Couples game"}
        progress={view ? { current: view.cursor + 1, total: view.total } : undefined}
        onClose={() => {
          setSessionId(null);
          setView(null);
          setNeedsSpin(false);
        }}
      >
        {needsSpin || view?.mechanic === "wheel" && !view.revealed ? (
          <CouplesPrimaryButton disabled={busy} onClick={() => void act({ action: "spin" })}>
            Spin
          </CouplesPrimaryButton>
        ) : null}

        {view ? (
          <div>
            <p className="text-lg font-medium leading-relaxed text-[var(--couples-text)]">{view.prompt}</p>
            {view.choices.length > 0 && !view.iSubmitted ? (
              <div className="mt-4 grid gap-3">
                {view.choices.map((choice) => (
                  <GameAnswerOption
                    key={choice.id}
                    label={choice.label}
                    selected={view.myChoiceId === choice.id}
                    disabled={busy}
                    onSelect={() => void act({ action: "submit", choiceId: choice.id })}
                  />
                ))}
              </div>
            ) : null}

            {view.board.length > 0 ? (
              <div className="mt-4 grid gap-2">
                {view.board.map((square) => (
                  <button
                    key={square.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const next = square.mine
                        ? view.board.filter((item) => item.mine && item.id !== square.id).map((item) => item.id)
                        : [...view.board.filter((item) => item.mine).map((item) => item.id), square.id];
                      void act({ action: "submit", squares: next });
                    }}
                    className="min-h-11 rounded-2xl bg-white px-4 py-3 text-left text-sm text-[var(--couples-text)] ring-1 ring-[var(--couples-border)]"
                  >
                    {square.mine ? "Marked · " : ""}
                    {square.label}
                    {square.partner ? " · your spouse marked this too" : ""}
                  </button>
                ))}
              </div>
            ) : null}

            {(view.mechanic === "private-reveal" || view.mechanic === "blind-plan" || view.mechanic === "challenge") &&
            view.choices.length === 0 &&
            view.board.length === 0 ? (
              <div className="mt-4">
                {view.mechanic === "blind-plan" && view.hostUserId !== undefined && !view.revealed && view.prompt.startsWith("A surprise") ? (
                  <CouplesPrimaryButton disabled={busy} onClick={() => void act({ action: "submit", text: "accepted" })}>
                    Accept the surprise
                  </CouplesPrimaryButton>
                ) : view.mechanic === "challenge" ? (
                  <CouplesPrimaryButton disabled={busy || view.iSubmitted} onClick={() => void act({ action: "submit", text: "done" })}>
                    {view.iSubmitted ? "Marked done" : "We did this"}
                  </CouplesPrimaryButton>
                ) : (
                  <>
                    <textarea
                      className="min-h-[7rem] w-full rounded-2xl border border-[var(--couples-border)] bg-white px-3 py-3 text-sm text-[var(--couples-text)]"
                      value={draft}
                      maxLength={2000}
                      onChange={(event) => setDraft(event.target.value)}
                    />
                    <CouplesPrimaryButton
                      className="mt-3"
                      disabled={busy || !draft.trim()}
                      onClick={() => void act({ action: "submit", text: draft })}
                    >
                      Save privately
                    </CouplesPrimaryButton>
                  </>
                )}
              </div>
            ) : null}

            {view.iSubmitted && !view.revealed && (view.mechanic === "private-reveal" || view.mechanic === "blind-plan") ? (
              <div className="mt-4">
                <p className="text-sm text-[var(--couples-muted)]">
                  {view.partnerSubmitted
                    ? "You both answered. Open the answers only if you both agree."
                    : "Waiting on your spouse. Their answer stays hidden."}
                </p>
                <CouplesPrimaryButton
                  className="mt-3"
                  disabled={busy || view.myReveal}
                  onClick={() => void act({ action: "submit", reveal: true })}
                >
                  {view.myReveal ? "Waiting on their yes" : "I agree to reveal"}
                </CouplesPrimaryButton>
              </div>
            ) : null}

            {view.revealed && view.partnerChoiceId ? (
              <p className="mt-4 text-sm text-[var(--couples-text)]">
                Your spouse chose {view.choices.find((choice) => choice.id === view.partnerChoiceId)?.label ?? "an option"}.
              </p>
            ) : null}
            {view.revealed && view.partnerText ? (
              <div className="mt-4 rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--couples-muted)]">Your spouse</p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--couples-text)]">{view.partnerText}</p>
              </div>
            ) : null}
            {view.revealed && view.matched !== undefined ? (
              <p className="mt-4 text-sm text-[var(--couples-text)]">
                {view.matched ? "You picked the same option." : "You picked different options."}
              </p>
            ) : null}

            {view.canSaveToCalendar ? (
              <div className="mt-5">
                {confirmDate ? (
                  <CouplesPrimaryButton disabled={busy} onClick={() => void act({ action: "calendar", confirm: true })}>
                    Confirm and add to the calendar
                  </CouplesPrimaryButton>
                ) : (
                  <CouplesSecondaryButton disabled={busy} onClick={() => setConfirmDate(true)}>
                    Save this plan
                  </CouplesSecondaryButton>
                )}
              </div>
            ) : null}
            {notice ? <p className="mt-3 text-sm text-[var(--couples-muted)]">{notice}</p> : null}

            <div className="mt-5 flex flex-wrap gap-2">
              <CouplesSecondaryButton disabled={busy || !view || !roundComplete(view)} onClick={() => void act({ action: "advance" })}>
                Next
              </CouplesSecondaryButton>
              <CouplesSecondaryButton disabled={busy} onClick={() => void postEngine({ action: "favorite", formatId: view.formatId })}>
                Favorite
              </CouplesSecondaryButton>
              <CouplesSecondaryButton disabled={busy} onClick={() => void openSession(sessionId!)}>
                Refresh
              </CouplesSecondaryButton>
            </div>
          </div>
        ) : null}
      </CouplesGameOverlay>
    </div>
  );
}

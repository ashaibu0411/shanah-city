"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CouplesGameOverlay } from "@/components/couples/CouplesGameOverlay";
import { CouplesGamePlayPanel } from "@/components/couples/CouplesGamePlayPanel";
import { CouplesPrimaryButton, CouplesSecondaryButton } from "@/components/couples/design-system";
import { formatById } from "@/lib/couple-game-catalog";
import { type EngineCardView } from "@/lib/couple-game-engine";
import {
  displayTitleForFormat,
  playMetaForFormat,
  themeForMechanic,
  type GamePlayMode,
} from "@/lib/couple-game-format-meta";

type FormatCard = {
  id: string;
  title: string;
  summary: string;
  category: string;
  mechanic?: string;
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
  recent: { id: string; formatId: string; title: string; status: string }[];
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

function FormatRow({
  formatId,
  label,
  detail,
  onClick,
}: {
  formatId: string;
  label: string;
  detail?: string;
  onClick: () => void;
}) {
  const format = formatById(formatId);
  const theme = themeForMechanic(format?.mechanic ?? "private-reveal");
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-white px-3 py-3 text-left ring-1 ring-[var(--couples-border)] transition motion-safe:active:scale-[0.99]"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[10px] font-bold uppercase tracking-wide text-white"
        style={{ background: theme.accent }}
        aria-hidden
      >
        {(format?.mechanic ?? "play").slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[var(--couples-text)]">{label}</span>
        {detail ? <span className="mt-0.5 block text-xs text-[var(--couples-muted)]">{detail}</span> : null}
      </span>
      <span aria-hidden className="text-[var(--couples-midnight)]">
        ›
      </span>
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
  const [prepFormatId, setPrepFormatId] = useState<string | null>(null);
  const [playMode, setPlayMode] = useState<GamePlayMode>("linked");

  const prepFormat = prepFormatId ? formatById(prepFormatId) : null;
  const prepMeta = playMetaForFormat(prepFormat);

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
    setPrepFormatId(null);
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
    setPrepFormatId(null);
    try {
      const data = await postEngine({ action: "start", formatId, ...extra });
      if (data.exhausted) {
        setExhausted(formatId);
        setAlternatives(
          Array.isArray(data.alternatives) ? (data.alternatives as { id: string; title: string }[]) : [],
        );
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

  async function beginPrepared() {
    if (!prepFormatId) return;
    const invite = playMode === "invite";
    await start(prepFormatId, { invite });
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

  const allFormats = useMemo(() => home?.formats ?? [], [home]);

  return (
    <div className="mb-8">
      <p className="text-sm leading-relaxed text-[var(--couples-muted)]">
        Nineteen live games with distinct play styles. Answers stay between the two of you until you both agree to look.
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
              {home.daily.prompt ? (
                <span className="mt-0.5 block text-xs text-[var(--couples-muted)]">{home.daily.prompt}</span>
              ) : null}
            </span>
            <span aria-hidden className="text-[var(--couples-midnight)]">
              ›
            </span>
          </Link>
        </Section>
      ) : null}

      {home?.featured ? (
        <Section title="Featured">
          <FormatRow
            formatId={home.featured.id}
            label={home.featured.title}
            detail={home.featured.summary}
            onClick={() => setPrepFormatId(home.featured!.id)}
          />
        </Section>
      ) : null}

      {home?.continueSession ? (
        <Section title="Continue">
          <FormatRow
            formatId={home.continueSession.formatId}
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
              <FormatRow
                key={item.id}
                formatId={item.formatId}
                label={item.title}
                detail={item.status}
                onClick={() => void openSession(item.id)}
              />
            ))}
          </div>
        </Section>
      ) : null}

      {home && home.fresh.filter((item) => item.id !== home.featured?.id).length > 0 ? (
        <Section title="New games">
          <div className="space-y-2">
            {home.fresh
              .filter((item) => item.id !== home.featured?.id)
              .slice(0, 4)
              .map((item) => (
                <FormatRow key={item.id} formatId={item.id} label={item.title} onClick={() => setPrepFormatId(item.id)} />
              ))}
          </div>
        </Section>
      ) : null}

      {home && home.favorites.length > 0 ? (
        <Section title="Favorites">
          <div className="space-y-2">
            {home.favorites.map((item) => (
              <FormatRow key={item.id} formatId={item.id} label={item.title} onClick={() => setPrepFormatId(item.id)} />
            ))}
          </div>
        </Section>
      ) : null}

      {recommended && recommended.id !== home?.featured?.id ? (
        <Section title="Recommended">
          <FormatRow
            formatId={recommended.id}
            label={recommended.title}
            detail={"summary" in recommended ? recommended.summary : undefined}
            onClick={() => setPrepFormatId(recommended.id)}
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
              onClick={() =>
                void postEngine({ action: "mood", mood: mood.id }).then((data) =>
                  setHome(data as unknown as GamesHome),
                )
              }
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
              <FormatRow
                key={format.id}
                formatId={format.id}
                label={format.title}
                detail={format.summary}
                onClick={() => setPrepFormatId(format.id)}
              />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--couples-muted)]">Pick a mood when you want the list to follow it.</p>
        )}
      </Section>

      <Section title="All games">
        <div className="space-y-2">
          {allFormats.map((format) => (
            <FormatRow
              key={format.id}
              formatId={format.id}
              label={format.title}
              detail={format.summary}
              onClick={() => setPrepFormatId(format.id)}
            />
          ))}
        </div>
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
              <CouplesSecondaryButton key={format.id} disabled={busy} onClick={() => setPrepFormatId(format.id)}>
                {format.title}
              </CouplesSecondaryButton>
            ))}
          </div>
        </div>
      ) : null}

      <CouplesGameOverlay
        open={Boolean(prepFormatId) && !sessionId}
        title={displayTitleForFormat(prepFormat)}
        subtitle="How to play"
        onClose={() => setPrepFormatId(null)}
      >
        {prepFormat ? (
          <div className="motion-safe:animate-[couplesFadeIn_280ms_ease-out]">
            <p className="text-sm leading-relaxed text-[var(--couples-muted)]">{prepFormat.summary}</p>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[var(--couples-text)]">
              {prepMeta.instructions.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
            <p className="mt-4 text-sm leading-relaxed text-[var(--couples-muted)]">{prepMeta.togetherHint}</p>

            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              How you will play
            </p>
            <div className="mt-2 grid gap-2">
              {(
                [
                  ["linked", "Both of us on our phones"],
                  ["together", "Together on this device (take turns signed in)"],
                  ["invite", "Invite spouse first"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPlayMode(value)}
                  className={`min-h-11 rounded-2xl px-4 text-left text-sm font-semibold ring-1 transition ${
                    playMode === value
                      ? "bg-[color-mix(in_srgb,var(--couples-blush)_16%,white)] text-[var(--couples-midnight)] ring-[var(--couples-blush)]"
                      : "bg-white text-[var(--couples-text)] ring-[var(--couples-border)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <CouplesPrimaryButton className="mt-6" disabled={busy} onClick={() => void beginPrepared()}>
              {busy ? "Starting…" : "Start game"}
            </CouplesPrimaryButton>
            <CouplesSecondaryButton className="mt-3" onClick={() => setPrepFormatId(null)}>
              Back
            </CouplesSecondaryButton>
          </div>
        ) : null}
      </CouplesGameOverlay>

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
        {view ? (
          <CouplesGamePlayPanel
            view={view}
            needsSpin={needsSpin}
            draft={draft}
            busy={busy}
            notice={notice}
            confirmDate={confirmDate}
            onDraftChange={setDraft}
            onAct={(body) => void act(body)}
            onConfirmDate={setConfirmDate}
            onFavorite={() => void postEngine({ action: "favorite", formatId: view.formatId })}
            onRefresh={() => void openSession(sessionId!)}
          />
        ) : needsSpin ? (
          <CouplesPrimaryButton disabled={busy} onClick={() => void act({ action: "spin" })}>
            Spin
          </CouplesPrimaryButton>
        ) : null}
      </CouplesGameOverlay>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DevotionScriptureProvider } from "@/components/devotions/DevotionScriptureContext";
import { ScriptureAwareRichText } from "@/components/devotions/ScriptureAwareRichText";
import {
  EMPTY_UPPER_ROOM_CONTROL,
  denverClockLabel,
  formatCountdown,
  resolveUpperRoom,
  type UpperRoomControlState,
  type UpperRoomSession,
} from "@/lib/upper-room/schedule";

type PublicState = {
  serverNow: string;
  phase: "before" | "live" | "archived";
  archived: boolean;
  start: string;
  endsAt: string;
  live: { hour: number; segment: "prayer" | "worship"; theme: string; nextAt: string; nextLabel: string } | null;
  windows: { hour: number; prayerStart: string; worshipStart: string; end: string }[];
  leaders: Record<string, { prayer: string; worship: string }>;
  closing: UpperRoomSession;
  shiftMinutes: number;
};

const READ_KEY = "upper-room-reading-hour";

export function UpperRoomGuide() {
  const [remote, setRemote] = useState<PublicState | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [chosenHour, setChosenHour] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = Number(window.sessionStorage.getItem(READ_KEY));
    if (stored >= 1 && stored <= 7) setChosenHour(stored);
    setReady(true);
  }, []);

  useEffect(() => {
    let stopped = false;
    async function load() {
      try {
        const response = await fetch("/api/upper-room", { cache: "no-store" });
        if (!response.ok) return;
        const body = (await response.json()) as PublicState;
        if (!stopped) {
          setRemote(body);
          setNow(new Date(body.serverNow));
        }
      } catch {
        /* The printed schedule still works without the live override. */
      }
    }
    void load();
    const poll = window.setInterval(() => void load(), 15000);
    const tick = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      stopped = true;
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, []);

  const control = useMemo<UpperRoomControlState>(() => {
    if (!remote) return EMPTY_UPPER_ROOM_CONTROL;
    return {
      ...EMPTY_UPPER_ROOM_CONTROL,
      leaders: remote.leaders ?? {},
      shiftMinutes: remote.shiftMinutes ?? 0,
      meetingEndsAt: remote.endsAt,
      archivedAt: remote.archived ? remote.serverNow : null,
      closing: remote.closing
        ? { title: remote.closing.title, focus: remote.closing.focus, scriptures: remote.closing.scriptures, points: remote.closing.points }
        : null,
    };
  }, [remote]);

  const view = remote
    ? {
        phase: remote.phase,
        live: remote.live,
        windows: remote.windows,
        sessions: resolveUpperRoom(now, control).sessions,
        start: remote.start,
        archived: remote.archived,
      }
    : resolveUpperRoom(now, control);

  const liveHour = view.live?.hour ?? null;
  const hour = chosenHour ?? liveHour ?? 1;
  const session = view.sessions[hour - 1];
  const leaders = control.leaders[String(hour)];
  const showingLive = liveHour === hour;
  const worshiping = view.live?.segment === "worship";

  function choose(next: number) {
    setChosenHour(next);
    window.sessionStorage.setItem(READ_KEY, String(next));
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  const devotion = useMemo(
    () => ({
      scriptureTranslation: "KJV",
      reference: "",
      verse: "",
      content: view.sessions.flatMap((item) => item.scriptures).join("\n"),
      prayer: "",
    }),
    [view.sessions],
  );

  const countdownTarget = view.phase === "before" ? view.start : view.live?.nextAt ?? null;
  const countdownLabel = view.phase === "before" ? "Prayer begins in" : view.live ? `${view.live.nextLabel} in` : "";

  return (
    <DevotionScriptureProvider devotion={devotion}>
      <main className="reading-page reading-prose pb-8 pt-3 text-night-900 dark:text-sand-50">
        <Link href="/fasting-prayer-2027/day/12" className="text-sm font-semibold underline">
          Day 12 fasting guide
        </Link>
        <header className="mt-3 rounded-2xl bg-[#10264a] px-4 py-5 text-white sm:px-6">
          <p className="text-sm font-semibold text-[#e7c98a]">Fasting and Praying into 2027</p>
          <h1 className="mt-2 font-display text-3xl leading-tight text-white">Upper Room prayer chain</h1>
          <p className="mt-2 text-sm text-[#f4efe4]">Friday, December 11, 6:00 PM to Saturday, December 12, 1:00 AM Denver time</p>
          {view.phase === "live" && view.live ? (
            <div className="mt-4 rounded-xl bg-white/10 p-3">
              <p className="text-sm text-[#e7c98a]">{view.live.segment === "worship" ? "Worship session" : "Prayer session"}</p>
              <p className="mt-1 text-lg font-semibold text-white">Hour {view.live.hour} · {view.live.theme}</p>
              {countdownTarget ? <p className="mt-2 text-sm text-[#f4efe4]">{countdownLabel} {formatCountdown(countdownTarget, now)}</p> : null}
            </div>
          ) : null}
          {view.phase === "before" && countdownTarget ? (
            <p className="mt-4 text-lg font-semibold text-white">Begins in {formatCountdown(countdownTarget, now)}</p>
          ) : null}
          {view.phase === "archived" ? <p className="mt-4 text-sm text-[#f4efe4]">This prayer chain is complete. The guide remains here for reading.</p> : null}
        </header>

        {worshiping ? (
          <p className="mt-3 rounded-xl border border-[#c9a66b] bg-[#fbf7ef] px-4 py-3 text-center text-lg font-semibold tracking-wide text-[#10264a] dark:bg-[#2a2114] dark:text-[#f2d498]">
            WORSHIP SESSION
          </p>
        ) : null}

        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Prayer sessions">
          {view.sessions.map((item) => {
            const selected = item.hour === hour;
            const live = item.hour === liveHour;
            return (
              <button
                key={item.hour}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${selected ? "bg-[#10264a] text-white" : "bg-white text-[#10264a] ring-1 ring-[#10264a]/20 dark:bg-night-900 dark:text-sand-50"}`}
                onClick={() => choose(item.hour)}
              >
                Hour {item.hour}{live ? " · live" : ""}
              </button>
            );
          })}
        </div>

        {view.live ? (
          <p className="mt-3 text-sm text-night-600 dark:text-sand-200">Hour {view.live.hour} of 7 · {view.live.segment === "prayer" ? "Prayer, about 40 minutes" : "Worship, about 20 minutes"}</p>
        ) : (
          <p className="mt-3 text-sm text-night-600 dark:text-sand-200">Seven hours. Each hour is about 40 minutes of prayer and 20 minutes of worship.</p>
        )}

        {ready && chosenHour && liveHour && chosenHour !== liveHour ? (
          <button type="button" className="mt-3 min-h-11 text-sm font-semibold underline" onClick={() => { setChosenHour(null); window.sessionStorage.removeItem(READ_KEY); }}>
            Return to the live session
          </button>
        ) : null}

        <article className="mt-4 rounded-2xl bg-white p-4 dark:bg-night-900" aria-live="off">
          {!session.original ? (
            <p className="text-sm font-semibold text-[#8a6232]">Closing session added for the seventh hour. It is separate from the original six sessions and can be edited by the Senior Pastor.</p>
          ) : null}
          <h2 className="mt-2 font-display text-2xl leading-tight">{session.title}</h2>
          {leaders?.prayer || leaders?.worship ? (
            <p className="mt-2 text-sm text-night-600 dark:text-sand-200">
              {leaders.prayer ? `Prayer leader ${leaders.prayer}` : ""}
              {leaders.prayer && leaders.worship ? ". " : ""}
              {leaders.worship ? `Worship leader ${leaders.worship}` : ""}
            </p>
          ) : null}
          <h3 className="mt-5 text-lg">Focus</h3>
          <p className="mt-2 leading-relaxed">{session.focus}</p>
          <h3 className="mt-5 text-lg">Scriptures</h3>
          <ul className="mt-2 space-y-2">
            {session.scriptures.map((reference) => (
              <li key={reference}>
                <ScriptureAwareRichText text={reference} />
              </li>
            ))}
          </ul>
          {showingLive && worshiping ? (
            <p className="mt-5 text-sm text-night-600 dark:text-sand-200">The prayer points stay available while the room is in worship.</p>
          ) : null}
          <h3 className="mt-5 text-lg">Prayer points</h3>
          <ol className="mt-2 list-decimal space-y-3 pl-5 leading-relaxed">
            {session.points.map((point) => (
              <li key={point} className="pl-1">
                <ScriptureAwareRichText text={point} />
              </li>
            ))}
          </ol>
        </article>

        <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Session pages">
          <button type="button" className="min-h-11 rounded-xl border border-[#10264a]/20 px-4 py-3 text-sm font-semibold disabled:opacity-40" disabled={hour === 1} onClick={() => choose(hour - 1)}>
            Previous session
          </button>
          <button type="button" className="min-h-11 rounded-xl bg-[#10264a] px-4 py-3 text-sm font-semibold text-white disabled:opacity-40" disabled={hour === 7} onClick={() => choose(hour + 1)}>
            Next session
          </button>
        </nav>

        <section className="mt-6">
          <h2 className="font-display text-2xl">Full schedule</h2>
          <ol className="mt-3 space-y-3">
            {view.windows.map((item) => (
              <li key={item.hour} className="rounded-xl bg-white p-3 dark:bg-night-900">
                <p className="font-semibold">Hour {item.hour}. {view.sessions[item.hour - 1]?.title.replace(/^HOUR \d+:\s*/, "")}</p>
                <p className="mt-1 text-sm text-night-600 dark:text-sand-200">Prayer {denverClockLabel(item.prayerStart)}–{denverClockLabel(item.worshipStart)}. Worship {denverClockLabel(item.worshipStart)}–{denverClockLabel(item.end)}.</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </DevotionScriptureProvider>
  );
}

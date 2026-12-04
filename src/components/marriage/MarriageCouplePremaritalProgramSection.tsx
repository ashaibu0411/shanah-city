"use client";

import Link from "next/link";
import { useState } from "react";
import { MarriageScriptureText } from "@/components/marriage/MarriageScriptureText";
import type { MarriageCouplePremaritalProgramView } from "@/lib/marriage-counseling-types";
import { MarriageHomeworkTimingLines } from "@/components/marriage/MarriageHomeworkTimingLines";
import { marriagePremium } from "@/components/marriage/marriage-counseling-premium";
import { formatMarriageSessionScheduledAt } from "@/lib/marriage-session-scheduling";

type Props = {
  program: MarriageCouplePremaritalProgramView;
};

function statusLabel(status: string) {
  return status.replace(/_/g, " ");
}

export function MarriageCouplePremaritalProgramSection({ program }: Props) {
  const [selectedKey, setSelectedKey] = useState(
    program.currentCourseworkSessionKey ?? program.sessions[0]?.sessionKey ?? "",
  );
  const current =
    program.sessions.find((s) => s.sessionKey === selectedKey) ??
    program.sessions.find((s) => s.sessionKey === program.currentCourseworkSessionKey) ??
    program.sessions[program.sessions.length - 1];

  if (!current) return null;

  const sessionIndex = program.sessions.findIndex((session) => session.sessionKey === current.sessionKey);
  const previousSession = sessionIndex > 0 ? program.sessions[sessionIndex - 1] : null;
  const nextSession =
    sessionIndex >= 0 && sessionIndex < program.sessions.length - 1
      ? program.sessions[sessionIndex + 1]
      : null;

  return (
    <section className="reading-section mt-6" aria-labelledby="premarital-program-heading">
      <h2 id="premarital-program-heading" className="text-base font-semibold">
        Session learning plan
      </h2>
      <p className={`${marriagePremium.cardMuted} mt-1`}>
        Your coursework submitted for {program.courseworkSubmittedCount}/{program.sessionsTotal} sessions.
        You can complete lessons independently; counselor-led meetings are tracked separately.
        {program.paused ? " Counselor-guided appointments are paused." : ""}
      </p>

      <div className="reading-section mt-4">
        <label htmlFor="couple-session-select" className="text-sm font-semibold text-clay-800 dark:text-clay-200">
          Session {current.order} of {program.sessions.length}
        </label>
        <select
          id="couple-session-select"
          className="mt-2 w-full rounded-xl border border-night-900/15 bg-white px-3 text-base text-night-900 dark:border-white/15 dark:bg-[var(--color-bg-muted)] dark:text-sand-100"
          value={current.sessionKey}
          onChange={(event) => setSelectedKey(event.target.value)}
        >
          {program.sessions.map((session) => (
            <option key={session.sessionKey} value={session.sessionKey}>
              {session.order}. {session.title} — {statusLabel(session.courseworkStatus)}
            </option>
          ))}
        </select>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            className="min-h-[44px] rounded-xl border border-night-900/15 bg-white px-3 text-sm font-semibold disabled:opacity-40 dark:border-white/15 dark:bg-white/10"
            disabled={!previousSession}
            onClick={() => previousSession && setSelectedKey(previousSession.sessionKey)}
          >
            Previous
          </button>
          <button
            type="button"
            className="min-h-[44px] rounded-xl border border-night-900/15 bg-white px-3 text-sm font-semibold disabled:opacity-40 dark:border-white/15 dark:bg-white/10"
            disabled={!nextSession}
            onClick={() => nextSession && setSelectedKey(nextSession.sessionKey)}
          >
            Next
          </button>
        </div>
        <p className="mt-3 font-semibold">
          Session {current.order}: {current.title}
        </p>
        <p className={`${marriagePremium.cardMuted} mt-1`}>
          <MarriageScriptureText text={current.purpose} />
        </p>
        <p className="mt-2 text-xs capitalize text-night-600 dark:text-sand-400">
          Your coursework: {current.courseworkStatus === "waiting_partner" ? "submitted · awaiting partner" : statusLabel(current.courseworkStatus)}
        </p>
        {current.status !== "not_started" ? (
          <p className="mt-1 text-xs text-night-600 dark:text-sand-400">
            Counselor-led session: {statusLabel(current.status)}
          </p>
        ) : null}
 
      </div>

      <div className="mt-4">
        <p className="text-sm font-semibold">Assessments for this session</p>
        <ul className="mt-2 space-y-2">
          {current.linkedModules.map((mod) => (
            <li key={mod.moduleId} className={marriagePremium.moduleRow}>
              <Link href={`/marriage/module/${mod.moduleId}`} className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">
                  {mod.title}
                  {!mod.recommendedForSession ? " (optional)" : ""}
                </span>
                <span className="block text-xs text-night-500 dark:text-sand-400">
                  You: {statusLabel(mod.myStatus)}
                  {mod.partnerStatus !== "unknown"
                    ? ` · Partner: ${statusLabel(mod.partnerStatus)}`
                    : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {program.allReleasedHomework.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-semibold">Homework between sessions</p>
          <p className={`${marriagePremium.cardMuted} mt-1 text-xs`}>
            Only assignments your counselor released appear here. Individual answers stay private.
          </p>
          <ul className="mt-2 space-y-3 text-sm">
            {program.allReleasedHomework.map((hw) => (
              <li key={hw.homeworkId} className={marriagePremium.moduleRow}>
                <Link href={`/marriage/homework/${hw.homeworkId}`} className="min-w-0 flex-1">
                  <span className="block font-semibold">{hw.title}</span>
                  <MarriageHomeworkTimingLines
                    className="mt-1"
                    assignedAfterLabel={hw.assignedAfterLabel}
                    preparingForLabel={hw.preparingForLabel}
                    postProgramNote={hw.postProgramNote}
                    estimatedMinutes={hw.estimatedMinutes}
                    dueAt={hw.dueAt ?? undefined}
                    formatDue={(due) => formatMarriageSessionScheduledAt(due)}
                  />
                  <span className="mt-1 block text-xs capitalize text-night-500 dark:text-sand-400">
                    {statusLabel(hw.status)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Link href="/marriage/homework" className={`${marriagePremium.secondaryCta} mt-4 inline-block`}>
        View all homework
      </Link>
    </section>
  );
}

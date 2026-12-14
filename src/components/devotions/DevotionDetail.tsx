"use client";

import { useState } from "react";
import Link from "next/link";
import { MobilePremiumFrame } from "@/components/app/MobilePremiumFrame";
import { useAppShell } from "@/components/app/AppShellContext";
import { DevotionCoverArt } from "@/components/devotions/DevotionCoverArt";
import type { Devotion } from "@/lib/types";
import { Button } from "@/components/ui";
import { DevotionBody } from "@/components/devotions/DevotionBody";
import { DevotionReadingTools } from "@/components/devotions/DevotionReading";
import { DevotionScriptureProvider } from "@/components/devotions/DevotionScriptureContext";
import { DevotionListenPlayer } from "@/components/devotions/DevotionListenPlayer";
import { DevotionPromoCard } from "@/components/devotions/DevotionPromoCard";
import { DevotionReactions } from "@/components/devotions/DevotionReactions";

type DevotionMode = "read" | "listen";

function ModeToggle({
  mode,
  onChange,
}: {
  mode: DevotionMode;
  onChange: (mode: DevotionMode) => void;
}) {
  return (
    <div className="inline-flex rounded-full bg-sand-100 p-1 ring-1 ring-night-900/8 dark:bg-white/10">
      {(
        [
          ["read", "Read Devotion"],
          ["listen", "Listen to Devotion"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onChange(value)}
          className={`min-h-11 rounded-full px-3 text-xs font-semibold transition ${
            mode === value ? "bg-night-950 text-white" : "text-night-700 hover:bg-white dark:text-sand-100 dark:hover:bg-white/15"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function DevotionArtworkHero({ devotion }: { devotion: Devotion }) {
  return (
    <div className="-mx-5 -mt-5 mb-4 overflow-hidden rounded-t-2xl sm:-mx-6 sm:-mt-6">
      <DevotionCoverArt devotion={devotion} variant="wide" className="aspect-[16/9] w-full" />
    </div>
  );
}

function DevotionMobileReaderHeader({
  devotion,
  eyebrow,
}: {
  devotion: Devotion;
  eyebrow: string;
}) {
  return (
    <MobilePremiumFrame variant="surface" className="mobile-devotion-reader-header mb-4">
      <div className="flex min-h-[4.75rem] items-stretch bg-gradient-to-br from-white via-sand-50/80 to-clay-50/40 dark:from-[var(--color-bg-soft)] dark:via-[var(--color-surface)] dark:to-[var(--color-bg-muted)]">
        <div className="relative w-[4.75rem] shrink-0">
          <DevotionCoverArt devotion={devotion} variant="square" className="h-full min-h-[4.75rem]" />
          <div
            className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-night-900/8"
            aria-hidden
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-700 dark:text-clay-200">
            {eyebrow} · {devotion.date} · {devotion.readingTime}
          </p>
          <h1 className="mt-1 font-display text-[1.15rem] font-semibold leading-snug tracking-tight text-night-900 dark:text-sand-50">
            {devotion.title}
          </h1>
          {devotion.reference ? (
            <p className="mt-1 text-xs text-night-500 dark:text-sand-300">{devotion.reference}</p>
          ) : null}
        </div>
      </div>
    </MobilePremiumFrame>
  );
}

export function DevotionDetail({
  devotion,
  eyebrow = "Devotion",
  backHref = "/devotions",
  backLabel = "All devotions",
  showBackLink = true,
  initialMode = "read",
}: {
  devotion: Devotion;
  eyebrow?: string;
  backHref?: string;
  backLabel?: string;
  showBackLink?: boolean;
  initialMode?: DevotionMode;
}) {
  const { isMobileApp } = useAppShell();
  const [completed, setCompleted] = useState(false);
  const [mode, setMode] = useState<DevotionMode>(initialMode);

  const content = (
    <>
      {showBackLink && (
        <div className="mb-4">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 text-sm font-semibold text-clay-700 hover:text-clay-900"
          >
            ← {backLabel}
          </Link>
        </div>
      )}

      {isMobileApp ? (
        <DevotionMobileReaderHeader devotion={devotion} eyebrow={eyebrow} />
      ) : (
        <>
          <DevotionArtworkHero devotion={devotion} />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sand-600">
                {eyebrow} · {devotion.date} · {devotion.readingTime}
              </p>
              <h1 className="mt-2 font-display text-2xl font-semibold text-night-900 sm:text-3xl">
                {devotion.title}
              </h1>
            </div>
          </div>
        </>
      )}

      <div className={`flex flex-wrap items-center gap-2 ${isMobileApp ? "mb-4" : "mt-4"}`}>
        <ModeToggle mode={mode} onChange={setMode} />
        {completed && <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">✓ Done</span>}
      </div>

      {mode === "listen" && <div className="mt-4"><DevotionListenPlayer devotion={devotion} /></div>}
      {mode === "read" ? <DevotionReadingTools devotionId={devotion.id} /> : null}
      <DevotionBody devotion={devotion} className="mt-4" />

      <div className="mt-5 border-t border-night-900/8 pt-4 dark:border-white/10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <DevotionReactions devotionId={devotion.id} />
          <div className="flex flex-wrap gap-3 sm:justify-end">
            <Button onClick={() => setCompleted(true)}>{completed ? "Completed" : "Mark as read"}</Button>
            <Button href={backHref} variant="secondary">{backLabel}</Button>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <DevotionScriptureProvider devotion={devotion}>
      <article className="reading-page reading-prose">{content}</article>
    </DevotionScriptureProvider>
  );
}

export function DevotionPreview({ devotion }: { devotion: Devotion }) {
  const { isNativeApp } = useAppShell();

  if (!isNativeApp) {
    return (
      <DevotionPromoCard devotion={devotion} eyebrow="Today's devotion" className="mb-8" />
    );
  }

  return (
    <DevotionDetail
      devotion={devotion}
      eyebrow="Today's devotion"
      backHref="/devotions"
      backLabel="All devotions"
      showBackLink={false}
    />
  );
}

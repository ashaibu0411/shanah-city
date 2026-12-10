"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BIBLE_TRANSLATIONS,
  type BibleTranslationId,
  getBibleTranslation,
  readPreferredBibleTranslation,
  writePreferredBibleTranslation,
} from "@/lib/bible/bible-translations";
import type { ParsedScriptureReference } from "@/lib/bible/scripture-references";
import type { BiblePassageResult } from "@/lib/bible/passage-fetch";
import { Button, ExternalLink } from "@/components/ui";

type DevotionScriptureReaderProps = {
  open: boolean;
  onClose: () => void;
  activeRef: ParsedScriptureReference | null;
  defaultTranslation: BibleTranslationId;
  catalog: ParsedScriptureReference[];
  onNavigate: (ref: ParsedScriptureReference) => void;
};

const footerNavClass =
  "min-h-11 flex-1 border border-night-900/12 bg-white text-night-900 hover:bg-sand-100 " +
  "dark:border-white/20 dark:bg-night-900 dark:text-sand-50 dark:hover:bg-night-800 " +
  "disabled:opacity-40";

export function DevotionScriptureReader({
  open,
  onClose,
  activeRef,
  defaultTranslation,
  catalog,
  onNavigate,
}: DevotionScriptureReaderProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openedRef = useRef(false);
  const [translation, setTranslation] = useState<BibleTranslationId>(defaultTranslation);
  const [loading, setLoading] = useState(false);
  const [passage, setPassage] = useState<BiblePassageResult | null>(null);
  const [copyStatus, setCopyStatus] = useState("");

  function chooseTranslation(next: BibleTranslationId) {
    setTranslation(next);
    writePreferredBibleTranslation(next);
  }

  useEffect(() => {
    if (!open) {
      openedRef.current = false;
      return;
    }
    if (openedRef.current) return;
    openedRef.current = true;
    const starting = defaultTranslation === "KJV" ? readPreferredBibleTranslation() ?? "KJV" : defaultTranslation;
    setTranslation(starting);
  }, [open, defaultTranslation]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open || !activeRef) return;
    let cancelled = false;
    setLoading(true);
    setPassage(null);
    void (async () => {
      try {
        const params = new URLSearchParams({
          ref: activeRef.passageQuery,
          translation,
        });
        const response = await fetch(`/api/bible/passage?${params.toString()}`);
        const data = (await response.json()) as BiblePassageResult;
        if (!cancelled) setPassage(data);
      } catch {
        if (!cancelled) setPassage(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, activeRef?.id, activeRef?.passageQuery, translation]);

  const index = activeRef ? catalog.findIndex((r) => r.id === activeRef.id) : -1;
  const prev = index > 0 ? catalog[index - 1] : null;
  const next = index >= 0 && index < catalog.length - 1 ? catalog[index + 1] : null;

  const copyPassage = useCallback(async () => {
    if (!passage || passage.kind !== "inApp") return;
    try {
      await navigator.clipboard.writeText(passage.copyText);
      setCopyStatus("Copied");
      window.setTimeout(() => setCopyStatus(""), 2000);
    } catch {
      setCopyStatus("Copy unavailable");
    }
  }, [passage]);

  if (!open || !activeRef || typeof document === "undefined") return null;

  const meta = getBibleTranslation(translation);

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label="Scripture reader"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 mt-auto flex max-h-[min(88dvh,720px)] w-full max-w-[760px] flex-col overflow-hidden rounded-t-2xl border-0 bg-[#f8f7f4] p-0 text-night-900 shadow-app-md backdrop:bg-night-900/45 dark:bg-night-950 dark:text-sand-100"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <header className="shrink-0 border-b border-night-900/8 px-4 pb-3 pt-4 dark:border-white/15">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold leading-snug text-night-900 dark:text-white">
              {activeRef.label}
            </p>
            <p className="mt-0.5 text-xs text-night-500 dark:text-sand-300">{meta.label}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 rounded-full border border-transparent text-sm font-semibold text-night-700 hover:bg-night-900/5 dark:border-white/15 dark:bg-night-900 dark:text-sand-50 dark:hover:bg-night-800"
            aria-label="Close scripture reader"
          >
            Close
          </button>
        </div>
        <label className="mt-3 block text-xs font-semibold text-night-600 dark:text-sand-300">
          Translation
          <select
            value={translation}
            onChange={(event) => chooseTranslation(event.target.value as BibleTranslationId)}
            className="mt-1 w-full min-h-11 rounded-xl border border-night-900/12 bg-white px-3 text-base text-night-900 dark:border-white/20 dark:bg-night-900 dark:text-sand-50"
          >
            {BIBLE_TRANSLATIONS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <div className="reading-prose flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        {loading ? (
          <p className="text-sm text-night-500 dark:text-sand-300">Loading passage…</p>
        ) : passage?.kind === "inApp" ? (
          <article className="space-y-4 text-[1.05rem] leading-relaxed text-night-800 dark:text-sand-100">
            <p className="text-xs font-semibold uppercase tracking-wide text-night-500 dark:text-sand-400">
              {meta.label}
            </p>
            {passage.verses.map((verse) => (
              <p key={verse.verse} className="flex gap-3">
                <span className="w-7 shrink-0 text-right text-xs font-bold tabular-nums text-blue-800 dark:text-gold-300">
                  {verse.verse}
                </span>
                <span>{verse.text}</span>
              </p>
            ))}
          </article>
        ) : (
          <div className="space-y-4 text-sm leading-relaxed text-night-700 dark:text-sand-200">
            <p>{passage?.kind === "unavailable" ? passage.reason : `${meta.label} is not available in the reader yet.`}</p>
            <p>This passage stays on {activeRef.label}. Choose a translation that can be read here.</p>
            <div className="flex flex-col gap-2">
              {translation !== "KJV" ? (
                <Button type="button" className="min-h-12 w-full text-base font-semibold" onClick={() => chooseTranslation("KJV")}>
                  Read King James Version
                </Button>
              ) : null}
              {translation !== "WEB" ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-12 w-full border-night-900/15 text-base font-semibold dark:border-white/25 dark:bg-night-900 dark:text-sand-50 dark:hover:bg-night-800"
                  onClick={() => chooseTranslation("WEB")}
                >
                  Read World English Bible
                </Button>
              ) : null}
            </div>
            {passage?.kind === "unavailable" ? (
              <ExternalLink href={passage.externalUrl} className="inline-flex min-h-11 items-center text-sm font-semibold underline">
                Open {meta.label} on Bible Gateway
              </ExternalLink>
            ) : null}
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-night-900/8 px-5 py-3 dark:border-white/15">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={!prev}
            onClick={() => prev && onNavigate(prev)}
            className={footerNavClass}
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!next}
            onClick={() => next && onNavigate(next)}
            className={footerNavClass}
          >
            Next
          </Button>
          {passage?.kind === "inApp" ? (
            <Button
              type="button"
              onClick={() => void copyPassage()}
              variant="secondary"
              className={footerNavClass}
            >
              {copyStatus || "Copy"}
            </Button>
          ) : null}
        </div>
      </footer>
    </dialog>,
    document.body,
  );
}
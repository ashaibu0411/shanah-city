"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CHOIR_PREPARATION_ITEMS,
  SHANAH_WORSHIP_GROUP_ID,
} from "@/lib/choir-group-constants";
import {
  choirPreparationStatusLabel,
  type ChoirPreparationReadinessStatus,
} from "@/lib/choir-preparation-status";

type ChoirPreparationChecklistProps = {
  planKey: string | null;
  checked: string[];
  needsAssistance?: boolean;
  assistanceNote?: string | null;
  assistanceFocus?: string | null;
  status?: ChoirPreparationReadinessStatus | string;
  setlistHref?: string | null;
  recordingsHref?: string | null;
  rehearsalHref?: string | null;
  /** Homepage compact layout with progress % and primary CTA. */
  compact?: boolean;
  onChange: (itemId: string, checked: boolean) => Promise<void>;
  onAssistanceChange?: (input: {
    needsAssistance: boolean;
    assistanceNote: string;
    assistanceFocus: string;
  }) => Promise<void>;
};

export function ChoirPreparationChecklist({
  planKey,
  checked,
  needsAssistance = false,
  assistanceNote = "",
  assistanceFocus = "",
  status = "not_responded",
  setlistHref = null,
  recordingsHref = null,
  rehearsalHref = null,
  compact = false,
  onChange,
  onAssistanceChange,
}: ChoirPreparationChecklistProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [assistOpen, setAssistOpen] = useState(needsAssistance);
  const [note, setNote] = useState(assistanceNote ?? "");
  const [focus, setFocus] = useState(assistanceFocus ?? "");
  const [assistBusy, setAssistBusy] = useState(false);
  const [expanded, setExpanded] = useState(!compact);

  const total = CHOIR_PREPARATION_ITEMS.length;
  const done = CHOIR_PREPARATION_ITEMS.filter((item) => checked.includes(item.id)).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const statusLabel = choirPreparationStatusLabel(
    status as ChoirPreparationReadinessStatus,
  );
  const continueHref =
    rehearsalHref || recordingsHref || setlistHref || `/groups/${SHANAH_WORSHIP_GROUP_ID}/availability`;

  if (!planKey) {
    return null;
  }

  return (
    <section
      className="choir-card worship-prep-card p-4"
      aria-labelledby="choir-prep-heading"
      id="weekly-preparation"
      data-worship-prep={compact ? "compact" : "full"}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="choir-section-label">My Preparation</p>
          <h2 id="choir-prep-heading" className="mt-1 text-base font-bold text-[var(--choir-heading)]">
            My Preparation
          </h2>
          <p className="mt-1 text-xs font-semibold text-[var(--choir-muted)]">
            {done} of {total} · {statusLabel}
          </p>
        </div>
        <p className="worship-prep-pct" aria-label={`${pct} percent complete`}>
          {pct}%
        </p>
      </div>

      <div className="choir-prep-progress mt-3" aria-hidden>
        <span
          className="choir-prep-progress-fill"
          style={{ width: `${pct}%` }}
        />
      </div>

      {compact && !expanded ? (
        <div className="mt-3 space-y-2">
          <ul className="space-y-1.5">
            {CHOIR_PREPARATION_ITEMS.slice(0, 4).map((item) => {
              const isChecked = checked.includes(item.id);
              return (
                <li
                  key={item.id}
                  className={`flex items-center gap-2 text-sm ${
                    isChecked ? "text-[var(--choir-muted)] line-through" : "text-[var(--choir-body)]"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                      isChecked
                        ? "border-[var(--choir-primary)] bg-[var(--choir-primary)] text-white"
                        : "border-[var(--choir-border)] bg-[var(--choir-surface)]"
                    }`}
                    aria-hidden
                  >
                    {isChecked ? "✓" : ""}
                  </span>
                  {item.label}
                </li>
              );
            })}
          </ul>
          <Link href={continueHref} className="worship-prep-cta">
            Continue Preparation →
          </Link>
          <button
            type="button"
            className="mt-1 w-full min-h-[40px] text-center text-xs font-semibold text-[var(--choir-gold-dark)]"
            onClick={() => setExpanded(true)}
          >
            Update checklist
          </button>
        </div>
      ) : (
        <>
          {!compact ? (
            <p className="mt-1 text-[13px] text-[var(--choir-muted)]">
              Self-reported only — opening a recording does not mark practice complete.
            </p>
          ) : null}

          {(setlistHref || recordingsHref || rehearsalHref) && !compact ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {setlistHref ? (
                <Link href={setlistHref} className="choir-prep-link">
                  Songs &amp; lyrics
                </Link>
              ) : null}
              {recordingsHref ? (
                <Link href={recordingsHref} className="choir-prep-link">
                  Recordings
                </Link>
              ) : null}
              {rehearsalHref ? (
                <Link href={rehearsalHref} className="choir-prep-link">
                  Rehearsal materials
                </Link>
              ) : null}
            </div>
          ) : null}

          <ul className="mt-3 space-y-2">
            {CHOIR_PREPARATION_ITEMS.map((item) => {
              const isChecked = checked.includes(item.id);
              if (item.id === "availability") {
                return (
                  <li key={item.id}>
                    <Link
                      href={`/groups/${SHANAH_WORSHIP_GROUP_ID}/availability`}
                      className="flex min-h-[44px] items-center gap-3 rounded-xl bg-[var(--choir-surface-soft)] px-3 py-2 text-sm text-[var(--choir-body)]"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          isChecked
                            ? "border-[var(--choir-primary)] bg-[var(--choir-primary)] text-white"
                            : "border-[var(--choir-muted)] bg-white"
                        }`}
                        aria-hidden
                      >
                        {isChecked ? "✓" : ""}
                      </span>
                      <span className="flex-1">{item.label}</span>
                      {!isChecked ? (
                        <span className="text-xs font-bold text-[var(--choir-primary)]">Confirm →</span>
                      ) : (
                        <span className="text-xs font-semibold text-[var(--choir-muted)]">Update</span>
                      )}
                    </Link>
                  </li>
                );
              }

              return (
                <li key={item.id}>
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl bg-[var(--choir-surface-soft)] px-3 py-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--choir-primary)]"
                      checked={isChecked}
                      disabled={busyId === item.id}
                      onChange={(event) => {
                        const next = event.target.checked;
                        setBusyId(item.id);
                        void onChange(item.id, next).finally(() => setBusyId(null));
                      }}
                    />
                    <span className="text-sm text-[var(--choir-body)]">{item.label}</span>
                  </label>
                </li>
              );
            })}
          </ul>

          {compact ? (
            <Link href={continueHref} className="worship-prep-cta mt-3">
              Continue Preparation →
            </Link>
          ) : null}

          {onAssistanceChange ? (
            <div className="mt-4 rounded-xl border border-[var(--choir-border,#E3E5E8)] p-3">
              <label className="flex min-h-[44px] items-center gap-3 text-sm text-[var(--choir-body)]">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--choir-primary)]"
                  checked={assistOpen}
                  onChange={(event) => {
                    const next = event.target.checked;
                    setAssistOpen(next);
                    if (!next) {
                      setAssistBusy(true);
                      void onAssistanceChange({
                        needsAssistance: false,
                        assistanceNote: "",
                        assistanceFocus: "",
                      }).finally(() => setAssistBusy(false));
                    }
                  }}
                />
                I need assistance with a song or part
              </label>
              {assistOpen ? (
                <div className="mt-2 space-y-2">
                  <input
                    className="w-full min-h-[44px] rounded-lg border border-[var(--choir-border,#E3E5E8)] bg-white px-3 text-sm"
                    placeholder="Song or part needing help"
                    value={focus}
                    onChange={(event) => setFocus(event.target.value)}
                  />
                  <textarea
                    className="w-full rounded-lg border border-[var(--choir-border,#E3E5E8)] bg-white px-3 py-2 text-sm"
                    rows={3}
                    placeholder="Optional note for leadership"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                  <button
                    type="button"
                    className="min-h-[44px] rounded-xl bg-[var(--choir-primary,#32634f)] px-4 text-sm font-semibold text-white disabled:opacity-60"
                    disabled={assistBusy}
                    onClick={() => {
                      setAssistBusy(true);
                      void onAssistanceChange({
                        needsAssistance: true,
                        assistanceNote: note,
                        assistanceFocus: focus,
                      }).finally(() => setAssistBusy(false));
                    }}
                  >
                    Save assistance request
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

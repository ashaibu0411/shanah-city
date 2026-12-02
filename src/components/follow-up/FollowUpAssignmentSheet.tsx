"use client";

import { useEffect, useMemo, useState } from "react";

type Worker = { id: string; name: string; openCount: number };
type Assignment = { guestId: string; workerId: string; workerName: string; completedAt: string | null };

type Props = {
  open: boolean;
  guestId: string;
  guestName: string;
  onClose: () => void;
  onAssigned: () => void;
};

export function FollowUpAssignmentSheet({ open, guestId, guestName, onClose, onAssigned }: Props) {
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const current = useMemo(
    () => assignments.find((a) => a.guestId === guestId && !a.completedAt),
    [assignments, guestId],
  );

  useEffect(() => {
    if (!open) return;
    void fetch("/api/follow-up/assignments")
      .then((r) => r.json())
      .then((d) => {
        const list: Assignment[] = d.assignments ?? [];
        setAssignments(list);
        const counts = new Map<string, number>();
        for (const row of list) {
          if (!row.completedAt) counts.set(row.workerId, (counts.get(row.workerId) ?? 0) + 1);
        }
        const roster: Worker[] = (d.workers ?? []).map((w: { id: string; name: string }) => ({
          id: w.id,
          name: w.name,
          openCount: counts.get(w.id) ?? 0,
        }));
        roster.sort((a, b) => a.openCount - b.openCount || a.name.localeCompare(b.name));
        setWorkers(roster);
        const existing = list.find((a) => a.guestId === guestId && !a.completedAt);
        setSelected(existing?.workerId ?? "");
      })
      .catch(() => setMessage("Could not load workers."));
  }, [open, guestId]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function save() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/follow-up/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestId, workerId: selected }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not assign.");
      setMessage("Assignment saved.");
      onAssigned();
      onClose();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not assign.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center">
      <button type="button" className="absolute inset-0 bg-night-900/40" aria-label="Close" onClick={onClose} />
      <div
        role="dialog"
        aria-labelledby="assign-sheet-title"
        className="relative z-10 max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-sand-50 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-app-md dark:bg-night-950 sm:rounded-2xl"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-night-900/15 sm:hidden" />
        <h2 id="assign-sheet-title" className="font-display text-lg font-semibold text-night-900 dark:text-sand-50">
          Assign guest
        </h2>
        <p className="mt-1 text-sm text-night-600 dark:text-sand-300">{guestName}</p>
        {current ? (
          <p className="mt-2 text-sm text-night-700 dark:text-sand-200">
            Currently assigned to <strong>{current.workerName}</strong>
          </p>
        ) : null}

        <ul className="mt-4 space-y-2">
          {workers.map((w) => (
            <li key={w.id}>
              <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl bg-white px-3 py-2 dark:bg-night-900/50">
                <input
                  type="radio"
                  name="worker"
                  value={w.id}
                  checked={selected === w.id}
                  onChange={() => setSelected(w.id)}
                  className="h-5 w-5"
                />
                <span className="flex-1 text-sm font-medium text-night-900 dark:text-sand-50">{w.name}</span>
                <span className="text-xs tabular-nums text-night-500">{w.openCount} open</span>
              </label>
            </li>
          ))}
        </ul>

        {message ? (
          <p role="status" className="mt-3 text-sm text-night-700 dark:text-sand-200">
            {message}
          </p>
        ) : null}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy || !selected}
            onClick={() => void save()}
            className="min-h-11 flex-1 rounded-xl bg-[#10264a] text-sm font-semibold text-white disabled:opacity-50"
          >
            Save assignment
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl px-4 text-sm font-semibold text-night-700 dark:text-sand-200"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
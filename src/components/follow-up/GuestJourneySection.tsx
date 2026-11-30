"use client";

import { useEffect, useState } from "react";

const stages = [
  ["first_visit", "First visit"],
  ["contacted", "Contacted"],
  ["second_visit", "Second visit"],
  ["regular_attendee", "Regular attendee"],
  ["membership_interest", "Membership interest"],
  ["connected_member", "Connected member"],
] as const;

type Task = {
  guestId: string;
  workerName: string;
  journeyStage: string;
  nextContactAt: string | null;
  dueAt: string;
};

export function GuestJourneySection({ guestId }: { guestId: string }) {
  const [task, setTask] = useState<Task | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const res = await fetch("/api/follow-up/journey");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to load");
      const row = (data.assignments ?? []).find((t: Task) => t.guestId === guestId);
      setTask(row ?? null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to load journey");
    }
  }

  useEffect(() => {
    void load();
  }, [guestId]);

  async function update(change: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/follow-up/journey", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestId, ...change }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to save");
      await load();
      setMessage("Saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }

  if (!task) {
    return (
      <p className="text-sm text-night-600 dark:text-sand-300">
        Journey tracking begins once this guest is assigned to a follow-up worker.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-night-600 dark:text-sand-300">Assigned to {task.workerName}</p>
      <label className="block text-sm font-semibold text-night-900 dark:text-sand-50">
        Connection stage
        <select
          disabled={busy}
          value={task.journeyStage}
          onChange={(e) => void update({ journeyStage: e.target.value })}
          className="mt-1 min-h-11 w-full rounded-lg border border-night-900/15 bg-white p-2 dark:bg-night-900/40"
        >
          {stages.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold text-night-900 dark:text-sand-50">
        Next follow-up (callback)
        <input
          type="datetime-local"
          disabled={busy}
          defaultValue={
            task.nextContactAt
              ? new Date(
                  new Date(task.nextContactAt).getTime() -
                    new Date(task.nextContactAt).getTimezoneOffset() * 60000,
                )
                  .toISOString()
                  .slice(0, 16)
              : ""
          }
          key={`${guestId}-${task.nextContactAt}`}
          onChange={(e) => {
            if (e.target.value) void update({ nextContactAt: new Date(e.target.value).toISOString() });
          }}
          className="mt-1 min-h-11 w-full rounded-lg border border-night-900/15 bg-white p-2 dark:bg-night-900/40"
        />
      </label>
      {task.nextContactAt ? (
        <p className="text-xs text-night-600 dark:text-sand-400">
          Scheduled {new Date(task.nextContactAt).toLocaleString()}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="text-sm text-night-700 dark:text-sand-200">
          {message}
        </p>
      ) : null}
    </div>
  );
}
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import { useGuestList } from "@/components/follow-up/useGuestList";
import { guestProfileHref } from "@/lib/follow-up-workspace-paths";

type Task = {
  guestId: string;
  workerName: string;
  nextContactAt: string | null;
};

export function FollowUpCallbacksView() {
  const { variant } = useFollowUpWorkspace();
  const { guests } = useGuestList(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/follow-up/journey")
      .then((r) => r.json())
      .then((d) => setTasks(d.assignments ?? []))
      .catch(() => setTasks([]))
      .finally(() => setLoading(false));
  }, []);

  const callbacks = useMemo(() => {
    const now = Date.now();
    return tasks
      .filter((t) => t.nextContactAt)
      .map((t) => ({
        ...t,
        at: new Date(t.nextContactAt!).getTime(),
        guestName: guests.find((g) => g.id === t.guestId)?.name ?? "Guest",
      }))
      .sort((a, b) => a.at - b.at)
      .map((row) => ({ ...row, overdue: row.at < now }));
  }, [tasks, guests]);

  if (loading) {
    return <p className="text-sm text-night-600 dark:text-sand-300">Loading callbacks…</p>;
  }

  if (callbacks.length === 0) {
    return (
      <p className="rounded-xl bg-sand-100 px-4 py-6 text-sm text-night-700 dark:bg-night-900/40 dark:text-sand-200">
        No scheduled callbacks yet. Set a next follow-up date on a guest profile or from guest journey.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-night-900/8 overflow-hidden rounded-2xl bg-white ring-1 ring-night-900/8 dark:divide-white/10 dark:bg-night-900/30 dark:ring-white/10">
      {callbacks.map((row) => (
        <li key={row.guestId}>
          <Link
            href={guestProfileHref(variant, row.guestId)}
            className="flex min-h-[72px] flex-col justify-center gap-1 px-4 py-3 hover:bg-sand-50 dark:hover:bg-night-900/50"
          >
            <p className="font-semibold text-night-900 dark:text-sand-50">{row.guestName}</p>
            <p className={`text-sm ${row.overdue ? "font-semibold text-red-700 dark:text-red-300" : "text-night-600 dark:text-sand-300"}`}>
              {new Date(row.nextContactAt!).toLocaleString()}
              {row.overdue ? " · Overdue" : ""} · {row.workerName}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
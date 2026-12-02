"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import { useGuestList } from "@/components/follow-up/useGuestList";
import { formatGuestShortDate, isOverdueGuest } from "@/lib/follow-up-guest-view";
import { guestDirectoryHref, guestProfileHref, workspacePath } from "@/lib/follow-up-workspace-paths";

export function FollowUpOverview() {
  const { variant } = useFollowUpWorkspace();
  const { guests, loading } = useGuestList(true);
  const [openTasks, setOpenTasks] = useState<number | null>(null);
  const [callbacks, setCallbacks] = useState(0);

  const newCount = guests.filter((guest) => guest.status === "new").length;
  const overdueGuests = guests.filter((guest) => isOverdueGuest(guest));
  const attention = [...guests]
    .filter((guest) => guest.status === "new")
    .sort((a, b) => {
      const overdueDelta = Number(isOverdueGuest(b)) - Number(isOverdueGuest(a));
      if (overdueDelta !== 0) return overdueDelta;
      return new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime();
    })
    .slice(0, 6);

  useEffect(() => {
    void Promise.all([
      fetch("/api/follow-up/assignments").then((response) => response.json()),
      fetch("/api/follow-up/journey").then((response) => response.json()),
    ])
      .then(([assignments, journey]) => {
        const pending = (assignments.assignments ?? []).filter(
          (assignment: { completedAt: string | null }) => !assignment.completedAt,
        );
        setOpenTasks(pending.length);
        setCallbacks(journey.summary?.callbacks ?? 0);
      })
      .catch(() => {
        setOpenTasks(null);
        setCallbacks(0);
      });
  }, [guests.length]);

  const stats = [
    {
      label: "New",
      value: newCount,
      href: `${guestDirectoryHref(variant)}?status=new`,
      tone: "default" as const,
    },
    {
      label: "Overdue",
      value: overdueGuests.length,
      href: `${guestDirectoryHref(variant)}?attention=overdue`,
      tone: overdueGuests.length > 0 ? ("alert" as const) : ("default" as const),
    },
    {
      label: "Tasks",
      value: openTasks ?? "—",
      href: workspacePath(variant, "assignments"),
      tone: "default" as const,
    },
    {
      label: "Callbacks",
      value: callbacks,
      href: workspacePath(variant, "callbacks"),
      tone: "default" as const,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className={`flex min-h-[4.25rem] flex-col justify-center rounded-xl px-3 py-2 ${
              stat.tone === "alert"
                ? "bg-clay-50 text-clay-800 dark:bg-clay-950/40 dark:text-clay-200"
                : "bg-white text-night-900 dark:bg-night-900/40 dark:text-sand-50"
            }`}
          >
            <span className="text-xl font-semibold tabular-nums leading-none">
              {loading && stat.label !== "Callbacks" && stat.label !== "Tasks" ? "…" : stat.value}
            </span>
            <span className="mt-1.5 text-xs font-medium text-current/80">{stat.label}</span>
          </Link>
        ))}
      </div>

      <section aria-label="Guests needing attention">
        <h2 className="text-sm font-semibold text-night-900 dark:text-sand-50">Needs attention</h2>
        {loading ? (
          <p className="mt-2 text-sm text-night-500">Loading guests…</p>
        ) : attention.length === 0 ? (
          <p className="mt-2 text-sm text-night-600 dark:text-sand-300">No new guests waiting.</p>
        ) : (
          <ul className="mt-2 divide-y divide-night-900/10 dark:divide-white/10">
            {attention.map((guest) => {
              const overdue = isOverdueGuest(guest);
              return (
                <li key={guest.id}>
                  <Link
                    href={guestProfileHref(variant, guest.id)}
                    className="flex min-h-11 items-center justify-between gap-3 py-2"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium text-night-900 dark:text-sand-50">{guest.name}</span>
                      <span className="block text-xs text-night-500 dark:text-sand-400">
                        {formatGuestShortDate(guest.submittedAt)}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        overdue ? "text-clay-700 dark:text-clay-300" : "text-[#10264a] dark:text-sand-200"
                      }`}
                    >
                      {overdue ? "Overdue" : "New"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import { useGuestList } from "@/components/follow-up/useGuestList";
import { guestDirectoryHref, workspacePath } from "@/lib/follow-up-workspace-paths";
import { useEffect, useState } from "react";

export function FollowUpOverview() {
  const { permissions } = useAuth();
  const { variant } = useFollowUpWorkspace();
  const isLeader = permissions.canManageFollowUp || permissions.canManageGuestSubmissions;
  const { guests, loading, reload } = useGuestList(true);
  const [openTasks, setOpenTasks] = useState<number | null>(null);
  const [callbacks, setCallbacks] = useState(0);

  const newCount = guests.filter((g) => g.status === "new").length;
  const overdueGuests = guests.filter(
    (g) => g.status === "new" && Date.now() - new Date(g.submittedAt).getTime() > 172800000,
  ).length;

  useEffect(() => {
    void Promise.all([
      fetch("/api/follow-up/assignments").then((r) => r.json()),
      fetch("/api/follow-up/journey").then((r) => r.json()),
    ])
      .then(([assignments, journey]) => {
        const pending = (assignments.assignments ?? []).filter(
          (a: { completedAt: string | null }) => !a.completedAt,
        );
        setOpenTasks(pending.length);
        setCallbacks(journey.summary?.callbacks ?? 0);
      })
      .catch(() => {
        setOpenTasks(null);
        setCallbacks(0);
      });
  }, [guests.length]);

  const stats = isLeader
    ? [
        { label: "New", value: newCount, href: `${guestDirectoryHref(variant)}?status=new` },
        { label: "Overdue", value: overdueGuests, href: `${guestDirectoryHref(variant)}?status=new` },
        { label: "Open tasks", value: openTasks ?? "—", href: workspacePath(variant, "assignments") },
        { label: "Callbacks", value: callbacks, href: workspacePath(variant, "callbacks") },
      ]
    : [
        { label: "My guests", value: guests.length, href: guestDirectoryHref(variant) },
        { label: "Open tasks", value: openTasks ?? "—", href: workspacePath(variant, "assignments") },
        { label: "Callbacks", value: callbacks, href: workspacePath(variant, "callbacks") },
      ];

  return (
    <div className="space-y-6">
      <div className={`grid gap-3 ${isLeader ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-2xl bg-white p-4 transition hover:bg-sand-50 dark:bg-night-900/30 dark:hover:bg-night-900/50"
          >
            <p className="text-2xl font-semibold tabular-nums text-night-900 dark:text-sand-50">
              {loading ? "…" : stat.value}
            </p>
            <p className="mt-1 text-xs font-medium text-night-600 dark:text-sand-300">{stat.label}</p>
          </Link>
        ))}
      </div>

      <p className="text-sm text-night-600 dark:text-sand-300">
        {isLeader
          ? "Assign and review guest care across the ministry."
          : "Start with your assigned tasks, then record each contact on the guest profile."}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link
          href={workspacePath(variant, "assignments")}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#10264a] px-5 text-sm font-semibold text-white"
        >
          View tasks
        </Link>
        <Link
          href={guestDirectoryHref(variant)}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-sand-100 px-5 text-sm font-semibold text-night-900 dark:bg-night-800 dark:text-sand-50"
        >
          {isLeader ? "Open directory" : "My guests"}
        </Link>
      </div>

      <button
        type="button"
        onClick={() => void reload()}
        className="text-sm font-semibold text-[#10264a] underline dark:text-sand-200"
      >
        Refresh
      </button>
    </div>
  );
}
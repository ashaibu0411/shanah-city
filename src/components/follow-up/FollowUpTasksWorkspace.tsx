"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { FollowUpAssignmentSheet } from "@/components/follow-up/FollowUpAssignmentSheet";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import { useGuestList } from "@/components/follow-up/useGuestList";
import { guestProfileHref, guestDirectoryHref } from "@/lib/follow-up-workspace-paths";

type Assignment = {
  guestId: string;
  workerId: string;
  workerName: string;
  dueAt: string;
  completedAt: string | null;
};

export function FollowUpTasksWorkspace() {
  const { permissions } = useAuth();
  const { variant } = useFollowUpWorkspace();
  const { guests, reload, loading } = useGuestList(true);
  const isLeader = permissions.canManageFollowUp || permissions.canManageGuestSubmissions;

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [isLeaderView, setIsLeaderView] = useState(false);
  const [viewerId, setViewerId] = useState("");
  const [sheetGuest, setSheetGuest] = useState<{ id: string; name: string } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  async function loadAssignments() {
    const r = await fetch("/api/follow-up/assignments");
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "Could not load tasks");
    setAssignments(d.assignments ?? []);
    setIsLeaderView(Boolean(d.isLeader));
    setViewerId(d.viewerId ?? "");
  }

  useEffect(() => {
    void loadAssignments().catch(() => setMessage("Could not load assignments."));
  }, []);

  const pending = useMemo(
    () => assignments.filter((a) => !a.completedAt),
    [assignments],
  );

  const myTasks = useMemo(() => {
    if (isLeaderView && isLeader) return pending;
    return pending.filter((a) => a.workerId === viewerId);
  }, [pending, isLeaderView, isLeader, viewerId]);

  const unassigned = useMemo(
    () =>
      isLeader && isLeaderView
        ? guests.filter((g) => g.status === "new" && !assignments.some((a) => a.guestId === g.id && !a.completedAt))
        : [],
    [guests, assignments, isLeader, isLeaderView],
  );

  async function autoAssign() {
    setBusy("auto");
    setMessage("");
    try {
      const r = await fetch("/api/follow-up/auto-assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Assignment failed");
      setMessage(`${d.created} guest(s) assigned fairly.`);
      await loadAssignments();
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Assignment failed");
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return <p className="text-sm text-night-500">Loading…</p>;
  }

  return (
    <div className="space-y-6">
      {isLeader && isLeaderView ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-night-600 dark:text-sand-300">
            {pending.length} open team tasks · {unassigned.length} unassigned new guests
          </p>
          <button
            type="button"
            disabled={busy === "auto"}
            onClick={() => void autoAssign()}
            className="min-h-11 rounded-xl bg-[#10264a] px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            Automatically assign guests
          </button>
        </div>
      ) : (
        <p className="text-sm text-night-600 dark:text-sand-300">
          {myTasks.length} open task{myTasks.length === 1 ? "" : "s"} assigned to you.
        </p>
      )}

      <ul className="divide-y divide-night-900/8 rounded-2xl bg-white dark:divide-white/10 dark:bg-night-900/30">
        {myTasks.map((task) => {
          const guest = guests.find((g) => g.id === task.guestId);
          const overdue = new Date(task.dueAt).getTime() < Date.now();
          return (
            <li key={task.guestId}>
              <Link
                href={guestProfileHref(variant, task.guestId)}
                className="flex min-h-[72px] flex-col justify-center gap-1 px-4 py-3 hover:bg-sand-50 dark:hover:bg-night-900/50"
              >
                <span className="font-semibold text-night-900 dark:text-sand-50">
                  {guest?.name ?? "Guest"}
                </span>
                <span className={`text-sm ${overdue ? "text-red-700 dark:text-red-300" : "text-night-600 dark:text-sand-300"}`}>
                  Due {new Date(task.dueAt).toLocaleString()}
                  {isLeaderView ? ` · ${task.workerName}` : ""}
                </span>
              </Link>
            </li>
          );
        })}
        {myTasks.length === 0 ? (
          <li className="px-4 py-8 text-sm text-night-600 dark:text-sand-300">No open tasks in this view.</li>
        ) : null}
      </ul>

      {isLeader && isLeaderView && unassigned.length > 0 ? (
        <section className="space-y-3">
          <h3 className="font-display text-lg font-semibold text-night-900 dark:text-sand-50">Unassigned guests</h3>
          <ul className="space-y-2">
            {unassigned.map((g) => (
              <li
                key={g.id}
                className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl bg-sand-100/80 px-4 dark:bg-night-900/40"
              >
                <span className="text-sm font-semibold text-night-900 dark:text-sand-50">{g.name}</span>
                <button
                  type="button"
                  onClick={() => setSheetGuest({ id: g.id, name: g.name })}
                  className="min-h-11 rounded-lg bg-white px-4 text-sm font-semibold text-[#10264a] dark:bg-night-800 dark:text-sand-100"
                >
                  Assign
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {message ? (
        <p role="status" className="text-sm text-night-700 dark:text-sand-200">
          {message}
        </p>
      ) : null}

      <p className="text-sm">
        <Link href={guestDirectoryHref(variant)} className="font-semibold text-[#10264a] underline dark:text-sand-100">
          Browse directory
        </Link>
      </p>

      {sheetGuest ? (
        <FollowUpAssignmentSheet
          open
          guestId={sheetGuest.id}
          guestName={sheetGuest.name}
          onClose={() => setSheetGuest(null)}
          onAssigned={() => {
            void loadAssignments();
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}
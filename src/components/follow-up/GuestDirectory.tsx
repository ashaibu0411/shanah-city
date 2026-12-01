"use client";

import Link from "next/link";
import { useMemo, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import { useGuestList } from "@/components/follow-up/useGuestList";
import { guestProfileHref } from "@/lib/follow-up-workspace-paths";
import { guestStatusLabel, type GuestSubmissionStatus } from "@/lib/frontliners-types";

type Assignment = { guestId: string; workerName: string; dueAt: string; completedAt: string | null };

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function urgencyLabel(guest: { status: string; submittedAt: string }) {
  if (guest.status !== "new") return null;
  const hours = (Date.now() - new Date(guest.submittedAt).getTime()) / 3600000;
  if (hours > 72) return { text: "Overdue", className: "text-red-700 dark:text-red-300" };
  if (hours > 48) return { text: "Due soon", className: "text-amber-800 dark:text-amber-200" };
  return { text: "New", className: "text-night-600 dark:text-sand-300" };
}

export function GuestDirectory({ canAddGuest = false }: { canAddGuest?: boolean }) {
  const { variant } = useFollowUpWorkspace();
  const { guests, loading } = useGuestList(true);
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<GuestSubmissionStatus | "all">("new");
  const [sort, setSort] = useState<"newest" | "oldest" | "name">("newest");
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  useEffect(() => {
    const status = searchParams.get("status");
    if (status === "new" || status === "contacted" || status === "archived") {
      setFilter(status);
    }
  }, [searchParams]);

  useEffect(() => {
    void fetch("/api/follow-up/assignments")
      .then((r) => r.json())
      .then((d) => setAssignments(d.assignments ?? []))
      .catch(() => setAssignments([]));
  }, [guests.length]);

  const filtered = useMemo(() => {
    let rows = guests.filter((g) => {
      if (filter !== "all" && g.status !== filter) return false;
      const hay = `${g.name} ${g.email ?? ""} ${g.phone ?? ""}`.toLowerCase();
      return hay.includes(search.toLowerCase().trim());
    });
    rows = [...rows].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      const ta = new Date(a.submittedAt).getTime();
      const tb = new Date(b.submittedAt).getTime();
      return sort === "newest" ? tb - ta : ta - tb;
    });
    return rows;
  }, [guests, filter, search, sort]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-night-600 dark:text-sand-300">
          {filtered.length} guest{filtered.length === 1 ? "" : "s"} in this view
        </p>
        {canAddGuest ? (
          <Link
            href="/guest"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#10264a] px-4 text-sm font-semibold text-white dark:bg-sand-100 dark:text-night-900"
          >
            Add guest
          </Link>
        ) : null}
      </div>
      <input
        aria-label="Search guests"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name, email, or phone"
        className="min-h-11 w-full rounded-xl border border-night-900/15 bg-white px-4 text-base text-night-900 dark:border-white/15 dark:bg-night-900/40 dark:text-sand-50"
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "new", label: "New" },
            { id: "contacted", label: "Contacted" },
            { id: "archived", label: "Archived" },
            { id: "all", label: "All" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
              filter === item.id
                ? "bg-night-900 text-sand-50 dark:bg-sand-100 dark:text-night-900"
                : "bg-white text-night-600 ring-1 ring-night-900/10 dark:bg-night-800 dark:text-sand-100 dark:ring-white/20"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <label className="flex items-center gap-2 text-sm text-night-700 dark:text-sand-200">
        <span className="font-medium">Sort</span>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          className="min-h-11 rounded-lg border border-night-900/15 bg-white px-3 dark:bg-night-900/40"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name A–Z</option>
        </select>
      </label>

      {loading ? (
        <p className="text-sm text-night-500">Loading guests…</p>
      ) : filtered.length === 0 ? (
        <p className="rounded-xl bg-sand-100 px-4 py-6 text-sm text-night-700 dark:bg-night-900/40 dark:text-sand-200">
          No guests match this view.
        </p>
      ) : (
        <ul className="divide-y divide-night-900/8 overflow-hidden rounded-2xl bg-white ring-1 ring-night-900/8 dark:divide-white/10 dark:bg-night-900/30 dark:ring-white/10">
          {filtered.map((guest) => {
            const assign = assignments.find((a) => a.guestId === guest.id);
            const urgency = urgencyLabel(guest);
            return (
              <li key={guest.id}>
                <Link
                  href={guestProfileHref(variant, guest.id)}
                  className="flex min-h-[72px] items-center gap-3 px-4 py-3 transition hover:bg-sand-50 active:bg-sand-100 dark:hover:bg-night-900/50"
                >
                  <span
                    aria-hidden
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#10264a]/10 text-sm font-bold text-[#10264a] dark:bg-sand-100/10 dark:text-sand-100"
                  >
                    {initials(guest.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-night-900 dark:text-sand-50">{guest.name}</p>
                    <p className="mt-0.5 truncate text-xs text-night-600 dark:text-sand-300">
                      {guest.isFirstVisit ? "Connect / visit" : "Returning"} ·{" "}
                      {new Date(guest.submittedAt).toLocaleDateString()} · {guestStatusLabel(guest.status)}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-night-500 dark:text-sand-400">
                      {assign ? `Assigned: ${assign.workerName}` : "Unassigned"}
                      {urgency ? ` · ${urgency.text}` : ""}
                    </p>
                  </div>
                  <span className="text-night-400" aria-hidden>
                    →
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
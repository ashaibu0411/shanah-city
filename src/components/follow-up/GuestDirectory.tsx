"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import { useGuestList } from "@/components/follow-up/useGuestList";
import {
  formatGuestShortDate,
  isOverdueGuest,
  isSyntheticGuestRecord,
  type GuestListFilter,
} from "@/lib/follow-up-guest-view";
import { guestProfileHref } from "@/lib/follow-up-workspace-paths";

type Assignment = { guestId: string; workerName: string; dueAt: string; completedAt: string | null };

const FILTER_KEY = "shanah-follow-up-guest-filter";
const FILTERS: { id: GuestListFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "assigned", label: "Assigned" },
  { id: "overdue", label: "Overdue" },
];

function readStoredFilter(): GuestListFilter {
  if (typeof window === "undefined") return "all";
  const stored = window.localStorage.getItem(FILTER_KEY);
  return FILTERS.some((item) => item.id === stored) ? (stored as GuestListFilter) : "all";
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function statusTone(label: string) {
  if (label === "Overdue") return "text-clay-700 dark:text-clay-300";
  if (label === "Assigned") return "text-[#10264a] dark:text-sand-100";
  if (label === "Contacted") return "text-night-500 dark:text-sand-400";
  return "text-[#10264a] dark:text-sand-200";
}

export function GuestDirectory({ canAddGuest = false }: { canAddGuest?: boolean }) {
  const { variant } = useFollowUpWorkspace();
  const { guests, loading } = useGuestList(true);
  const searchParams = useSearchParams();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<GuestListFilter>("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "name">("newest");
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  useEffect(() => {
    const status = searchParams.get("status");
    const attention = searchParams.get("attention");
    if (attention === "overdue") {
      setFilter("overdue");
      return;
    }
    if (status === "new" || status === "contacted" || status === "assigned") {
      setFilter(status);
      return;
    }
    setFilter(readStoredFilter());
  }, [searchParams]);

  function selectFilter(next: GuestListFilter) {
    setFilter(next);
    window.localStorage.setItem(FILTER_KEY, next);
  }

  useEffect(() => {
    void fetch("/api/follow-up/assignments")
      .then((response) => response.json())
      .then((data) => setAssignments(data.assignments ?? []))
      .catch(() => setAssignments([]));
  }, [guests.length]);

  const filtered = useMemo(() => {
    const openAssignments = assignments.filter((assignment) => !assignment.completedAt);
    let rows = guests.filter((guest) => {
      const assigned = openAssignments.some((assignment) => assignment.guestId === guest.id);
      if (filter === "overdue" && !isOverdueGuest(guest)) return false;
      if (filter === "assigned" && !assigned) return false;
      if (filter === "new" && guest.status !== "new") return false;
      if (filter === "contacted" && guest.status !== "contacted") return false;
      const hay = `${guest.name} ${guest.email ?? ""} ${guest.phone ?? ""}`.toLowerCase();
      return hay.includes(search.toLowerCase().trim());
    });
    rows = [...rows].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      const ta = new Date(a.submittedAt).getTime();
      const tb = new Date(b.submittedAt).getTime();
      return sort === "newest" ? tb - ta : ta - tb;
    });
    return rows;
  }, [guests, filter, search, sort, assignments]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          aria-label="Search guests"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search"
          className="h-11 min-w-0 flex-1 rounded-lg border border-night-900/10 bg-white px-3 text-sm text-night-900 dark:border-white/10 dark:bg-night-900/40 dark:text-sand-50"
        />
        <label className="sr-only" htmlFor="guest-sort">
          Sort guests
        </label>
        <select
          id="guest-sort"
          aria-label="Sort guests"
          value={sort}
          onChange={(event) => setSort(event.target.value as typeof sort)}
          className="h-11 w-[5.75rem] shrink-0 rounded-lg border border-night-900/10 bg-white px-2 text-xs text-night-800 dark:border-white/10 dark:bg-night-900/40 dark:text-sand-100"
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="name">Name</option>
        </select>
        {canAddGuest ? (
          <Link
            href="/guest"
            aria-label="Add guest"
            className="inline-flex h-11 shrink-0 items-center rounded-lg bg-[#10264a] px-3 text-sm font-semibold text-white dark:bg-sand-100 dark:text-night-900"
          >
            <span className="min-[380px]:hidden">Add</span>
            <span className="hidden min-[380px]:inline">Add guest</span>
          </Link>
        ) : null}
      </div>

      <div className="flex items-center">
        <div
          role="tablist"
          aria-label="Guest status"
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto"
        >
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              onClick={() => selectFilter(item.id)}
              className={`inline-flex h-11 shrink-0 items-center rounded-full px-2 text-xs font-semibold ${
                filter === item.id
                  ? item.id === "overdue"
                    ? "bg-clay-700 text-white"
                    : "bg-[#10264a] text-white dark:bg-sand-100 dark:text-night-900"
                  : "text-night-600 dark:text-sand-300"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-night-500">Loading guests…</p>
      ) : filtered.length === 0 ? (
        <p className="py-6 text-sm text-night-600 dark:text-sand-300">No guests match this view.</p>
      ) : (
        <ul className="divide-y divide-night-900/10 dark:divide-white/10">
          {filtered.map((guest) => {
            const assign = assignments.find(
              (assignment) => assignment.guestId === guest.id && !assignment.completedAt,
            );
            const overdue = isOverdueGuest(guest);
            const stateLabel = overdue
              ? "Overdue"
              : guest.status === "contacted"
                ? "Contacted"
                : assign
                  ? "Assigned"
                  : "New";
            return (
              <li key={guest.id}>
                <Link
                  href={guestProfileHref(variant, guest.id)}
                  className="flex min-h-14 items-center gap-3 py-2.5"
                >
                  <span
                    aria-hidden
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#10264a]/10 text-[11px] font-semibold text-[#10264a] dark:bg-sand-100/10 dark:text-sand-100"
                  >
                    {initials(guest.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="break-words font-semibold text-night-900 dark:text-sand-50">{guest.name}</span>
                      {isSyntheticGuestRecord(guest) ? (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-night-400">
                          QA
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-xs text-night-500 dark:text-sand-400">
                      {formatGuestShortDate(guest.submittedAt)}
                      {assign ? ` · ${assign.workerName}` : ""}
                    </span>
                  </span>
                  <span className={`shrink-0 text-xs font-semibold ${statusTone(stateLabel)}`}>
                    {stateLabel}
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

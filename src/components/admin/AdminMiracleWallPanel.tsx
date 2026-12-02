"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MIRACLE_WALL_MODERATION_LABELS,
  MIRACLE_WALL_MODERATION_STATUSES,
  MIRACLE_WALL_VISIBILITY_LABELS,
  type MiracleWallAdminRecord,
  type MiracleWallModerationStatus,
} from "@/lib/miracle-wall-types";

export function AdminMiracleWallPanel({ initialRequestId }: { initialRequestId?: string }) {
  const [requests, setRequests] = useState<MiracleWallAdminRecord[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<MiracleWallModerationStatus | "all">("pending");
  const [selectedId, setSelectedId] = useState<string | null>(initialRequestId ?? null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [testimony, setTestimony] = useState("");
  const [answeredNote, setAnsweredNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (query.trim()) params.set("q", query.trim());
    const response = await fetch(`/api/admin/miracle-wall?${params.toString()}`);
    const data = await response.json();
    if (!response.ok) setMessage(data.error || "Could not load.");
    else {
      setRequests(data.requests ?? []);
      setPendingCount(data.pendingCount ?? 0);
    }
    setLoading(false);
  }, [query, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(
    () => requests.find((item) => item.id === selectedId) ?? null,
    [requests, selectedId],
  );

  useEffect(() => {
    if (!selected) return;
    setTestimony(selected.testimony ?? "");
    setAnsweredNote(selected.answeredNote ?? "");
  }, [selected]);

  async function patch(body: Record<string, unknown>) {
    if (!selected) return;
    setBusy(true);
    const response = await fetch("/api/admin/miracle-wall", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selected.id, ...body }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) setMessage(data.error || "Could not update.");
    else {
      await load();
      setSelectedId(data.request.id);
    }
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <input
          type="search"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-h-11 w-full rounded-xl border px-3"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as MiracleWallModerationStatus | "all")}
          className="min-h-11 rounded-xl border px-3"
        >
          <option value="all">All</option>
          {MIRACLE_WALL_MODERATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {MIRACLE_WALL_MODERATION_LABELS[s]}
            </option>
          ))}
        </select>
        <p className="text-sm text-night-600">{pendingCount} pending{loading ? " · …" : ""}</p>
        {message ? <p className="text-sm text-clay-700">{message}</p> : null}
        <ul className="max-h-96 space-y-2 overflow-y-auto">
          {requests.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setSelectedId(item.id)}
                className="w-full rounded-xl border p-3 text-left"
              >
                <p className="text-xs text-night-500">
                  {MIRACLE_WALL_MODERATION_LABELS[item.moderationStatus]} ·{" "}
                  {MIRACLE_WALL_VISIBILITY_LABELS[item.visibility]}
                </p>
                <p className="line-clamp-2 text-sm">{item.body}</p>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border p-5">
        {!selected ? (
          <p>Select a request.</p>
        ) : (
          <>
            <p className="text-sm text-night-500">
              {selected.submitterName || "No name"} · {selected.submitterEmail || "No email"}
            </p>
            <p className="mt-3 whitespace-pre-wrap">{selected.body}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void patch({ moderationStatus: "approved" })}
                className="min-h-11 rounded-xl bg-clay-600 px-4 py-2 text-sm font-semibold text-white"
              >
                Approve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void patch({ moderationStatus: "hidden" })}
                className="min-h-11 rounded-xl border border-night-300 px-4 py-2 text-sm font-semibold text-night-900 dark:border-night-600 dark:text-sand-50"
              >
                Hide
              </button>
            </div>
            <textarea
              rows={2}
              className="mt-4 w-full rounded-xl border px-3 py-2"
              value={answeredNote}
              onChange={(e) => setAnsweredNote(e.target.value)}
              placeholder="Pastor notes"
            />
            <textarea
              rows={3}
              className="mt-2 w-full rounded-xl border px-3 py-2"
              value={testimony}
              onChange={(e) => setTestimony(e.target.value)}
              placeholder="Public testimony"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void patch({ isAnswered: true, testimony, answeredNote })}
              className="mt-3 min-h-11 rounded-xl bg-premium-navy px-4 py-2 text-sm font-semibold text-white"
            >
              Mark answered & save
            </button>
          </>
        )}
      </div>
    </div>
  );
}
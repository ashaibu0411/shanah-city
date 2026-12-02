"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  MIRACLE_WALL_MODERATION_LABELS,
  MIRACLE_WALL_VISIBILITY_LABELS,
  type MiracleWallMineRecord,
} from "@/lib/miracle-wall-types";

export function MiracleWallMyPrayersPanel() {
  const [requests, setRequests] = useState<MiracleWallMineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [testimonyDraft, setTestimonyDraft] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const response = await fetch("/api/miracle-wall/mine");
    const data = await response.json();
    if (!response.ok) setMessage(data.error || "Could not load.");
    else setRequests(data.requests ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markAnswered(id: string) {
    const testimony = testimonyDraft[id]?.trim() || null;
    const response = await fetch("/api/miracle-wall/mine", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isAnswered: true, testimony }),
    });
    if (!response.ok) {
      const data = await response.json();
      setMessage(data.error || "Could not update.");
      return;
    }
    await load();
  }

  return (
    <section className="space-y-6">
      <Link href="/miracle-wall" className="text-sm font-semibold text-clay-700 underline">
        ← Miracle Wall
      </Link>
      {message ? <p className="text-sm text-clay-700">{message}</p> : null}
      {loading ? <p>Loading…</p> : null}
      <ul className="space-y-4">
        {requests.map((item) => (
          <li key={item.id} className="rounded-2xl border p-5">
            <p className="text-xs text-night-500">
              {MIRACLE_WALL_VISIBILITY_LABELS[item.visibility]} ·{" "}
              {MIRACLE_WALL_MODERATION_LABELS[item.moderationStatus]}
            </p>
            <p className="mt-2 whitespace-pre-wrap">{item.body}</p>
            {item.moderationStatus === "approved" && !item.isAnswered ? (
              <div className="mt-4 space-y-2">
                <textarea
                  rows={2}
                  className="w-full rounded-xl border px-3 py-2"
                  placeholder="Testimony (optional)"
                  value={testimonyDraft[item.id] ?? ""}
                  onChange={(e) =>
                    setTestimonyDraft((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="min-h-11 rounded-xl bg-premium-navy px-4 py-2 text-sm font-semibold text-white"
                  onClick={() => void markAnswered(item.id)}
                >
                  Mark as answered
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
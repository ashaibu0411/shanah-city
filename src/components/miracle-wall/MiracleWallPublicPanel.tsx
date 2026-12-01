"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { MiracleWallPublicRecord } from "@/lib/miracle-wall-types";

export function MiracleWallPublicPanel({ signedIn }: { signedIn: boolean }) {
  const [requests, setRequests] = useState<MiracleWallPublicRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const wallRes = await fetch("/api/miracle-wall");
      const wallData = await wallRes.json();
      if (!wallRes.ok) throw new Error(wallData.error || "Could not load wall.");
      setRequests(wallData.requests ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load wall.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function togglePraying(id: string) {
    if (!signedIn) {
      window.location.href = `/sign-in?next=${encodeURIComponent("/miracle-wall")}`;
      return;
    }
    const response = await fetch(`/api/miracle-wall/${encodeURIComponent(id)}/pray`, {
      method: "POST",
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error || "Could not update.");
      return;
    }
    setRequests((prev) =>
      prev.map((row) =>
        row.id === id
          ? { ...row, viewerIsPraying: data.praying, prayingCount: data.prayingCount }
          : row,
      ),
    );
  }

  return (
    <section className="space-y-8" data-testid="miracle-wall-public">
      <div className="flex flex-wrap gap-3">
        <Link
          href="/miracle-wall/submit"
          className="inline-flex min-h-11 items-center rounded-xl bg-clay-600 px-5 py-2.5 font-semibold text-white hover:bg-clay-700"
        >
          Submit a prayer request
        </Link>
        {signedIn ? (
          <Link
            href="/miracle-wall/my"
            className="inline-flex min-h-11 items-center rounded-xl border border-night-200 bg-white px-5 py-2.5 font-semibold text-night-900 dark:border-night-700 dark:bg-night-900 dark:text-sand-100"
          >
            My prayers
          </Link>
        ) : (
          <Link
            href="/sign-in?next=/miracle-wall/my"
            className="inline-flex min-h-11 items-center rounded-xl border border-night-200 px-5 py-2.5 font-semibold"
          >
            Sign in for My prayers
          </Link>
        )}
      </div>
      {message ? <p className="text-sm text-clay-700">{message}</p> : null}
      {loading ? <p className="text-night-600">Loading prayer wall…</p> : null}
      {!loading && requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-night-200 bg-sand-50 p-8 text-center dark:border-night-700 dark:bg-night-900/40">
          <p className="font-display text-lg">The wall is quiet for now</p>
          <p className="mt-2 text-sm text-night-600">
            Approved requests appear here after Prayer Warrior review.
          </p>
        </div>
      ) : null}
      <ul className="space-y-4">
        {requests.map((item) => (
          <li key={item.id} className="rounded-2xl border border-night-100 bg-white p-5 shadow-app-sm dark:border-night-800 dark:bg-night-900">
            <p className="text-sm text-night-600">{item.displayName}</p>
            <p className="mt-2 whitespace-pre-wrap">{item.body}</p>
            <button
              type="button"
              onClick={() => void togglePraying(item.id)}
              className="mt-4 min-h-11 rounded-xl border border-night-200 px-4 py-2 text-sm font-semibold"
              aria-pressed={item.viewerIsPraying}
            >
              {item.viewerIsPraying ? "Praying" : "I'm praying"} · {item.prayingCount}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
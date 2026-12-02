"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { MiracleWallPublicRecord } from "@/lib/miracle-wall-types";

type Tab = "wall" | "answered" | "testimonies";

function categoryLabel(item: MiracleWallPublicRecord) {
  if (item.isAnswered && item.testimony) return "Testimony";
  if (item.isAnswered) return "Answered";
  if (item.visibility === "anonymous") return "Anonymous";
  return "Prayer";
}

export function MiracleWallPublicPanel({ signedIn }: { signedIn: boolean }) {
  const [tab, setTab] = useState<Tab>("wall");
  const [requests, setRequests] = useState<MiracleWallPublicRecord[]>([]);
  const [testimonies, setTestimonies] = useState<MiracleWallPublicRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [wallRes, testimonyRes] = await Promise.all([
        fetch("/api/miracle-wall"),
        fetch("/api/miracle-wall?view=testimonies"),
      ]);
      const wallData = await wallRes.json();
      const testimonyData = await testimonyRes.json();
      if (!wallRes.ok) throw new Error(wallData.error || "Could not load wall.");
      setRequests(wallData.requests ?? []);
      setTestimonies(testimonyData.testimonies ?? []);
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

  const activeWall = requests.filter((r) => !r.isAnswered);
  const answered = requests.filter((r) => r.isAnswered && !r.testimony);
  const show =
    tab === "wall" ? activeWall : tab === "answered" ? answered : testimonies;

  return (
    <section id="prayer-wall" className="space-y-6" data-testid="miracle-wall-public">
      <div
        className="flex flex-wrap gap-2 border-b border-night-900/10 pb-2 dark:border-white/15"
        role="tablist"
        aria-label="Miracle Wall sections"
      >
        {(
          [
            { id: "wall" as const, label: "Prayer Wall" },
            { id: "answered" as const, label: "Answered Prayers" },
            { id: "testimonies" as const, label: "Testimonies" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${
              tab === item.id
                ? "bg-[#10264a] text-sand-50 dark:bg-sand-100 dark:text-night-900"
                : "bg-sand-100 text-night-700 dark:bg-night-800 dark:text-sand-100"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/miracle-wall/submit?kind=testimony"
          className="inline-flex min-h-11 items-center rounded-xl bg-[#10264a] px-4 text-sm font-semibold text-sand-50"
        >
          Share a testimony
        </Link>
        {signedIn ? (
          <Link
            href="/miracle-wall/my"
            className="inline-flex min-h-11 items-center rounded-xl border border-night-200 px-4 text-sm font-semibold dark:border-night-700"
          >
            My prayers
          </Link>
        ) : (
          <Link
            href="/sign-in?next=/miracle-wall/my"
            className="inline-flex min-h-11 items-center rounded-xl border border-night-200 px-4 text-sm font-semibold"
          >
            Sign in
          </Link>
        )}
      </div>

      {message ? <p className="text-sm text-clay-700 dark:text-clay-300">{message}</p> : null}
      {loading ? <p className="text-night-600 dark:text-sand-300">Loading…</p> : null}

      {!loading && show.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-night-200 bg-sand-50 p-8 text-center dark:border-night-700 dark:bg-night-900/40">
          <p className="font-display text-lg text-night-900 dark:text-sand-50">
            {tab === "wall"
              ? "Prayers will appear here after review"
              : tab === "answered"
                ? "No answered prayers published yet"
                : "No testimonies published yet"}
          </p>
        </div>
      ) : null}

      <ul className="space-y-4">
        {show.map((item) => (
          <li
            key={item.id}
            className="rounded-2xl border border-night-100 bg-white p-5 shadow-app-sm dark:border-night-800 dark:bg-night-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-night-800 dark:text-sand-100">{item.displayName}</p>
              <span className="rounded-full bg-sand-100 px-2.5 py-1 text-xs font-semibold text-night-700 dark:bg-night-800 dark:text-sand-200">
                {categoryLabel(item)}
              </span>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-night-800 dark:text-sand-100">
              {item.testimony && tab === "testimonies" ? item.testimony : item.body}
            </p>
            {tab === "wall" ? (
              <button
                type="button"
                onClick={() => void togglePraying(item.id)}
                className="mt-4 min-h-11 rounded-xl border border-night-200 px-4 py-2 text-sm font-semibold dark:border-night-600 dark:text-sand-100"
                aria-pressed={item.viewerIsPraying}
              >
                {item.viewerIsPraying ? "Praying" : "I'm praying"} · {item.prayingCount}
              </button>
            ) : (
              <p className="mt-4 text-sm font-semibold text-clay-700 dark:text-clay-300" aria-label="Praise God">
                Praise God
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
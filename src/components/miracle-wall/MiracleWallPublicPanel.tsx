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
    <section className="space-y-5" data-testid="miracle-wall-public">
      <div
        className="flex gap-5 overflow-x-auto border-b border-[#10264a]/15"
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
            className="miracle-tab"
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/miracle-wall/submit?kind=testimony" className="miracle-btn-primary">
          Share a testimony
        </Link>
        {signedIn ? (
          <Link href="/miracle-wall/my" className="miracle-btn-secondary">
            My prayers
          </Link>
        ) : (
          <Link href="/sign-in?next=/miracle-wall/my" className="miracle-btn-secondary">
            Sign in
          </Link>
        )}
      </div>

      {message ? <p className="text-sm font-semibold text-[#8a3b28]">{message}</p> : null}
      {loading ? <p className="text-[#5c5348]">Loading the wall…</p> : null}

      {!loading && show.length === 0 ? (
        <div className="rounded-2xl bg-[#f7f3ea] px-5 py-8 text-center">
          <p className="font-display text-2xl text-[#10264a]">
            {tab === "wall"
              ? "The wall is ready for prayer"
              : tab === "answered"
                ? "Answered prayers will gather here"
                : "Testimonies will gather here"}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#5c5348]">
            {tab === "wall"
              ? "Share a request. Prayer Warriors review it before it appears, and confidential requests stay off this wall."
              : tab === "answered"
                ? "When a published prayer is marked answered, it moves here."
                : "A testimony appears only after it is reviewed and approved."}
          </p>
          <Link
            href={tab === "testimonies" ? "/miracle-wall/submit?kind=testimony" : "/miracle-wall/submit"}
            className="miracle-btn-primary mt-5"
          >
            {tab === "testimonies" ? "Share a testimony" : "Share a prayer request"}
          </Link>
        </div>
      ) : null}

      <ul className="space-y-4">
        {show.map((item) => (
          <li
            key={item.id}
            className="rounded-2xl border border-[#10264a]/10 bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#10264a]">{item.displayName}</p>
              <span className="rounded-full bg-[#f7f3ea] px-2.5 py-1 text-xs font-semibold text-[#10264a]">
                {categoryLabel(item)}
              </span>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-[#10264a]">
              {item.testimony && tab === "testimonies" ? item.testimony : item.body}
            </p>
            {tab === "wall" ? (
              <button
                type="button"
                onClick={() => void togglePraying(item.id)}
                className={item.viewerIsPraying ? "miracle-btn-primary mt-4" : "miracle-btn-secondary mt-4"}
                aria-pressed={item.viewerIsPraying}
              >
                {item.viewerIsPraying ? "Praying" : "I'm praying"} · {item.prayingCount}
              </button>
            ) : (
              <p className="mt-4 text-sm font-semibold text-[#0d3d63]">Praise God</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
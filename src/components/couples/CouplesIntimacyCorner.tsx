"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Corner = {
  enabled: boolean;
  open: boolean;
  mine: string;
  partner: string;
  message: string;
};

export function CouplesIntimacyCorner() {
  const [corner, setCorner] = useState<Corner | null>(null);
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/couples/intimacy")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not open Intimacy Corner.");
        setCorner(data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open Intimacy Corner."));
  }, []);

  async function choose(status: string) {
    setError("");
    const response = await fetch("/api/couples/intimacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, adultConfirmed: adult }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Could not save your choice.");
      return;
    }
    setCorner(data);
  }

  return (
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="sticky top-0 z-30 flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-[var(--couples-page-padding)] py-3 text-white">
        <Link href="/couples/marriage" className="flex h-11 w-11 items-center justify-center text-2xl" aria-label="Back">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">Intimacy Corner</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">
        <p className="text-sm leading-relaxed">{corner?.message ?? "This section is not open."}</p>
        {error ? <p className="mt-3 text-sm">{error}</p> : null}
        {corner ? (
          <div className="mt-4 rounded-2xl bg-[var(--couples-surface)] p-4 ring-1 ring-[var(--couples-border)]">
            <p className="text-sm">Your choice: {corner.mine}</p>
            <p className="mt-1 text-sm">Your spouse: {corner.partner}</p>
            <p className="mt-3 text-sm text-[var(--couples-muted)]">
              {corner.enabled && corner.open ? "The section is open." : "No cards are shown until this section is reviewed and approved."}
            </p>
            <label className="mt-4 flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} />
              I am an adult and I am deciding for myself
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="min-h-11 rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white" onClick={() => void choose("opted-in")}>
                Opt in
              </button>
              <button type="button" className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-[var(--couples-border)]" onClick={() => void choose("declined")}>
                Decline
              </button>
              <button type="button" className="min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-[var(--couples-border)]" onClick={() => void choose("withdrawn")}>
                Withdraw
              </button>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}

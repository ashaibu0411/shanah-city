"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Corner = {
  enabled: boolean;
  open: boolean;
  mine: string;
  availableToBoth: boolean;
  message: string;
};

const CHOICE: Record<string, string> = {
  unset: "You have not chosen yet",
  "opted-in": "You would like to take part when this opens",
  declined: "You have declined",
  withdrawn: "You have withdrawn",
};

export function CouplesIntimacyCorner() {
  const [corner, setCorner] = useState<Corner | null>(null);
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/couples/intimacy", { cache: "no-store" })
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
    <div className="couples-hub-page couples-hub-typography">
      <header className="couples-page-header">
        <Link href="/couples/marriage" aria-label="Back">‹</Link>
        <h1 className="truncate text-[1.05rem] font-semibold">Intimacy Corner</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="mx-auto w-full max-w-lg px-[var(--couples-page-padding)] py-5">
        <p className="text-sm font-semibold text-[var(--couples-blush)]">Under review</p>
        <h2 className="mt-1 font-[family-name:var(--font-couples-display)] text-2xl font-semibold leading-tight">Closer Together</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--couples-muted)]">A private place for affection, honest conversation, and the trust that keeps a marriage kind. It is not open yet.</p>
        <ul className="mt-4 space-y-2 text-sm leading-relaxed">
          <li>Affection and romance, without spectacle.</li>
          <li>Meaningful conversations you choose together.</li>
          <li>Emotional connection, trust, and mutual respect.</li>
        </ul>
        <p className="mt-4 text-sm leading-relaxed">{corner?.message ?? "This section stays closed while it is under review."}</p>
        {error ? <p className="mt-3 text-sm" role="alert">{error}</p> : null}
        {corner ? (
          <div className="mt-5 border-t border-[var(--couples-border)] pt-4">
            <p className="text-sm font-semibold">Your choice</p>
            <p className="mt-1 text-sm">{CHOICE[corner.mine] ?? "You have not chosen yet"}</p>
            <p className="mt-3 text-sm text-[var(--couples-muted)]">
              {corner.availableToBoth ? "Available to both of you." : "Not available to both of you yet."}
            </p>
            <label className="mt-4 flex min-h-11 items-start gap-3 text-sm">
              <input className="mt-1" type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} />
              I am an adult and I am deciding for myself
            </label>
            <div className="mt-3 grid grid-cols-1 gap-2">
              <button type="button" className="min-h-11 rounded-xl bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white" onClick={() => void choose("opted-in")}>I want to take part when this opens</button>
              <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] px-4 text-sm font-semibold" onClick={() => void choose("declined")}>Not for me</button>
              <button type="button" className="min-h-11 rounded-xl px-4 text-sm font-semibold" onClick={() => void choose("withdrawn")}>Withdraw my choice</button>
            </div>
            <p className="mt-3 text-sm text-[var(--couples-muted)]">You can change your mind. No cards are shown while this section is under review.</p>
          </div>
        ) : null}
      </main>
    </div>
  );
}

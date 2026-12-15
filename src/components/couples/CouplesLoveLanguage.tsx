"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Profile = {
  note: string;
  mine: { words: string; shareWithSpouse: boolean };
  partner: { words: string } | null;
};

export function CouplesLoveLanguage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [words, setWords] = useState("");
  const [share, setShare] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/couples/love-language");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not open this page.");
    setProfile(data);
    setWords(data.mine?.words ?? "");
    setShare(Boolean(data.mine?.shareWithSpouse));
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not open this page."));
  }, [load]);

  return (
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="sticky top-0 z-30 flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-[var(--couples-page-padding)] text-white couples-page-header">
        <Link href="/couples/marriage" className="flex h-11 w-11 items-center justify-center text-2xl" aria-label="Back">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">Love language</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">
        <p className="text-base leading-relaxed">{profile?.note ?? "These are words you choose. They are not a diagnosis."}</p>
        {error ? <p className="mt-3 text-sm">{error}</p> : null}
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            void fetch("/api/couples/love-language", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ words, shareWithSpouse: share }),
            })
              .then(async (response) => {
                const data = await response.json();
                if (!response.ok) throw new Error(data.error ?? "Could not save.");
                setProfile(data);
              })
              .catch((err) => setError(err instanceof Error ? err.message : "Could not save."))
              .finally(() => setBusy(false));
          }}
        >
          <label className="text-sm font-semibold">
            How I like to give and receive care
            <textarea className="mt-1 min-h-32 w-full rounded-xl border border-[var(--couples-border)] bg-white px-3 py-2 text-base" value={words} onChange={(event) => setWords(event.target.value)} />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={share} onChange={(event) => setShare(event.target.checked)} />
            Let my spouse read this
          </label>
          <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white disabled:opacity-50">
            Save
          </button>
        </form>
        <section className="mt-6">
          <h2 className="text-base font-semibold">From your spouse</h2>
          <p className="mt-2 text-base leading-relaxed">
            {profile?.partner ? profile.partner.words : "Your spouse has not chosen to share this."}
          </p>
        </section>
      </main>
    </div>
  );
}

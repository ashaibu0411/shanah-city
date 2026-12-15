"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CouplesPrimaryButton, CouplesSecondaryButton } from "@/components/couples/design-system";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";
import type {
  CoupleScriptureFavoriteRecord,
  CoupleScriptureReflectionRecord,
} from "@/lib/couple-growing-types";

type ScriptureOfDay = {
  reference: string;
  translation: string;
  text: string | null;
  unavailable: boolean;
};

type WeeklyPlan = {
  id: string;
  title: string;
  cursor: number;
  references: string[];
};

export function CouplesGrowingScripture() {
  const [scripture, setScripture] = useState<ScriptureOfDay | null>(null);
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlan | null>(null);
  const [favorites, setFavorites] = useState<CoupleScriptureFavoriteRecord[]>([]);
  const [reflections, setReflections] = useState<CoupleScriptureReflectionRecord[]>([]);
  const [reflection, setReflection] = useState("");
  const [shareWithSpouse, setShareWithSpouse] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/couples/growing?view=scripture");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load Scripture Together.");
    setScripture(data.scriptureOfTheDay ?? null);
    setWeeklyPlan(data.weeklyPlan ?? null);
    setFavorites(data.favorites ?? []);
    setReflections(data.reflections ?? []);
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load."));
  }, [load]);

  async function post(action: string, body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/couples/growing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...body }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      setNotice("Saved privately in your couple space.");
      await load();
      if (action === "scripture-reflect") setReflection("");
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  const meditationRef =
    weeklyPlan?.references[weeklyPlan.cursor % weeklyPlan.references.length] ?? null;

  return (
    <div className={`${couplesHubPremium.page} couples-hub-typography min-h-full`}>
      <header className="couples-page-header">
        <Link
          href="/couples/marriage/growing"
          className="flex h-11 w-11 items-center justify-center text-2xl"
          aria-label="Back"
        >
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center font-[family-name:var(--font-couples-display)] text-[1.05rem] font-semibold">
          Scripture Together
        </h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="mx-auto grid w-full max-w-lg gap-5 px-[var(--couples-page-padding)] pb-28 pt-4">
        {error ? <p className="text-sm">{error}</p> : null}

        {scripture ? (
          <section className="rounded-[1.35rem] bg-white p-5 ring-1 ring-[var(--couples-border)]">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-blush)]">
              Scripture of the day · {scripture.translation}
            </p>
            <h2 className="mt-2 font-[family-name:var(--font-couples-display)] text-xl font-semibold">
              {scripture.reference}
            </h2>
            {scripture.text ? (
              <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-[var(--couples-text)]">
                {scripture.text}
              </p>
            ) : (
              <p className="mt-3 text-sm text-[var(--couples-muted)]">
                Passage text is temporarily unavailable. Open your Bible to {scripture.reference}.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <CouplesPrimaryButton
                disabled={busy}
                onClick={() => void post("scripture-advance", {})}
              >
                Mark my reading
              </CouplesPrimaryButton>
              <CouplesSecondaryButton
                disabled={busy}
                onClick={() =>
                  void post("scripture-favorite", {
                    reference: scripture.reference,
                    translation: scripture.translation,
                    note: "Marriage Scripture of the day",
                    shared: true,
                  })
                }
              >
                Favorite
              </CouplesSecondaryButton>
            </div>
          </section>
        ) : null}

        {weeklyPlan && meditationRef ? (
          <section className="rounded-[1.35rem] bg-[color-mix(in_srgb,var(--couples-blush)_10%,white)] p-5 ring-1 ring-[var(--couples-border)]">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Weekly Scripture meditation
            </p>
            <p className="mt-2 font-semibold text-[var(--couples-text)]">{meditationRef}</p>
            <p className="mt-1 text-sm text-[var(--couples-muted)]">
              Independent progress — your spouse keeps their own place in the plan.
            </p>
          </section>
        ) : null}

        <section className="rounded-[1.35rem] bg-white p-5 ring-1 ring-[var(--couples-border)]">
          <h3 className="font-semibold text-[var(--couples-text)]">Personal reflection</h3>
          <p className="mt-1 text-sm text-[var(--couples-muted)]">
            Private by default. Share with your spouse only if you choose.
          </p>
          <textarea
            value={reflection}
            onChange={(event) => setReflection(event.target.value)}
            rows={4}
            className="mt-3 w-full rounded-2xl border border-[var(--couples-border)] bg-[var(--couples-bg)] px-3 py-3 text-sm"
            placeholder="What is the Lord speaking to you today?"
          />
          <label className="mt-3 flex items-center gap-2 text-sm text-[var(--couples-muted)]">
            <input
              type="checkbox"
              checked={shareWithSpouse}
              onChange={(event) => setShareWithSpouse(event.target.checked)}
            />
            Share this reflection with my spouse
          </label>
          <div className="mt-3">
            <CouplesPrimaryButton
              disabled={busy || !scripture || !reflection.trim()}
              onClick={() =>
                void post("scripture-reflect", {
                  reference: scripture?.reference,
                  translation: scripture?.translation,
                  body: reflection,
                  shared: shareWithSpouse,
                })
              }
            >
              Save reflection
            </CouplesPrimaryButton>
          </div>
        </section>

        {favorites.length ? (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Favorite marriage Scriptures
            </h3>
            <ul className="mt-3 grid gap-2">
              {favorites.map((item) => (
                <li
                  key={item.id}
                  className="rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-[var(--couples-border)]"
                >
                  <p className="font-semibold">{item.reference}</p>
                  {item.note ? <p className="mt-1 text-[var(--couples-muted)]">{item.note}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {reflections.length ? (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Reflections
            </h3>
            <ul className="mt-3 grid gap-2">
              {reflections.map((item) => (
                <li
                  key={item.id}
                  className="rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-[var(--couples-border)]"
                >
                  <p className="text-xs uppercase tracking-[0.12em] text-[var(--couples-blush)]">
                    {item.reference} · {item.shared ? "Shared" : "Private"}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap leading-relaxed">{item.body}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {notice ? <p className="text-sm text-[var(--couples-muted)]">{notice}</p> : null}
      </main>
    </div>
  );
}

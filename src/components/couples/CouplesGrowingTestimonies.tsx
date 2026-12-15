"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CouplesPrimaryButton } from "@/components/couples/design-system";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";
import {
  TESTIMONY_CATEGORIES,
  type CoupleSpiritualTestimonyCategory,
  type CoupleSpiritualTestimonyRecord,
} from "@/lib/couple-growing-types";

export function CouplesGrowingTestimonies() {
  const [items, setItems] = useState<CoupleSpiritualTestimonyRecord[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<CoupleSpiritualTestimonyCategory>("answered-prayer");
  const [privacy, setPrivacy] = useState<"personal" | "couple">("couple");
  const [photoKey, setPhotoKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/couples/growing?view=testimonies");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load testimonies.");
    setItems(data.items ?? []);
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load."));
  }, [load]);

  async function createTestimony() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/couples/growing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "testimony-save",
          title,
          body,
          category,
          privacy,
          photoKey: photoKey.trim() || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save testimony.");
      setTitle("");
      setBody("");
      setPhotoKey("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFavorite(item: CoupleSpiritualTestimonyRecord) {
    const response = await fetch("/api/couples/growing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "testimony-save",
        id: item.id,
        title: item.title,
        body: item.body,
        category: item.category,
        privacy: item.privacy,
        dateKey: item.dateKey,
        photoKey: item.photoKey,
        sourcePrayerId: item.sourcePrayerId,
        favorite: !item.favorite,
      }),
    });
    if (response.ok) await load();
  }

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
          Our Testimonies
        </h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="mx-auto grid w-full max-w-lg gap-5 px-[var(--couples-page-padding)] pb-28 pt-4">
        <p className="text-sm leading-relaxed text-[var(--couples-muted)]">
          Private couple journal. Never published to the church community automatically.
        </p>

        <section className="rounded-[1.35rem] bg-white p-5 ring-1 ring-[var(--couples-border)]">
          <h2 className="font-semibold">Record a testimony</h2>
          <label className="mt-3 block text-sm">
            Category
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as CoupleSpiritualTestimonyCategory)}
              className="mt-1 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-bg)] px-3 py-2"
            >
              {TESTIMONY_CATEGORIES.map((value) => (
                <option key={value.id} value={value.id}>
                  {value.label}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block text-sm">
            Title
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-bg)] px-3 py-2"
            />
          </label>
          <label className="mt-3 block text-sm">
            Story
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={5}
              className="mt-1 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-bg)] px-3 py-2"
            />
          </label>
          <label className="mt-3 block text-sm">
            Photo URL (optional)
            <input
              value={photoKey}
              onChange={(event) => setPhotoKey(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-bg)] px-3 py-2"
              placeholder="https://..."
            />
          </label>
          <label className="mt-3 block text-sm">
            Visibility
            <select
              value={privacy}
              onChange={(event) => setPrivacy(event.target.value as "personal" | "couple")}
              className="mt-1 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-bg)] px-3 py-2"
            >
              <option value="couple">Shared with spouse</option>
              <option value="personal">Private to me</option>
            </select>
          </label>
          <div className="mt-4">
            <CouplesPrimaryButton
              disabled={busy || !title.trim() || !body.trim()}
              onClick={() => void createTestimony()}
            >
              Save testimony
            </CouplesPrimaryButton>
          </div>
        </section>

        {error ? <p className="text-sm">{error}</p> : null}

        <ul className="grid gap-3">
          {items.map((item) => {
            const label =
              TESTIMONY_CATEGORIES.find((entry) => entry.id === item.category)?.label ?? item.category;
            return (
              <li key={item.id} className="rounded-[1.35rem] bg-white p-4 ring-1 ring-[var(--couples-border)]">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--couples-blush)]">
                  {label} · {item.privacy === "personal" ? "Private" : "Shared"}
                  {item.favorite ? " · Favorite" : ""}
                </p>
                <h3 className="mt-1 font-semibold text-[var(--couples-text)]">{item.title}</h3>
                <p className="mt-1 text-xs text-[var(--couples-muted)]">{item.dateKey}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{item.body}</p>
                {item.photoKey ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.photoKey} alt="" className="mt-3 max-h-48 w-full rounded-xl object-cover" />
                ) : null}
                <button
                  type="button"
                  className="mt-3 text-sm font-semibold text-[var(--couples-midnight)]"
                  onClick={() => void toggleFavorite(item)}
                >
                  {item.favorite ? "Remove favorite" : "Favorite"}
                </button>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}

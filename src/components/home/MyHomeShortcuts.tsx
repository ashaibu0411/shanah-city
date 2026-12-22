"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AppNavIconGlyph } from "@/components/home/premium/PremiumHomeIcons";
import type { HomeShortcut, ShortcutView } from "@/lib/home-shortcuts";

const iconStyle = "h-5 w-5";
const controlStyle = "inline-flex min-h-[44px] items-center justify-center rounded-lg px-3 text-sm font-semibold text-[#72520c] hover:bg-[#fff0bd] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b762d] disabled:opacity-50 dark:text-[#ffe58f] dark:hover:bg-[#40371c]";

function ShortcutTile({ item, pinned = false }: { item: HomeShortcut; pinned?: boolean }) {
  return (
    <Link href={item.path} className="flex min-h-[68px] min-w-0 items-center gap-2 rounded-xl border border-[#e5dbca] bg-[#fffdf8] px-2.5 py-2.5 text-[#2d2418] transition hover:border-[#9b762d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b762d] dark:border-[#465064] dark:bg-[#1d2635] dark:text-[#f7f5f0]">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ffe58f] text-[#33250b]">
        <AppNavIconGlyph href={item.iconPath} className={iconStyle} />
      </span>
      <span className="min-w-0 flex-1 break-words text-[13px] font-semibold leading-snug sm:text-sm">{item.label}</span>
      {pinned && <span aria-label="Pinned" className="shrink-0 text-xs text-[#86620f] dark:text-[#ffe58f]">★</span>}
    </Link>
  );
}

function MemberShortcuts({ userId }: { userId: string }) {
  const [view, setView] = useState<ShortcutView | null>(null);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState("");

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/home/shortcuts", { cache: "no-store", credentials: "same-origin", signal });
      if (!res.ok) throw new Error("Could not load your shortcuts.");
      setView(await res.json() as ShortcutView);
      setError("");
    } catch {
      if (!signal?.aborted) setError("Could not load shortcuts. Try again.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh, userId]);

  async function change(item: HomeShortcut, pinned: boolean) {
    if (pending) return;
    setPending(item.path);
    setError("");
    try {
      const res = await fetch("/api/home/shortcuts", {
        method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ path: item.path, action: pinned ? "unpin" : "pin" }),
      });
      if (!res.ok) throw new Error("Could not save that shortcut.");
      setView(await res.json() as ShortcutView);
    } catch {
      setError("Could not save the shortcut. Try again.");
      void refresh();
    } finally { setPending(null); }
  }

  if (!view && !error) return null;
  const pinned = new Set(view?.pinned.map(item => item.path) ?? []);
  const tiles = view ? [...view.pinned, ...view.suggested] : [];
  const visible = showAll ? tiles : tiles.slice(0, 6);
  const choices = view?.options.filter(item => item.label.toLowerCase().includes(search.trim().toLowerCase())) ?? [];

  return (
    <section aria-label="My Shortcuts" data-testid="my-home-shortcuts" className="mx-4 my-3 min-w-0 rounded-2xl border border-[#e5dbca] bg-white p-3 text-[#2d2418] dark:border-[#374151] dark:bg-[#141d2c] dark:text-[#f7f5f0] sm:mx-6 sm:p-4 lg:mx-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">My Shortcuts</h2>
        {view && <button type="button" aria-expanded={editing} aria-controls="home-shortcut-editor" onClick={() => { setEditing(value => !value); setSearch(""); }} className={controlStyle}>{editing ? "Done" : "Edit shortcuts"}</button>}
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error} {!view && <button type="button" className={controlStyle} onClick={() => void refresh()}>Retry</button>}</p>}
      {!!view && <>
        {!tiles.length && !editing && <p className="mb-2 text-sm text-[#62594b] dark:text-[#d1d5db]">Pin the pages you use most to open them in one tap.</p>}
        {!!visible.length && <div data-testid="home-shortcuts-grid" className="grid grid-cols-1 gap-2 min-[390px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">{visible.map(item => <ShortcutTile key={item.path} item={item} pinned={pinned.has(item.path)} />)}</div>}
        {tiles.length > 6 && <button type="button" className={controlStyle} onClick={() => setShowAll(value => !value)}>{showAll ? "Show fewer" : "View all shortcuts"}</button>}
        {!editing && !!view.suggested.length && <p className="mt-2 text-xs text-[#62594b] dark:text-[#d1d5db]">Suggested for you • Pin your favorites in Edit shortcuts.</p>}
        {!editing && !!view.recent.length && <div className="mt-3 border-t border-[#e5dbca] pt-3 dark:border-[#465064]"><h3 className="mb-1 text-xs font-semibold text-[#62594b] dark:text-[#d1d5db]">Recently visited</h3>
          <div className="flex flex-wrap gap-x-4 gap-y-1">{view.recent.map(item => <Link key={item.path} href={item.path} className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium underline decoration-[#b9a66b] underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#9b762d]"><AppNavIconGlyph href={item.iconPath} className="h-4 w-4" />{item.label}</Link>)}</div>
        </div>}
        {editing && <div id="home-shortcut-editor" className="mt-3 border-t border-[#e5dbca] pt-3 dark:border-[#465064]">
          <label htmlFor="home-shortcut-search" className="sr-only">Find a shortcut</label>
          <input id="home-shortcut-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Find a ministry or page" className="mb-2 min-h-[44px] w-full rounded-lg border border-[#c8bcaa] bg-[#fffdf8] px-3 text-[16px] text-[#2d2418] dark:border-[#465064] dark:bg-[#1d2635] dark:text-[#f7f5f0]" />
          <ul className="max-h-[360px] overflow-y-auto divide-y divide-[#e5dbca] dark:divide-[#465064]">{choices.map(item => {
            const selected = pinned.has(item.path);
            return <li key={item.path} className="flex min-w-0 items-center justify-between gap-2 py-1">
              <span className="flex min-w-0 items-center gap-2 text-sm font-medium"><AppNavIconGlyph href={item.iconPath} className="h-5 w-5 shrink-0" /><span className="break-words">{item.label}</span></span>
              <button type="button" disabled={pending !== null} aria-pressed={selected} aria-label={(selected ? "Unpin " : "Pin ") + item.label} onClick={() => void change(item, selected)} className={controlStyle + " shrink-0"}>{pending === item.path ? "Saving…" : selected ? "★ Pinned" : "☆ Pin"}</button>
            </li>;
          })}</ul>
          {!choices.length && <p className="py-2 text-sm">No matching pages.</p>}
          <p className="mt-3 text-xs text-[#62594b] dark:text-[#d1d5db]">Pinned shortcuts save to your account. Recent and frequent suggestions use eligible page visits, not messages or page content.</p>
        </div>}
      </>}
    </section>
  );
}

export function MyHomeShortcuts() {
  const { user, loading } = useAuth();
  if (loading || !user) return null;
  return <MemberShortcuts key={user.id} userId={user.id} />;
}

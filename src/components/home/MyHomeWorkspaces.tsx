"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AppNavIconGlyph } from "@/components/home/premium/PremiumHomeIcons";
import type { HomeWorkspace } from "@/lib/home-workspaces-server";

function WorkspaceLink({ item }: { item: HomeWorkspace }) {
  return (<li>
          <Link href={item.path} prefetch={false} className="flex min-h-[64px] min-w-0 items-center gap-3 rounded-lg px-1 py-2 hover:bg-[var(--sc-warm-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b762d]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--sc-home-champagne)] text-[#33250b]">
              <AppNavIconGlyph href={item.iconPath} className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-semibold">{item.label}</span>
              <span className="block break-words text-xs leading-relaxed text-[#62594b] dark:text-[#d1d5db]">{item.description}</span>
            </span>
            <span aria-hidden="true" className="shrink-0 text-lg text-[var(--sc-warm-accent)]">›</span>
          </Link>
        </li>);
}

function WorkspaceList() {
  const [items, setItems] = useState<HomeWorkspace[]>([]);
  useEffect(() => {
    let controller: AbortController | undefined;
    const refresh = async () => {
      controller?.abort();
      const active = new AbortController();
      controller = active;
      try {
        const response = await fetch("/api/home/workspaces", { credentials: "same-origin", cache: "no-store", signal: active.signal });
        if (!response.ok) throw new Error("Workspaces unavailable");
        const data = await response.json() as { workspaces: HomeWorkspace[] };
        if (!active.signal.aborted) setItems(data.workspaces);
      } catch {
        if (!active.signal.aborted) setItems([]);
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { controller?.abort(); window.removeEventListener("focus", refresh); };
  }, []);
  if (!items.length) return null;
  return (
    <section aria-label="My Workspaces" data-testid="my-home-workspaces" className="mx-4 my-3 min-w-0 rounded-2xl border border-[#e5dbca] bg-white p-3 text-[#2d2418] dark:border-[#374151] dark:bg-[#141d2c] dark:text-[#f7f5f0] sm:mx-6 sm:p-4 lg:mx-8">
      <h2 className="mb-1 text-lg font-semibold tracking-tight">My Workspaces</h2>
      <ul className="divide-y divide-[#e5dbca] dark:divide-[#465064]">
        {items.filter(item => !item.section).map(item => <WorkspaceLink key={item.path} item={item} />)}
        {items.some(item => item.section === "departments") && <li>
          <details className="group">
            <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 rounded-lg px-1 py-2 hover:bg-[var(--sc-warm-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b762d] [&::-webkit-details-marker]:hidden">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--sc-home-champagne)] text-[#33250b]">
                <AppNavIconGlyph href="/groups" className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold">Department workspaces</span>
                <span className="block break-words text-xs leading-relaxed text-[#62594b] dark:text-[#d1d5db]">Open assigned departments or review your roles</span>
              </span>
              <span aria-hidden="true" className="shrink-0 text-lg text-[var(--sc-warm-accent)] group-open:rotate-90">›</span>
            </summary>
            <ul className="ml-3 divide-y divide-[#e5dbca] border-l border-[#e5dbca] pl-2 dark:divide-[#465064] dark:border-[#465064]">
              {items.filter(item => item.section === "departments").map(item => <WorkspaceLink key={item.path} item={item} />)}
            </ul>
          </details>
        </li>}
      </ul>
    </section>
  );
}

export function MyHomeWorkspaces() {
  const { user, loading } = useAuth();
  if (loading || !user) return null;
  return <WorkspaceList key={user.id} />;
}

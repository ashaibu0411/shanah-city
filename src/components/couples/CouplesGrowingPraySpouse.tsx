"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";

/** Deep-link into the prayer altar with spouse intercession preselected. */
export function CouplesGrowingPraySpouse() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/couples/marriage/prayer?category=pray-for-spouse");
  }, [router]);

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
          Pray for My Spouse
        </h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="mx-auto w-full max-w-lg px-[var(--couples-page-padding)] pb-28 pt-8">
        <p className="text-sm text-[var(--couples-muted)]">Opening Our Prayer Altar…</p>
      </main>
    </div>
  );
}

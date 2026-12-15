"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Promo = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  startDate: string;
  endDate: string;
  effectiveEndDate?: string;
};

type Variant = "mobile" | "desktop" | "desktop-porcelain";

function formatRange(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  const opts: Intl.DateTimeFormatOptions = { month: "long", day: "numeric" };
  return `${start.toLocaleDateString("en-US", opts)} – ${end.toLocaleDateString("en-US", opts)}`;
}

export function PrayerFastingHomePromos({ variant }: { variant: Variant }) {
  const [promos, setPromos] = useState<Promo[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/prayer-fasting-programs?view=home")
      .then(async (response) => {
        const data = await response.json();
        if (!cancelled && response.ok) {
          setPromos(Array.isArray(data.programs) ? data.programs : []);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!promos.length) return null;

  return (
    <>
      {promos.map((promo) => {
        const range = formatRange(promo.startDate, promo.effectiveEndDate ?? promo.endDate);
        if (variant === "mobile") {
          return (
            <Link key={promo.id} href={promo.href} className="home-fasting-banner">
              <span className="home-fasting-banner__copy">
                <span className="home-fasting-banner__kicker">{range}</span>
                <span className="home-fasting-banner__title">{promo.title.replace(/^14 Days of /, "")}</span>
              </span>
              <span className="home-fasting-banner__action">Open guide</span>
            </Link>
          );
        }
        if (variant === "desktop-porcelain") {
          return (
            <Link key={promo.id} href={promo.href} className="block rounded-lg bg-[#2D2418] p-6 !text-white">
              <span className="text-xs uppercase tracking-widest">{range}</span>
              <h2 className="mt-2 text-2xl !text-white">{promo.title}</h2>
              <p>Read the complete daily guide →</p>
            </Link>
          );
        }
        return (
          <Link
            key={promo.id}
            href={promo.href}
            className="block rounded-2xl bg-[#122c54] px-6 py-5 text-white"
          >
            <span className="text-xs font-semibold uppercase tracking-widest text-amber-200">{range}</span>
            <h2 className="mt-2 text-2xl font-semibold">{promo.title}</h2>
            <p className="mt-1 text-sm text-slate-200">Read the complete daily guide →</p>
          </Link>
        );
      })}
    </>
  );
}

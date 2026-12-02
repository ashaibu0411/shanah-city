"use client";

import Link from "next/link";
import { Bodoni_Moda, Great_Vibes } from "next/font/google";
import { miracleWallClientEnabled } from "@/lib/miracle-wall-feature";

const miracleScript = Great_Vibes({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const miracleEditorial = Bodoni_Moda({
  weight: "900",
  subsets: ["latin"],
  display: "swap",
});

export function MiracleWallHomeSection({ className = "" }: { className?: string }) {
  if (!miracleWallClientEnabled()) return null;

  return (
    <section className={className} aria-label="Miracle Wall">
      <Link
        href="/miracle-wall"
        className="block rounded-2xl px-5 py-7 text-center text-[#f0e8db] shadow-app-sm sm:px-8 sm:py-9"
        style={{
          background:
            "radial-gradient(ellipse at 50% 40%, #146b92 0%, #10547d 48%, #0d3d63 100%)",
        }}
      >
        <p className={`${miracleScript.className} text-5xl leading-none text-[#f0e8db] sm:text-6xl`}>
          God Can Do
        </p>
        <p
          className={`${miracleEditorial.className} mt-2 text-4xl leading-none tracking-tight text-[#f0e8db] sm:text-5xl`}
        >
          ANYTHING.
        </p>
        <p className="mx-auto mt-4 max-w-md text-sm text-[#f0e8db]/90 sm:text-base">
          No situation is beyond His power. No prayer is beyond His reach.
        </p>
        <span className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#f0e8db] px-5 text-sm font-semibold text-[#0d3d63]">
          Open the Miracle Wall
        </span>
      </Link>
    </section>
  );
}

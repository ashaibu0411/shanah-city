import type { ReactNode } from "react";
import Link from "next/link";
import "./miracle-wall-hero.css";

export function MiracleWallSubpage({
  title,
  lede,
  children,
}: {
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <div className="miracle-wall-subpage mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6">
      <Link href="/miracle-wall" className="miracle-text-link text-sm font-semibold">
        Back to Miracle Wall
      </Link>
      <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-2 max-w-2xl text-base leading-relaxed text-[#5c5348]">{lede}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}

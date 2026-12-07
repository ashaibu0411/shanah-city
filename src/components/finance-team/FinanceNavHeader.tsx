"use client";

import Link from "next/link";
import { useEffect } from "react";

export function useFinanceNavOffset() {
  useEffect(() => {
    const apply = () => {
      const desktop = window.matchMedia("(min-width: 1024px)").matches;
      const el = desktop
        ? document.querySelector(".app-topbar-premium")
        : document.querySelector(".app-mobile-header");
      const height = el instanceof HTMLElement ? Math.ceil(el.getBoundingClientRect().height) : 0;
      document.documentElement.style.setProperty("--fin-nav-top", `${height}px`);
    };
    apply();
    window.addEventListener("resize", apply);
    const observer = new ResizeObserver(apply);
    for (const node of [document.querySelector(".app-mobile-header"), document.querySelector(".app-topbar-premium")]) {
      if (node instanceof HTMLElement) observer.observe(node);
    }
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
      document.documentElement.style.removeProperty("--fin-nav-top");
    };
  }, []);
}

export function FinanceNavHeader({
  label,
  href,
  onBack,
}: {
  label: string;
  href?: string;
  onBack?: () => void;
}) {
  const content = (
    <>
      <span className="fin-nav-arrow" aria-hidden>‹</span>
      <span>{label}</span>
    </>
  );
  if (onBack) {
    return (
      <button type="button" className="fin-nav-header" onClick={onBack} aria-label={`Back to ${label}`}>
        {content}
      </button>
    );
  }
  return (
    <Link className="fin-nav-header" href={href || "/finance"} aria-label={`Back to ${label}`}>
      {content}
    </Link>
  );
}

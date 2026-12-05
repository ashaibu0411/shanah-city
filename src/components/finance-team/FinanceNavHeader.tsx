"use client";

import Link from "next/link";
import { useEffect } from "react";

function useFinanceNavOffset() {
  useEffect(() => {
    const header = document.querySelector(".app-mobile-header");
    if (!(header instanceof HTMLElement)) return;
    const apply = () => {
      const height = Math.ceil(header.getBoundingClientRect().height);
      document.documentElement.style.setProperty("--fin-nav-top", `${height}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(header);
    return () => {
      observer.disconnect();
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
  useFinanceNavOffset();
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

"use client";

import { useEffect } from "react";
import Link from "next/link";
import "@/components/kids/kids-workspace.css";

export function KidsPageFrame({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    document.body.setAttribute("data-kids-workspace", "true");
    return () => document.body.removeAttribute("data-kids-workspace");
  }, []);

  return (
    <div className="kids-shell">
      <header className="kids-hero">
        <div className="kids-hero-top">
          <Link className="kids-return" href="/">
            <span aria-hidden="true">←</span>
            Church App
          </Link>
        </div>
        <h1>Shanah Kids</h1>
        <p className="kids-hero-sub">{title}</p>
      </header>
      <div className="kids-scroll kids-scroll-plain">{children}</div>
    </div>
  );
}

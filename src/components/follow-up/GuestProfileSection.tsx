"use client";

import { useState, type ReactNode } from "react";

export function GuestProfileSection({
  title,
  defaultOpen,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  return (
    <section className="rounded-2xl bg-white dark:bg-night-900/30">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="font-display text-base font-semibold text-night-900 dark:text-sand-50">{title}</span>
        <span className="text-sm text-night-500" aria-hidden>
          {open ? "−" : "+"}
        </span>
      </button>
      {open ? <div className="border-t border-night-900/8 px-4 pb-4 pt-3 dark:border-white/10">{children}</div> : null}
    </section>
  );
}
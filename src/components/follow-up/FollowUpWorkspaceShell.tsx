"use client";

import type { ReactNode } from "react";
import { FollowUpMinistryNav } from "@/components/follow-up/FollowUpMinistryNav";

export function FollowUpWorkspaceShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-3 sm:px-5 lg:max-w-5xl lg:px-8">
      <header className="space-y-1">
        {subtitle ? (
          <p className="text-xs font-medium text-[#10264a] dark:text-sand-300">{subtitle}</p>
        ) : null}
        <h1 className="font-display text-2xl font-semibold text-night-900 dark:text-sand-50">{title}</h1>
      </header>
      <FollowUpMinistryNav />
      {children}
    </div>
  );
}
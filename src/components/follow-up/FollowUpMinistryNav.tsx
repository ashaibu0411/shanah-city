"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, useEffect } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import {
  followUpWorkspaceBase,
  guestDirectoryHref,
  workspacePath,
} from "@/lib/follow-up-workspace-paths";

function navIsActive(pathname: string, href: string, exact?: boolean) {
  if (href.endsWith("/guests") || href.endsWith("/directory")) {
    const profilePrefix = href.replace(/\?.*$/, "");
    return pathname === profilePrefix || pathname.startsWith(`${profilePrefix}/`);
  }
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function FollowUpMinistryNav() {
  const pathname = usePathname();
  const { permissions } = useAuth();
  const { variant } = useFollowUpWorkspace();
  const base = followUpWorkspaceBase(variant);
  const isLeader = permissions.canManageFollowUp || permissions.canManageGuestSubmissions;
  const [moreOpen, setMoreOpen] = useState(false);

  const primary = useMemo(() => {
    const items = [
      { href: base, label: isLeader ? "Overview" : "Home", exact: true },
      { href: guestDirectoryHref(variant), label: isLeader ? "Directory" : "My guests" },
      { href: workspacePath(variant, "assignments"), label: "Tasks" },
      { href: workspacePath(variant, "callbacks"), label: "Callbacks" },
    ];
    return items;
  }, [base, isLeader, variant]);

  const secondary = useMemo(() => {
    if (!isLeader) return [];
    return [
      { href: workspacePath(variant, "team"), label: "Team" },
      { href: workspacePath(variant, "referrals"), label: "Referrals" },
      { href: workspacePath(variant, "reports"), label: "Reports" },
    ];
  }, [isLeader, variant]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const moreActive = secondary.some((link) => navIsActive(pathname, link.href));

  return (
    <div className="space-y-2">
      <nav aria-label="Guest care" className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
        {primary.map((link) => {
          const active = navIsActive(pathname, link.href, link.exact);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold transition sm:px-4 ${
                active
                  ? "bg-[#10264a] text-sand-50 dark:bg-sand-100 dark:text-night-900"
                  : "bg-white/80 text-night-700 ring-1 ring-night-900/10 hover:bg-sand-100 dark:bg-night-800 dark:text-sand-100 dark:ring-white/20"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      {isLeader && secondary.length > 0 ? (
        <div className="relative">
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
            className={`inline-flex min-h-11 w-full items-center justify-between rounded-xl px-4 text-sm font-semibold sm:w-auto ${
              moreActive
                ? "bg-sand-200 text-night-900 dark:bg-night-800 dark:text-sand-50"
                : "bg-white/80 text-night-700 dark:bg-night-900/40 dark:text-sand-100"
            }`}
          >
            More tools
            <span aria-hidden className="ml-2 text-night-500">
              {moreOpen ? "▴" : "▾"}
            </span>
          </button>
          {moreOpen ? (
            <ul className="mt-1 overflow-hidden rounded-xl bg-white shadow-app-sm dark:bg-night-900 sm:absolute sm:z-20 sm:min-w-[12rem] sm:border sm:border-night-900/10 dark:sm:border-white/10">
              {secondary.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="flex min-h-11 items-center px-4 text-sm font-medium text-night-800 hover:bg-sand-50 dark:text-sand-100 dark:hover:bg-night-800"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
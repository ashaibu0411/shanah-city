"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import { FOLLOW_UP_GROUP_ID } from "@/lib/follow-up-types";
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
  const groupBase = `/groups/${FOLLOW_UP_GROUP_ID}`;

  const primary = useMemo(
    () => [
      { href: base, label: "Overview", exact: true },
      { href: guestDirectoryHref(variant), label: "Guests" },
      { href: workspacePath(variant, "assignments"), label: "Tasks" },
      { href: workspacePath(variant, "callbacks"), label: "Callbacks" },
    ],
    [base, variant],
  );

  const secondary = useMemo(() => {
    const items = [
      { href: `${groupBase}?chat=1`, label: "Group chat" },
      { href: `${groupBase}?manage=1`, label: "Members" },
      { href: `${groupBase}?info=1`, label: "Ministry information" },
      { href: `${groupBase}?calendar=1`, label: "Events" },
      { href: `${groupBase}?polls=1`, label: "Polls" },
    ];
    if (isLeader) {
      items.push(
        { href: workspacePath(variant, "team"), label: "Team" },
        { href: workspacePath(variant, "referrals"), label: "Referrals" },
        { href: workspacePath(variant, "reports"), label: "Reports" },
      );
    }
    return items;
  }, [groupBase, isLeader, variant]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const moreActive = secondary.some((link) => navIsActive(pathname, link.href));

  return (
    <div className="space-y-2">
      <nav
        aria-label="Follow-Up Ministry"
        className="flex border-b border-night-900/10 dark:border-white/10"
      >
        {primary.map((link) => {
          const active = navIsActive(pathname, link.href, link.exact);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center border-b-2 px-1 text-[13px] font-semibold tracking-tight sm:text-sm ${
                active
                  ? "border-[#10264a] text-[#10264a] dark:border-sand-100 dark:text-sand-50"
                  : "border-transparent text-night-500 hover:text-night-800 dark:text-sand-400 dark:hover:text-sand-100"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="relative">
        <button
          type="button"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((open) => !open)}
          className={`inline-flex min-h-11 items-center gap-2 px-1 text-sm font-semibold ${
            moreActive
              ? "text-[#10264a] dark:text-sand-50"
              : "text-night-600 dark:text-sand-300"
          }`}
        >
          More tools
          <span aria-hidden>{moreOpen ? "▴" : "▾"}</span>
        </button>
        {moreOpen ? (
          <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl bg-white py-1 shadow-app-sm ring-1 ring-night-900/10 dark:bg-night-900 dark:ring-white/10 sm:w-64">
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
    </div>
  );
}

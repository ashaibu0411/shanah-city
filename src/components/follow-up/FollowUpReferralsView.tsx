"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import { useGuestList } from "@/components/follow-up/useGuestList";
import { guestProfileHref } from "@/lib/follow-up-workspace-paths";
import { useEffect, useState } from "react";

type ReferralRow = {
  guestId: string;
  guestName: string;
  ministry: string;
  status: string;
};

export function FollowUpReferralsView() {
  const { permissions } = useAuth();
  const { variant } = useFollowUpWorkspace();
  const { guests, loading: guestsLoading } = useGuestList(permissions.canManageFollowUp);
  const [rows, setRows] = useState<ReferralRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!permissions.canManageFollowUp) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      const found: ReferralRow[] = [];
      await Promise.all(
        guests.map(async (guest) => {
          try {
            const r = await fetch(`/api/follow-up/care?guestId=${encodeURIComponent(guest.id)}`);
            if (!r.ok) return;
            const data = await r.json();
            const profile = data.profile;
            if (!profile?.referralMinistry) return;
            found.push({
              guestId: guest.id,
              guestName: guest.name,
              ministry: profile.referralMinistry,
              status: profile.referralStatus ?? "none",
            });
          } catch {
            /* skip */
          }
        }),
      );
      if (!cancelled) {
        setRows(found.sort((a, b) => a.guestName.localeCompare(b.guestName)));
        setLoading(false);
      }
    }
    if (!guestsLoading) void load();
    return () => {
      cancelled = true;
    };
  }, [guests, guestsLoading, permissions.canManageFollowUp]);

  if (!permissions.canManageFollowUp) {
    return (
      <p className="rounded-xl bg-sand-100 px-4 py-6 text-sm text-night-700 dark:bg-night-900/40 dark:text-sand-200">
        Ministry referrals are visible to Follow-Up leaders. Contact your leader if you need to log a referral.
      </p>
    );
  }

  if (loading || guestsLoading) {
    return <p className="text-sm text-night-600 dark:text-sand-300">Loading referrals…</p>;
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-xl bg-sand-100 px-4 py-6 text-sm text-night-700 dark:bg-night-900/40 dark:text-sand-200">
        No active ministry referrals. Add referrals from individual guest profiles.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-night-900/8 overflow-hidden rounded-2xl bg-white ring-1 ring-night-900/8 dark:divide-white/10 dark:bg-night-900/30 dark:ring-white/10">
      {rows.map((row) => (
        <li key={row.guestId}>
          <Link
            href={guestProfileHref(variant, row.guestId)}
            className="flex min-h-[72px] items-center justify-between gap-3 px-4 py-3 hover:bg-sand-50 dark:hover:bg-night-900/50"
          >
            <div className="min-w-0">
              <p className="font-semibold text-night-900 dark:text-sand-50">{row.guestName}</p>
              <p className="text-sm text-night-600 dark:text-sand-300">
                {row.ministry} · {row.status.replace("_", " ")}
              </p>
            </div>
            <span aria-hidden className="text-night-400">
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
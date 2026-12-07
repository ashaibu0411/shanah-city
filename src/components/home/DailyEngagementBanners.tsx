"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { ServiceAttendanceHomeCard } from "@/components/home/ServiceAttendanceHomeCard";
import { Card } from "@/components/ui";
import { SHANAH_POWER_COUPLES_GROUP_ID } from "@/lib/church-groups";
import type { CoupleLinkStatusResponse } from "@/lib/couple-link-types";
import { themeBannerDark, themeBannerText } from "@/lib/theme";

type PendingTraining = {
  groupId: string;
  groupName: string;
  packTitle: string;
};

export function TrainingHomeBanner() {
  const { user } = useAuth();
  const [pending, setPending] = useState<PendingTraining[]>([]);

  useEffect(() => {
    if (!user) return;

    fetch("/api/groups?mine=1")
      .then((response) => response.json())
      .then((data) => {
        const groups = (data.groups ?? []) as Array<{
          id: string;
          name: string;
          trainingPending?: boolean;
        }>;
        setPending(
          groups
            .filter((group) => group.trainingPending)
            .map((group) => ({
              groupId: group.id,
              groupName: group.name,
              packTitle: "Before You Serve",
            })),
        );
      })
      .catch(() => undefined);
  }, [user]);

  if (!user || pending.length === 0) {
    return null;
  }

  const primary = pending[0];

  return (
    <Link
      href={`/groups/${encodeURIComponent(primary.groupId)}?training=1`}
      className={`theme-light-surface block rounded-2xl border border-violet-200/80 bg-gradient-to-r from-violet-50/95 to-indigo-50/90 px-4 py-3 ring-1 ring-violet-100 transition hover:border-violet-300 active:scale-[0.99] ${themeBannerDark.violet}`}
    >
      <p className={`text-[10px] font-bold uppercase tracking-[0.2em] ${themeBannerText.eyebrowViolet}`}>
        Ministry training
      </p>
      <p className={`mt-1 font-display text-base font-semibold ${themeBannerText.title}`}>
        Complete Before You Serve
      </p>
      <p className={`mt-1 text-sm ${themeBannerText.body}`}>
        {pending.length === 1
          ? `${primary.groupName} · Tap to start training`
          : `${pending.length} teams need training · Start with ${primary.groupName}`}
      </p>
    </Link>
  );
}

export function FollowUpHomeBanner() {
  const { permissions, user } = useAuth();
  const [newCount, setNewCount] = useState(0);

  useEffect(() => {
    if (!user || !permissions.canSeeGuestHomeBanner) return;

    fetch("/api/guests")
      .then((response) => response.json())
      .then((data) => {
        const guests = (data.guests ?? []) as Array<{ status: string }>;
        setNewCount(guests.filter((guest) => guest.status === "new").length);
      })
      .catch(() => undefined);
  }, [permissions.canSeeGuestHomeBanner, user]);

  if (!permissions.canSeeGuestHomeBanner || newCount === 0) {
    return null;
  }

  return (
    <Link
      href="/follow-up/guests?status=new"
      className={`theme-light-surface block rounded-2xl border border-clay-200/80 bg-gradient-to-r from-clay-50/95 to-orange-50/90 px-4 py-3 ring-1 ring-clay-100 transition hover:border-clay-300 active:scale-[0.99] ${themeBannerDark.clay}`}
    >
      <p className={`text-[10px] font-bold uppercase tracking-[0.2em] ${themeBannerText.eyebrowClay}`}>
        Guest follow-up
      </p>
      <p className={`mt-1 font-display text-base font-semibold ${themeBannerText.title}`}>
        {newCount} new guest{newCount === 1 ? "" : "s"} waiting
      </p>
      <p className={`mt-1 text-sm ${themeBannerText.body}`}>
        Open the guest queue and contact visitors within 48 hours.
      </p>
    </Link>
  );
}

export function DevotionBrowseNudge() {
  return (
    <Card className="flex items-center justify-between gap-3 px-4 py-3">
      <div>
        <p className="text-sm font-semibold text-night-900">Keep reading</p>
        <p className="text-xs text-night-600">Browse past devotions anytime.</p>
      </div>
      <Link
        href="/devotions"
        className="shrink-0 rounded-full bg-night-950 px-3 py-1.5 text-xs font-bold text-white"
      >
        Library
      </Link>
    </Card>
  );
}

export function AuthorizedCheckInHomeShortcut() {
  const { user, permissions } = useAuth();
  const staff = Boolean(
    user &&
      (permissions.canAccessKidsMinistry ||
        permissions.canManageKidsMinistry ||
        permissions.canAccessFrontLiners ||
        permissions.canManageFrontLiners ||
        permissions.canManageAdmin ||
        user.role === "leader"),
  );
  const parent = Boolean(user?.family?.some((member) => member.relationship === "child"));

  return (
    <div className="premium-home-v3__balance-lower">
      <ServiceAttendanceHomeCard />
      {staff || parent ? <CheckInHomeBanner /> : null}
    </div>
  );
}

export function CheckInHomeBanner() {
  return (
    <Link
      href="/check-in"
      className="mobile-card flex items-center justify-between gap-3 border border-night-900/8 bg-white px-4 py-3.5 transition active:scale-[0.99] dark:border-white/10 dark:bg-[var(--color-surface)]"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-night-900 dark:text-sand-100">Check-in</p>
        <p className="text-xs text-night-600 dark:text-sand-400">
          Kids ministry labels · FrontLiners arrival
        </p>
      </div>
      <span className="shrink-0 rounded-full bg-teal-800 px-3 py-1.5 text-xs font-bold text-white dark:bg-teal-700">
        Open
      </span>
    </Link>
  );
}

export function AnniversaryHomeBanner() {
  const { user } = useAuth();
  const [nudge, setNudge] = useState<CoupleLinkStatusResponse["anniversaryNudge"]>(null);

  useEffect(() => {
    if (!user) {
      setNudge(null);
      return;
    }

    fetch("/api/couple-link")
      .then((response) => response.json())
      .then((data: CoupleLinkStatusResponse) => {
        setNudge(data.anniversaryNudge ?? null);
      })
      .catch(() => setNudge(null));
  }, [user]);

  if (!nudge) return null;

  const headline =
    nudge.daysUntil === 0
      ? "Happy anniversary!"
      : nudge.daysUntil === 1
        ? "Anniversary tomorrow"
        : `Anniversary in ${nudge.daysUntil} days`;

  const yearsLine =
    nudge.yearsMarried != null && nudge.yearsMarried > 0
      ? `${nudge.yearsMarried} year${nudge.yearsMarried === 1 ? "" : "s"} together`
      : "Celebrate your marriage this week";

  return (
    <Link
      href={`/groups/${encodeURIComponent(SHANAH_POWER_COUPLES_GROUP_ID)}`}
      className={`theme-light-surface block rounded-2xl border border-rose-200/80 bg-gradient-to-r from-rose-50/95 to-pink-50/90 px-4 py-3 ring-1 ring-rose-100 transition hover:border-rose-300 active:scale-[0.99] ${themeBannerDark.rose}`}
    >
      <p className={`text-[10px] font-bold uppercase tracking-[0.2em] ${themeBannerText.eyebrowRose}`}>
        Power Couples
      </p>
      <p className={`mt-1 font-display text-base font-semibold ${themeBannerText.title}`}>{headline}</p>
      <p className={`mt-1 text-sm ${themeBannerText.body}`}>
        {yearsLine} · Tap for couples devotion and growth resources
      </p>
    </Link>
  );
}

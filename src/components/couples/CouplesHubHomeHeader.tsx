"use client";

import { useAuth } from "@/components/auth/AuthProvider";
import { MemberAvatarLink } from "@/components/auth/MemberAvatarLink";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { site } from "@/lib/site";

/** Power Couples home — solid wine bar with notifications and profile. */
export function CouplesHubHomeHeader() {
  const { user, loading } = useAuth();

  return (
    <header className="couples-hub-home-header">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-[family-name:var(--font-couples-ui)] text-[0.625rem] font-semibold uppercase tracking-[0.28em] text-white/90">
            {site.name}
          </p>
          <p className="mt-0.5 font-[family-name:var(--font-couples-ui)] text-[0.6875rem] font-medium uppercase tracking-[0.22em] text-[var(--couples-ornament,#b49a72)]">
            Power Couples
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <div className="couples-hub-home-header__bell flex h-11 w-11 items-center justify-center">
            <NotificationBell variant="dark" />
          </div>
          <MemberAvatarLink
            user={user}
            loading={loading}
            size="sm"
            className="!h-10 !w-10 ring-2 ring-white/20"
          />
        </div>
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/app/BrandLogo";
import { useTheme } from "@/components/app/ThemeProvider";
import { useAppShell } from "@/components/app/AppShellContext";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { MemberAvatarLink } from "@/components/auth/MemberAvatarLink";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { liveStream, site } from "@/lib/site";
import { couplesUsesDedicatedMobileChrome } from "@/lib/couples-hub-paths";
import { mobileHeaderShowsPageTitle } from "@/lib/mobile-page-chrome";
import { worshipUsesDedicatedMobileChrome } from "@/lib/worship-studio-nav";
import { Badge } from "@/components/ui";

const pageTitles: Record<string, string> = {
  "/": "Home",
  "/live": "Media & Live",
  "/devotions": "Devotions",
  "/meetings": "Meetings",
  "/community": "Community",
  "/messages": "Messages",
  "/admin": "Admin",
  "/admin/devotions": "Write Devotions",
  "/admin/reports": "Reports",
  "/admin/overview": "Overview",
  "/admin/people": "People",
  "/admin/giving": "Giving",
  "/admin/finance": "Finance",
  "/admin/comms": "Comms",
  "/admin/approvals": "Approvals",
  "/admin/guests": "Guests",
  "/admin/alerts": "Urgent",
  "/calendar": "Calendar",
  "/check-in": "Check-in",
  "/photos": "Photos",
  "/shop": "Shop",
  "/campuses": "Campuses",
  "/give": "Give",
  "/profile": "Profile",
  "/sign-in": "Sign in",
  "/sign-up": "Join",
  "/sermons": "Sermons",
  "/about": "About",
  "/connect": "Connect",
  "/miracle-wall": "Miracle Wall",
  "/miracle-wall/submit": "Share a prayer",
  "/miracle-wall/my": "My prayers",
  "/admin/miracle-wall": "Prayer Warriors",
  "/follow-up": "Follow-Up",
  "/follow-up/guests": "Guests",
  "/follow-up/assignments": "Tasks",
  "/follow-up/callbacks": "Callbacks",
  "/admin/guests/directory": "Guests",
  "/admin/guests/assignments": "Tasks",
  "/marriage": "Marriage Prep",
  "/marriage/about": "Marriage Prep",
  "/marriage/join": "Join journey",
};

export function MobileAppHeader() {
  const pathname = usePathname();
  const { messagesImmersive } = useAppShell();
  const { user, loading } = useAuth();
  const { isDark } = useTheme();
  if (
    messagesImmersive ||
    couplesUsesDedicatedMobileChrome(pathname) ||
    worshipUsesDedicatedMobileChrome(pathname)
  ) {
    return null;
  }
  const title =
    pageTitles[pathname] ??
    (pathname.startsWith("/follow-up/guests/") ? "Guest profile" : undefined) ??
    (pathname.startsWith("/admin/guests/") && pathname !== "/admin/guests/directory"
      ? "Guest profile"
      : undefined) ??
    site.name;
  const isHome = pathname === "/";
  const showPageTitle = mobileHeaderShowsPageTitle(pathname);
  const anyLive =
    liveStream.isLive ||
    liveStream.youtube.isLive ||
    liveStream.facebook.isLive;

  return (
    <header className="app-mobile-header mobile-app-header sticky top-0 z-40 border-b border-night-900/8 backdrop-blur-xl dark:border-white/10 lg:hidden">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-clay-400/20 to-transparent" />
      <div className="relative mx-auto flex app-mobile-inner w-full items-center justify-between gap-3 px-3.5 pb-2.5 pt-[max(0.65rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          {isHome ? (
            <div className="flex items-center gap-2.5">
              <BrandLogo size="sm" variant={isDark ? "dark" : "light"} priority className="ph4-brand-logo" />
              <p className="ph4-header-wordmark hidden min-[360px]:block">Shanah City</p>
              {anyLive && (
                <Link href="/live">
                  <Badge variant="live">
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    Live
                  </Badge>
                </Link>
              )}
            </div>
          ) : showPageTitle ? (
            <>
              <p className="mobile-header-subtitle text-xs font-medium text-night-500 dark:text-sand-400">
                {site.name}
              </p>
              <h1 className="mobile-header-title truncate font-home-hero text-base font-semibold tracking-tight text-night-900 dark:text-sand-100">
                {title}
              </h1>
            </>
          ) : pathname === "/finance" || pathname.startsWith("/finance/") ? (
            <Link href="/" className="inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-night-900 dark:text-sand-50">
              <span aria-hidden>‹</span>
              Church app
            </Link>
          ) : (
            <p className="mobile-header-subtitle text-xs font-semibold uppercase tracking-[0.18em] text-night-500 dark:text-sand-400">
              {site.name}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!loading && user ? (
            <NotificationBell variant={isDark ? "light" : "dark"} />
          ) : null}
          <MemberAvatarLink user={user} loading={loading} />
        </div>
      </div>
    </header>
  );
}

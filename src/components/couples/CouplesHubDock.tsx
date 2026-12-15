"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { powerCouplesGroupHubPath } from "@/lib/couples-hub-paths";

const TABS = [
  { id: "us", label: "Us", href: powerCouplesGroupHubPath() },
  { id: "notes", label: "Notes", href: "/couples/marriage/love-notes" },
  { id: "calendar", label: "Calendar", href: "/couples/marriage/calendar" },
  { id: "play", label: "Play", href: "/couples/marriage/games" },
] as const;

const MORE_LINKS = [
  { label: "Daily", href: "/couples/marriage/daily" },
  { label: "Academy", href: "/couples/marriage/academy" },
  { label: "Love Studio", href: "/couples/marriage/love-studio" },
  { label: "Our Love Stories", href: "/couples/community/stories" },
  { label: "Devotionals", href: "/couples/marriage/devotionals" },
  { label: "Marriage library", href: "/couples/marriage/devotionals/library" },
  { label: "Intimacy Corner", href: "/couples/marriage/intimacy" },
  { label: "Memories", href: "/couples/marriage/memories" },
  { label: "Gratitude", href: "/couples/marriage/gratitude" },
  { label: "Love language", href: "/couples/marriage/love-language" },
  { label: "Prayer journal", href: "/couples/marriage/prayer" },
  { label: "Check-in", href: "/couples/marriage/check-in" },
  { label: "Goals", href: "/couples/marriage/goals" },
  { label: "Date night", href: "/couples/marriage/date-night" },
  { label: "Notification preferences", href: "/couples/marriage/notifications" },
  { label: "Relationship settings", href: "/profile" },
  { label: "Shanah City", href: "/" },
];

function DockIcon({ id }: { id: "us" | "notes" | "calendar" | "play" | "more" }) {
  const common = { viewBox: "0 0 24 24", fill: "none", "aria-hidden": true as const, className: "h-5 w-5" };
  if (id === "us") {
    return (
      <svg {...common}>
        <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "notes") {
    return (
      <svg {...common}>
        <path d="M12 20s-6.5-3.8-6.5-8.2A3.7 3.7 0 0 1 12 9a3.7 3.7 0 0 1 6.5 2.8C18.5 16.2 12 20 12 20Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "calendar") {
    return (
      <svg {...common}>
        <rect x="4" y="5" width="16" height="15" rx="2" stroke="currentColor" strokeWidth="1.75" />
        <path d="M8 3.5v3M16 3.5v3M4 10h16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === "play") {
    return (
      <svg {...common}>
        <rect x="3" y="9" width="18" height="8" rx="4" stroke="currentColor" strokeWidth="1.75" />
        <path d="M8 13h2M9 12v2M16 12.5h.01M18 14.5h.01" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="6" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" />
    </svg>
  );
}

function tabActive(pathname: string, href: string) {
  if (href === powerCouplesGroupHubPath()) {
    return pathname === href || pathname === "/couples" || pathname === "/couples/marriage";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function CouplesHubChrome() {
  const pathname = usePathname() ?? "";
  const [moreOpen, setMoreOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useLayoutEffect(() => {
    document.body.setAttribute("data-couples-hub", "true");
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    const previousTheme = themeMeta?.getAttribute("content") ?? "";
    themeMeta?.setAttribute("content", "#42232E");
    const viewport = window.visualViewport;
    const applyInset = () => {
      if (!viewport) return;
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      document.documentElement.style.setProperty("--couples-keyboard-inset", `${Math.round(inset)}px`);
    };
    applyInset();
    viewport?.addEventListener("resize", applyInset);
    viewport?.addEventListener("scroll", applyInset);
    return () => {
      document.body.removeAttribute("data-couples-hub");
      document.documentElement.style.removeProperty("--couples-keyboard-inset");
      if (themeMeta) {
        themeMeta.setAttribute("content", previousTheme || "#f5f2e8");
      }
      viewport?.removeEventListener("resize", applyInset);
      viewport?.removeEventListener("scroll", applyInset);
    };
  }, []);

  useEffect(() => {
    void fetch("/api/couples/love-notes")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        setUnread(Number(data.unreadCount ?? 0));
      })
      .catch(() => undefined);
  }, [pathname]);

  const moreActive = MORE_LINKS.some((link) => link.href !== "/" && tabActive(pathname, link.href));

  return (
    <>
      <nav className="couples-hub-dock" aria-label="Couples Hub">
        {TABS.map((tab) => {
          const active = tabActive(pathname, tab.href);
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={active ? "is-active" : undefined}
            >
              <DockIcon id={tab.id} />
              <span>{tab.label}</span>
              {tab.id === "notes" && unread > 0 ? (
                <span className="couples-hub-dock__count">{unread > 9 ? "9+" : unread}</span>
              ) : null}
            </Link>
          );
        })}
        <button
          type="button"
          className={moreOpen || moreActive ? "is-active" : undefined}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          onClick={() => setMoreOpen((open) => !open)}
        >
          <DockIcon id="more" />
          More
        </button>
      </nav>
      {moreOpen ? (
        <div className="couples-hub-more" role="dialog" aria-label="More Couples Hub">
          <div className="couples-hub-more__panel">
            {MORE_LINKS.map((link) => (
              <Link key={link.href} href={link.href} onClick={() => setMoreOpen(false)}>
                {link.label}
              </Link>
            ))}
            <button type="button" onClick={() => setMoreOpen(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

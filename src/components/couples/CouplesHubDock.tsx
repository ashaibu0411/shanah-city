"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { powerCouplesGroupHubPath } from "@/lib/couples-hub-paths";

const TABS = [
  { id: "us", label: "Us", href: powerCouplesGroupHubPath() },
  { id: "notes", label: "Notes", href: "/couples/marriage/love-notes" },
  { id: "calendar", label: "Calendar", href: "/couples/marriage/calendar" },
  { id: "play", label: "Play", href: "/couples/marriage/games" },
] as const;

const MORE_LINKS = [
  { label: "Daily", href: "/couples/marriage/daily" },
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
  { label: "Relationship settings", href: "/profile" },
  { label: "Shanah City", href: "/" },
];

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

  useEffect(() => {
    document.body.setAttribute("data-couples-hub", "true");
    return () => document.body.removeAttribute("data-couples-hub");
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

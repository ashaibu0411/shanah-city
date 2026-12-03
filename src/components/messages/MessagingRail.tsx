"use client";

import Link from "next/link";
import { AppNavIconGlyph } from "@/components/home/premium/PremiumHomeIcons";

const destinations = [
  { href: "/", label: "Home" },
  { href: "/messages", label: "Chats" },
  { href: "/community", label: "Community" },
  { href: "/groups", label: "Groups" },
];

export function MessagingRail({ unread, name, avatarUrl }: { unread: number; name: string; avatarUrl?: string }) {
  return (
    <nav className="messaging-rail" aria-label="Shanah City">
      {destinations.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          title={label}
          aria-current={href === "/messages" ? "page" : undefined}
          aria-label={href === "/messages" && unread ? `Chats, ${unread} unread` : label}
        >
          <AppNavIconGlyph href={href} className="h-5 w-5" />
          {href === "/messages" && unread ? <span className="messaging-rail-count" aria-hidden>{unread > 99 ? "99+" : unread}</span> : null}
        </Link>
      ))}
      <Link href="/profile" title="Profile and settings" aria-label="Profile and settings">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" />
        ) : (
          <span className="messaging-rail-profile" aria-hidden>{name.trim().charAt(0).toUpperCase()}</span>
        )}
      </Link>
    </nav>
  );
}

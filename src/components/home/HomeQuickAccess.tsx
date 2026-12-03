import type { ReactNode } from "react";
import Link from "next/link";

function TileIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="home-quick-access__icon" aria-hidden>
      {children}
    </svg>
  );
}

/** Permanent visitor and calendar entry. Render this after the welcome and before promotions. */
export function HomeQuickAccess() {
  return (
    <section className="home-quick-access" aria-label="Quick access">
      <Link href="/guest" className="home-quick-access__tile">
        <TileIcon>
          <circle cx="9" cy="8" r="2.25" />
          <circle cx="16" cy="9" r="1.75" />
          <path d="M4.8 18c.4-2.5 2.3-3.8 4.2-3.8s3.8 1.3 4.2 3.8" />
          <path d="M13.2 14.4c1.5-.2 3 .4 3.7 1.8.5.9.7 1.8.7 1.8" />
        </TileIcon>
        <span className="home-quick-access__title">First Time Here?</span>
        <span className="home-quick-access__copy">Let&apos;s get connected.</span>
      </Link>
      <Link href="/calendar" className="home-quick-access__tile">
        <TileIcon>
          <rect x="4" y="5" width="16" height="15" rx="2" />
          <path d="M8 3.5v3M16 3.5v3M4 9.5h16" />
        </TileIcon>
        <span className="home-quick-access__title">Church Events</span>
        <span className="home-quick-access__copy">See what&apos;s happening.</span>
      </Link>
    </section>
  );
}

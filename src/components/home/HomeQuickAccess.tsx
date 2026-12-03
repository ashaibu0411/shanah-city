import Link from "next/link";

/** Permanent visitor and calendar entry. Render this after the welcome and before promotions. */
export function HomeQuickAccess() {
  return (
    <section className="home-quick-access" aria-label="Quick access">
      <Link href="/guest" className="home-quick-access__tile">
        <span className="home-quick-access__title">First Time Here?</span>
        <span className="home-quick-access__copy">Let&apos;s get connected.</span>
      </Link>
      <Link href="/calendar" className="home-quick-access__tile">
        <span className="home-quick-access__title">Church Events</span>
        <span className="home-quick-access__copy">See what&apos;s happening.</span>
      </Link>
    </section>
  );
}

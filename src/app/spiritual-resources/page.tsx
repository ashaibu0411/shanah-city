import Link from "next/link";
import type { Metadata } from "next";
import {
  listActiveOrUpcomingPrayerFastingPrograms,
  listArchivedPrayerFastingPrograms,
} from "@/lib/prayer-fasting-program-server";

export const metadata: Metadata = {
  title: "Spiritual Resources | Shanah City",
  description: "Devotionals, prayer guides, and archived fasting programs from Shanah City.",
};

export const dynamic = "force-dynamic";

function formatRange(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  const opts: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", year: "numeric" };
  return `${start.toLocaleDateString("en-US", opts)} – ${end.toLocaleDateString("en-US", opts)}`;
}

export default async function SpiritualResourcesPage() {
  const [active, archived] = await Promise.all([
    listActiveOrUpcomingPrayerFastingPrograms(),
    listArchivedPrayerFastingPrograms(),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 pb-28 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-night-500">Spiritual Resources</p>
      <h1 className="mt-2 font-display text-3xl font-semibold text-night-950 dark:text-sand-50">
        Grow in prayer and the Word
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-night-600 dark:text-sand-300">
        Daily devotionals and church fasting &amp; prayer guides. Completed programs stay here for
        reflection — they no longer appear on the homepage or send program reminders.
      </p>

      <section className="mt-8 rounded-2xl bg-white p-5 ring-1 ring-night-900/8 dark:bg-[var(--color-surface)] dark:ring-white/10">
        <h2 className="text-lg font-semibold text-night-950 dark:text-sand-50">Daily devotionals</h2>
        <p className="mt-1 text-sm text-night-600 dark:text-sand-300">
          Continue your regular reading rhythm. Daily devotion notifications are unchanged.
        </p>
        <Link href="/devotions" className="mt-4 inline-flex min-h-11 items-center font-semibold text-[#122c54] underline-offset-2 hover:underline">
          Open today&apos;s devotion →
        </Link>
      </section>

      <section className="mt-8">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-night-500">
          Active &amp; upcoming programs
        </h2>
        {active.length === 0 ? (
          <p className="mt-3 text-sm text-night-600 dark:text-sand-300">
            No fasting or prayer programs are active right now.
          </p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {active.map((program) => (
              <li key={program.id}>
                <Link
                  href={program.href}
                  className="block rounded-2xl bg-white p-4 ring-1 ring-night-900/8 dark:bg-[var(--color-surface)] dark:ring-white/10"
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-800">
                    {program.status === "upcoming" ? "Upcoming" : "Active"} ·{" "}
                    {formatRange(program.startDate, program.effectiveEndDate)}
                  </p>
                  <p className="mt-1 font-semibold text-night-950 dark:text-sand-50">{program.title}</p>
                  <p className="mt-1 text-sm text-night-600 dark:text-sand-300">{program.subtitle}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-night-500">
          Past Prayer &amp; Fasting Programs
        </h2>
        <p className="mt-2 text-sm text-night-600 dark:text-sand-300">
          Full guides remain available. Archived programs do not trigger countdowns or notifications.
        </p>
        {archived.length === 0 ? (
          <p className="mt-3 text-sm text-night-600">No archived programs yet.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {archived.map((program) => (
              <li key={program.id}>
                <Link
                  href={program.href}
                  className="block rounded-2xl bg-white p-4 ring-1 ring-night-900/8 dark:bg-[var(--color-surface)] dark:ring-white/10"
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-night-500">
                    Archived · {formatRange(program.startDate, program.effectiveEndDate)}
                  </p>
                  <p className="mt-1 font-semibold text-night-950 dark:text-sand-50">{program.title}</p>
                  <p className="mt-1 text-sm text-night-600 dark:text-sand-300">
                    {program.dayCount} days · Scriptures, prayer points, and the complete guide
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

import Link from "next/link";
import { AboutScriptureCite, AboutScriptureProvider } from "@/components/about/AboutScriptureCite";
import { FastingShiftYourMorningZoomButton } from "@/components/fasting/FastingShiftYourMorningZoomButton";
import {
  FASTING_GUIDE_DAYS,
  FASTING_GUIDE_PRAYER_TIMES_MST,
  FASTING_GUIDE_START,
  fastingGuideDay,
} from "@/lib/fasting-guide-2026";
import { FASTING_PRAYING_2027_PROGRAM_ID } from "@/lib/prayer-fasting-programs";
import { getPrayerFastingProgramView } from "@/lib/prayer-fasting-program-server";

export const metadata = {
  title: "14 Days of Fasting & Praying into 2027 | Shanah City",
  description: "Our Year of Expansion — 14 days of fasting and prophetic prayer.",
};

export const dynamic = "force-dynamic";

export default async function FastingPrayerGuidePage() {
  const current = fastingGuideDay();
  const program = await getPrayerFastingProgramView(FASTING_PRAYING_2027_PROGRAM_ID);
  const archived = program?.status === "archived";
  return (
    <AboutScriptureProvider>
    <main className="directory-page pb-8 pt-3 text-night-900 dark:text-sand-100">
      {archived ? (
        <div className="mb-4 rounded-2xl border border-night-900/10 bg-amber-50 px-4 py-3 text-sm text-night-800 dark:border-white/10 dark:bg-white/5 dark:text-sand-100">
          This program is archived in{" "}
          <Link href="/spiritual-resources" className="font-semibold underline">
            Past Prayer &amp; Fasting Programs
          </Link>
          . The complete 14-day guide remains available. Program reminders and homepage promotions are off.
        </div>
      ) : null}
      <div className="rounded-2xl bg-[#122c54] px-4 py-6 text-white sm:px-8 sm:py-8">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-amber-200">
          Shanah City · 14 days of fasting & prayers
          {archived ? " · Archived" : ""}
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-tight sm:text-5xl">
          Our Year of Expansion
        </h1>
        <p className="mt-4 text-lg text-slate-100">We Are Believing God to Carry Our Evidence!</p>
        <p className="mt-4 text-sm text-slate-200">November 30 – December 13, 2026 · America/Denver</p>
        <div className="mt-6">
          <FastingShiftYourMorningZoomButton />
        </div>
      </div>
      <section className="mt-6 grid gap-3 sm:grid-cols-2" aria-label="Fasting and prayer schedule">
        <div className="reading-keep rounded-xl border border-night-900/10 bg-white p-3 sm:p-4 dark:border-white/10 dark:bg-white/5">
          <h2 className="font-semibold">Fasting</h2>
          <p className="mt-2 text-lg">6:00 PM – 6:00 AM MST</p>
        </div>
        <div
          id="prayer-times"
          className="reading-keep rounded-xl border border-night-900/10 bg-white p-3 sm:p-4 dark:border-white/10 dark:bg-white/5"
        >
          <h2 className="font-semibold">Daily prayer times (MST)</h2>
          <ul className="mt-2 list-none space-y-1 text-lg">
            {FASTING_GUIDE_PRAYER_TIMES_MST.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </section>
      <section className="reading-section mt-5">
        <h2 className="text-xl font-semibold">Our declaration</h2>
        <p className="mt-3 text-lg leading-relaxed">
          God will carry our evidence! What He has promised, He will perform. What He has spoken, He
          will establish. What He has started, He will complete!
        </p>
        <p className="mt-3 text-sm text-night-600 dark:text-sand-300">
          Scriptural foundation: {["Isaiah 54:2–3", "Genesis 26:12–14", "Psalm 126:1–3", "Hebrews 11:1–2"].map((reference, i) => <span key={reference}>{i > 0 ? " · " : ""}<AboutScriptureCite reference={reference} /></span>)}
        </p>
      </section>
      <section className="mt-10">
        <h2 className="font-display text-2xl font-semibold">The 14-day journey</h2>
        <p className="mt-2 text-sm text-night-600 dark:text-sand-300">
          Select any day to read its full introduction, supporting scriptures, and five prophetic
          prayers.
        </p>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2">
          {FASTING_GUIDE_DAYS.map(([title, scripture], i) => (
            <li
              key={title}
              className={`rounded-2xl border p-4 ${
                current === i + 1
                  ? "border-amber-500 bg-amber-50 dark:bg-amber-900/20"
                  : "border-night-900/10 bg-white dark:border-white/10 dark:bg-white/5"
              }`}
            >
              <p className="text-xs font-bold uppercase tracking-wider text-night-600 dark:text-sand-300">
                Day {i + 1} ·{" "}
                {new Date(Date.parse(`${FASTING_GUIDE_START}T12:00:00Z`) + i * 86400000).toLocaleDateString(
                  "en-US",
                  { month: "short", day: "numeric", timeZone: "UTC" },
                )}
              </p>
              <h3 className="mt-2 text-lg font-semibold leading-snug">
                <Link
                  className="underline decoration-transparent hover:decoration-current"
                  href={`/fasting-prayer-2027/day/${i + 1}`}
                >
                  {title} →
                </Link>
              </h3>
              <p className="mt-2 text-sm text-night-600 dark:text-sand-300"><AboutScriptureCite reference={scripture} /></p>
            </li>
          ))}
        </ol>
      </section>
      <p className="mt-8 text-sm text-night-600 dark:text-sand-300">
        Push reminders (America/Denver, Nov 30–Dec 13): 5:30 PM daily guide · 7:58 AM prayer
        reminder · 11:58 PM midnight prayer. The 6:00 PM and 8:00 PM prayer reminders are cancelled.
        Shift Your Morning (Mon–Fri, 7:55 AM) uses the separate meeting reminder cron. Requires enabled
        notifications.
      </p>
      <Link href="/devotions" className="mt-6 inline-block text-sm font-semibold underline">
        Explore Shanah City devotions
      </Link>
    </main>
    </AboutScriptureProvider>
  );
}
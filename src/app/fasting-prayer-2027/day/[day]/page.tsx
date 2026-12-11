import Link from "next/link";
import { AboutScriptureCite, AboutScriptureProvider } from "@/components/about/AboutScriptureCite";
import { notFound } from "next/navigation";
import { FastingShiftYourMorningZoomButton } from "@/components/fasting/FastingShiftYourMorningZoomButton";
import { FASTING_PRAYER_CONTENT } from "@/lib/fasting-guide-content";
import { FASTING_GUIDE_DAYS, FASTING_GUIDE_PRAYER_TIMES_MST, FASTING_GUIDE_START } from "@/lib/fasting-guide-2026";

export const dynamicParams = false;
export function generateStaticParams() {
  return FASTING_GUIDE_DAYS.map((_, index) => ({ day: String(index + 1) }));
}

export default async function FastingPrayerDay({ params }: { params: Promise<{ day: string }> }) {
  const { day: raw } = await params;
  const day = Number(raw);
  if (!Number.isInteger(day) || day < 1 || day > 14) notFound();
  const [, scripture] = FASTING_GUIDE_DAYS[day - 1];
  const content = FASTING_PRAYER_CONTENT[day];
  const title = content.theme;
  const date = new Date(Date.parse(`${FASTING_GUIDE_START}T12:00:00Z`) + (day - 1) * 86400000).toLocaleDateString(
    "en-US",
    { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" },
  );

  return (
    <AboutScriptureProvider>
    <main className="reading-page reading-prose pb-8 pt-3 text-night-900 dark:text-sand-100">
      <Link href="/fasting-prayer-2027" className="text-sm font-semibold underline">
        ← All 14 days
      </Link>
      <header className="mt-3 rounded-2xl bg-[#122c54] px-4 py-5 text-white sm:px-6 sm:py-7">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-amber-200">
          Shanah City · Day {day} of 14
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold leading-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm text-slate-200">{date}</p>
        <div id="prayer-line" className="mt-5 scroll-mt-24">
          <FastingShiftYourMorningZoomButton />
        </div>
      </header>
      {day === 12 ? (
        <section className="reading-keep mt-3 rounded-xl bg-[#10264a] p-4 text-white">
          <h2 className="text-lg font-semibold text-white">Upper Room prayer chain</h2>
          <p className="mt-2 text-sm text-[#f4efe4]">Tonight, 6:00 PM to 1:00 AM Denver time. The seven-hour guide is open now. This day’s fasting booklet remains below.</p>
          <Link className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#fbf7ef] px-4 font-semibold text-[#10264a]" href="/upper-room">Open prayer guide</Link>
        </section>
      ) : null}
      <section
        id="prayer-times"
        className="reading-keep mt-3 rounded-xl border border-night-900/10 bg-white p-3 sm:p-4 dark:border-white/10 dark:bg-white/5"
      >
        <h2 className="text-lg font-semibold">Today&apos;s prayer times (MST)</h2>
        <ul className="mt-2 space-y-1 text-base">
          {FASTING_GUIDE_PRAYER_TIMES_MST.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <section className="reading-section">
        <h2>Key scripture</h2>
        <p className="mt-3 text-xl leading-relaxed"><AboutScriptureCite reference={scripture} /></p>
        <p className="mt-3 text-base leading-relaxed">{content.introduction}</p>
      </section>
      <section className="reading-section">
        <h2>Scriptures</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5 text-base leading-relaxed">
          {content.scriptures.map((item, i) => {
            const [reference, ...description] = item.split(" – ");
            return <li key={i} className="pl-1"><AboutScriptureCite reference={reference} />{description.length ? " – " + description.join(" – ") : ""}</li>;
          })}
        </ol>
      </section>
      <section className="reading-section">
        <h2>Prophetic Prayers</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5 text-base leading-relaxed">
          {content.prayers.map((item, i) => (
            <li key={i} className="pl-1">
              {item}
            </li>
          ))}
        </ol>
      </section>
      <nav className="mt-8 flex items-center justify-between gap-3 text-sm font-semibold">
        {day > 1 ? (
          <Link className="rounded-xl border px-4 py-3" href={`/fasting-prayer-2027/day/${day - 1}`}>
            ← Previous day
          </Link>
        ) : (
          <span />
        )}
        {day < 14 ? (
          <Link className="rounded-xl bg-[#122c54] px-4 py-3 text-white" href={`/fasting-prayer-2027/day/${day + 1}`}>
            Next day →
          </Link>
        ) : (
          <Link href="/fasting-prayer-2027">All days</Link>
        )}
      </nav>
    </main>
    </AboutScriptureProvider>
  );
}
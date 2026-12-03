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
    <main className="mx-auto max-w-2xl px-0 pb-8 pt-3 sm:px-4 sm:pt-6 text-night-900 dark:text-sand-100">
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
      <section
        id="prayer-times"
        className="mt-3 rounded-xl border border-night-900/10 bg-white p-3 sm:p-4 dark:border-white/10 dark:bg-white/5"
      >
        <h2 className="text-lg font-semibold">Today&apos;s prayer times (MST)</h2>
        <ul className="mt-2 space-y-1 text-base">
          {FASTING_GUIDE_PRAYER_TIMES_MST.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <section className="mt-5 border-t border-night-900/10 pt-4 dark:border-white/10">
        <h2 className="text-lg font-semibold">Key scripture</h2>
        <p className="mt-3 text-xl leading-relaxed"><AboutScriptureCite reference={scripture} /></p>
        <p className="mt-3 text-base leading-relaxed">{content.introduction}</p>
      </section>
      <section className="mt-5 border-t border-night-900/10 pt-4 dark:border-white/10">
        <h2 className="text-xl font-semibold">Scriptures</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5 text-base leading-relaxed">
          {content.scriptures.map((item, i) => {
            const [reference, ...description] = item.split(" – ");
            return <li key={i} className="pl-1"><AboutScriptureCite reference={reference} />{description.length ? " – " + description.join(" – ") : ""}</li>;
          })}
        </ol>
      </section>
      <section className="mt-5 border-t border-night-900/10 pt-4 dark:border-white/10">
        <h2 className="text-xl font-semibold">Prophetic Prayers</h2>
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
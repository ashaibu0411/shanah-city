import Link from "next/link";
import { MiracleWallPublicPanel } from "@/components/miracle-wall/MiracleWallPublicPanel";

export function MiracleWallHero() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-[#10264a] px-6 py-12 text-white sm:px-10 sm:py-16">
      <p className="text-xs font-bold uppercase tracking-[0.22em] text-gold-300">Miracle Wall</p>
      <h1 className="mt-4 max-w-3xl font-display text-[clamp(2rem,6vw,3.25rem)] font-bold uppercase leading-[1.05] tracking-[0.06em] text-white">
        God can do anything
      </h1>
      <p className="mt-5 max-w-2xl text-base leading-relaxed text-sand-100/95 sm:text-lg">
        No situation is beyond His power. No prayer is beyond His reach. Every testimony is evidence of His
        faithfulness.
      </p>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed italic text-sand-100/90 sm:text-base">
        &ldquo;For with God nothing shall be impossible.&rdquo; — Luke 1:37 (KJV)
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/miracle-wall/submit"
          className="inline-flex min-h-12 items-center rounded-xl bg-clay-600 px-6 font-semibold text-white hover:bg-clay-500"
        >
          Submit a prayer
        </Link>
        <Link
          href="/miracle-wall/submit?kind=testimony"
          className="inline-flex min-h-12 items-center rounded-xl border border-white/35 bg-white/10 px-6 font-semibold text-white hover:bg-white/15"
        >
          Share a testimony
        </Link>
      </div>
      <p className="mt-6 max-w-2xl text-xs text-sand-100/75">
        New requests are reviewed by Prayer Warriors before anything appears on the public wall. Confidential sharing
        remains pastoral-only.
      </p>
    </section>
  );
}

export function MiracleWallDestination({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pb-[calc(8.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:max-w-4xl lg:pb-12">
      <MiracleWallHero />
      <header className="space-y-2 border-b border-night-900/10 pb-4 dark:border-white/15">
        <h2 className="font-display text-xl font-semibold text-night-900 dark:text-sand-50">
          Evidence of His Faithfulness
        </h2>
        <p className="text-sm text-night-600 dark:text-sand-300">
          Pray together. Believe together. Celebrate together.
        </p>
      </header>
      <MiracleWallPublicPanel signedIn={signedIn} />
    </div>
  );
}
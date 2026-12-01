import Link from "next/link";
import { MiracleWallPublicPanel } from "@/components/miracle-wall/MiracleWallPublicPanel";

export function MiracleWallHero() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-[#10264a] px-6 py-12 text-white sm:px-10 sm:py-14">
      <p className="text-xs font-bold uppercase tracking-[0.22em] text-gold-300">Miracle Wall</p>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">We believe God</h1>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-sand-100/90">
        &ldquo;For no word from God will ever fail.&rdquo; — Luke 1:37 (NIV)
      </p>
      <p className="mt-4 max-w-2xl text-sm text-sand-100/85">
        Share a prayer need with pastoral care, celebrate answered prayer, and encourage the church family with
        testimonies. New requests are reviewed before anything appears publicly.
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
    </section>
  );
}

export function MiracleWallDestination({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 pb-12 pt-4 sm:px-6 lg:max-w-4xl">
      <MiracleWallHero />
      <MiracleWallPublicPanel signedIn={signedIn} />
    </div>
  );
}
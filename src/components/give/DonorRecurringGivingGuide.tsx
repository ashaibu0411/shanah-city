import Link from "next/link";

export function DonorRecurringGivingGuide() {
  return (
    <section className="mb-8 rounded-2xl border border-emerald-600/20 bg-emerald-50/60 p-5 dark:border-emerald-500/25 dark:bg-emerald-950/20">
      <h2 className="font-display text-lg font-semibold text-night-950 dark:text-sand-50">
        Manage recurring giving
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-night-700 dark:text-sand-200">
        Already giving on a schedule? Sign in and open your giving history to update the amount, payment method, or cancellation. Existing scheduled gifts stay where they were started.
      </p>
      <p className="mt-3">
        <Link
          href="/profile#giving"
          className="text-sm font-semibold text-emerald-800 underline dark:text-emerald-300"
        >
          Your giving &amp; recurring gifts →
        </Link>
      </p>
    </section>
  );
}

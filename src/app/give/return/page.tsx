import Link from "next/link";
import { editorialPremium } from "@/components/app/editorial-premium";
import { anedotReturnStatus } from "@/lib/anedot-return";
import { fundLabel } from "@/lib/giving-types";

export const dynamic = "force-dynamic";

function money(cents: number) {
  return (cents / 100).toLocaleString(undefined, { style: "currency", currency: "USD" });
}

export default async function GiveReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ donation?: string }>;
}) {
  const query = await searchParams;
  const result = await anedotReturnStatus(query.donation);

  return (
    <div className="give-page-premium pb-8">
      <header className={`${editorialPremium.pageHeader} mb-5`}>
        <h1 className={editorialPremium.pageTitle}>{result.status === "confirmed" ? "Gift confirmed" : "Payment not confirmed yet"}</h1>
      </header>
      <section className={`${editorialPremium.card} max-w-xl space-y-4`}>
        {result.status === "confirmed" ? (
          <>
            <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
              This gift is confirmed. Your giving credit is the contribution amount, separate from processing fees.
            </p>
            <dl className="space-y-2 text-sm text-night-800 dark:text-sand-100">
              <div className="flex justify-between gap-4"><dt>Contribution</dt><dd className="font-semibold">{money(result.amountCents)}</dd></div>
              <div className="flex justify-between gap-4"><dt>Category</dt><dd>{fundLabel(result.fund)}</dd></div>
              <div className="flex justify-between gap-4"><dt>Date</dt><dd>{result.givenOn}</dd></div>
              <div className="flex justify-between gap-4"><dt>Status</dt><dd>Confirmed</dd></div>
              <div className="flex justify-between gap-4"><dt>Reference</dt><dd>Ending {result.referenceTail}</dd></div>
            </dl>
            <p className="text-sm leading-relaxed text-night-600 dark:text-sand-300">
              The receipt for this gift is the confirmation already sent for the payment. It also appears in your giving history.
            </p>
          </>
        ) : (
          <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
            Returning from the payment page does not record a contribution. The gift, receipt, and giving history update only after the payment is confirmed. If you canceled, no gift was made.
          </p>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/" className="inline-flex min-h-11 items-center rounded-full bg-night-900 px-5 text-sm font-semibold text-sand-50">Return to Shanah City</Link>
          <Link href="/give" className="inline-flex min-h-11 items-center rounded-full border border-night-900/15 px-5 text-sm font-semibold text-night-900 dark:text-sand-50">Back to giving</Link>
          <Link href="/profile#your-giving" className="inline-flex min-h-11 items-center text-sm font-semibold text-night-800 underline dark:text-sand-100">Giving history</Link>
        </div>
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { editorialPremium } from "@/components/app/editorial-premium";
import type { AnedotReturnView } from "@/lib/anedot-return";
import { fundLabel } from "@/lib/giving-types";

function money(cents: number) {
  return (cents / 100).toLocaleString(undefined, { style: "currency", currency: "USD" });
}

export function GiveReturnStatus({
  initial,
  donation,
}: {
  initial: AnedotReturnView;
  donation: string;
}) {
  const [view, setView] = useState(initial);

  useEffect(() => {
    if (!initial.watch || initial.status === "confirmed") return;
    let stopped = false;
    const started = Date.now();
    const params = new URLSearchParams();
    if (donation) params.set("donation", donation);
    const query = params.toString();

    async function tick() {
      if (stopped || Date.now() - started > 3 * 60 * 1000) return;
      try {
        const response = await fetch(`/api/giving/anedot/return-status${query ? `?${query}` : ""}`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const next = (await response.json()) as AnedotReturnView;
        if (stopped || !next || (next.status !== "pending" && next.status !== "confirmed")) return;
        setView(next);
        if (next.status === "confirmed" || !next.watch) stopped = true;
      } catch {
        /* The page stays pending until the next check. */
      }
    }

    const id = window.setInterval(() => void tick(), 4000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [donation, initial.status, initial.watch]);

  const confirmed = view.status === "confirmed";

  return (
    <>
      <header className={`${editorialPremium.pageHeader} mb-5`}>
        <h1 className={editorialPremium.pageTitle}>{confirmed ? "Gift confirmed" : "Payment not confirmed yet"}</h1>
      </header>
      <section className={`${editorialPremium.card} max-w-xl space-y-4`} aria-live="polite">
        {confirmed ? (
          <>
            <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
              This gift is confirmed. Your giving credit is the contribution amount, separate from processing fees.
            </p>
            <dl className="space-y-2 text-sm text-night-800 dark:text-sand-100">
              <div className="flex justify-between gap-4"><dt>Contribution</dt><dd className="font-semibold">{money(view.amountCents)}</dd></div>
              <div className="flex justify-between gap-4"><dt>Category</dt><dd>{fundLabel(view.fund)}</dd></div>
              <div className="flex justify-between gap-4"><dt>Date</dt><dd>{view.givenOn}</dd></div>
              <div className="flex justify-between gap-4"><dt>Status</dt><dd>Confirmed</dd></div>
              <div className="flex justify-between gap-4"><dt>Reference</dt><dd>Ending {view.referenceTail}</dd></div>
            </dl>
            <p className="text-sm leading-relaxed text-night-600 dark:text-sand-300">
              The receipt for this gift is the confirmation already sent for the payment. It also appears in your giving history.
            </p>
          </>
        ) : (
          <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
            Returning from the payment page does not record a contribution. The gift, receipt, and giving history update only after the payment is confirmed.
            {view.watch ? " This page updates when the confirmation arrives." : ""}
          </p>
        )}
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/" className="inline-flex min-h-11 items-center rounded-full bg-night-900 px-5 text-sm font-semibold text-sand-50">Return to Shanah City</Link>
          <Link href="/give" className="inline-flex min-h-11 items-center rounded-full border border-night-900/15 px-5 text-sm font-semibold text-night-900 dark:text-sand-50">Back to giving</Link>
          <Link href="/profile#your-giving" className="inline-flex min-h-11 items-center text-sm font-semibold text-night-800 underline dark:text-sand-100">Giving history</Link>
        </div>
      </section>
    </>
  );
}

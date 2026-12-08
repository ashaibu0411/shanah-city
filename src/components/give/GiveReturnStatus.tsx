"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/app/BrandLogo";
import { editorialPremium } from "@/components/app/editorial-premium";
import { anedotCheckoutStorageKey, type AnedotReturnView } from "@/lib/anedot-return-shared";
import { fundLabel } from "@/lib/giving-types";

function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function paymentDate(givenOn: string) {
  const parsed = new Date(`${givenOn}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return givenOn;
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function storedCheckout() {
  try {
    const raw = window.sessionStorage.getItem(anedotCheckoutStorageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { reference?: string; category?: string };
    if (!parsed.reference) return null;
    return { reference: parsed.reference, category: parsed.category ?? "" };
  } catch {
    return null;
  }
}

export function GiveReturnStatus({
  initial,
  donation,
}: {
  initial: AnedotReturnView;
  donation: string;
}) {
  const [view, setView] = useState(initial);
  const [categoryHint, setCategoryHint] = useState("");

  useEffect(() => {
    const checkout = storedCheckout();
    if (checkout?.category) setCategoryHint(checkout.category);
    const shouldWatch = initial.watch || (initial.status === "pending" && Boolean(checkout?.reference));
    if (!shouldWatch || initial.status === "confirmed") return;
    let stopped = false;
    const started = Date.now();
    const params = new URLSearchParams();
    if (donation) params.set("donation", donation);
    if (checkout?.reference) params.set("checkout", checkout.reference);

    async function tick() {
      if (stopped || Date.now() - started > 3 * 60 * 1000) return;
      try {
        const response = await fetch(`/api/giving/anedot/return-status?${params.toString()}`, { cache: "no-store" });
        if (!response.ok) return;
        const next = (await response.json()) as AnedotReturnView;
        if (stopped || !next || (next.status !== "pending" && next.status !== "confirmed")) return;
        setView(next);
        if (next.status === "confirmed" || next.watch === false) stopped = true;
      } catch {
        /* The page stays pending until the next check. */
      }
    }

    void tick();
    const id = window.setInterval(() => void tick(), 4000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [donation, initial.status, initial.watch]);

  const confirmed = view.status === "confirmed";
  const category = confirmed
    ? view.categoryLabel || (view.fund === "tithe" && categoryHint === "Covenant Partners" ? "Covenant Partners" : fundLabel(view.fund))
    : "";

  return (
    <>
      <header className={`${editorialPremium.pageHeader} mb-5`}>
        <BrandLogo size="md" className="mb-4" />
        <h1 className={editorialPremium.pageTitle}>{confirmed ? "Gift confirmed" : "Payment not confirmed yet"}</h1>
      </header>
      <section className={`${editorialPremium.card} max-w-xl space-y-5`} aria-live="polite">
        {confirmed ? (
          <>
            <div className="flex items-start gap-4">
              <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-night-900 text-sand-50 dark:bg-sand-100 dark:text-night-900" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M5 12.5 9.2 17 19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <div className="space-y-1">
                <p className="font-display text-xl text-night-900 dark:text-sand-50">Thank you for your gift.</p>
                <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
                  Shanah City has confirmed this contribution. Your giving credit is the gift amount, separate from processing fees.
                </p>
              </div>
            </div>
            <dl className="space-y-2 text-sm text-night-800 dark:text-sand-100">
              <div className="flex justify-between gap-4"><dt>Contribution</dt><dd className="font-semibold">{money(view.amountCents)}</dd></div>
              <div className="flex justify-between gap-4"><dt>Giving category</dt><dd>{category}</dd></div>
              <div className="flex justify-between gap-4"><dt>Payment date</dt><dd>{paymentDate(view.givenOn)}</dd></div>
              <div className="flex justify-between gap-4"><dt>Status</dt><dd>Confirmed</dd></div>
              <div className="flex justify-between gap-4"><dt>Reference</dt><dd>Ending {view.referenceTail}</dd></div>
              {view.feeCents != null ? (
                <div className="flex justify-between gap-4">
                  <dt>Processing fee</dt>
                  <dd>{money(view.feeCents)}{view.feeCovered ? " covered by you" : " withheld"}</dd>
                </div>
              ) : null}
              {view.chargedCents != null ? (
                <div className="flex justify-between gap-4"><dt>Total charged</dt><dd>{money(view.chargedCents)}</dd></div>
              ) : null}
            </dl>
            <p className="text-sm leading-relaxed text-night-600 dark:text-sand-300">
              {category === "Covenant Partners"
                ? "This Covenant Partners gift is counted as tithe. It does not create a second contribution."
                : "This confirmation does not create another contribution."}
              {" "}The receipt is the email already sent for the payment. It also appears in your giving history.
            </p>
          </>
        ) : (
          <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
            Returning from the payment page does not record a contribution. The gift, receipt, and giving history update only after the payment is confirmed.
            {view.watch ? " This page updates when the confirmation arrives." : ""}
          </p>
        )}
        <div className="flex flex-wrap gap-3 pt-1">
          <Link href="/" className="inline-flex min-h-11 items-center rounded-full bg-night-900 px-5 text-sm font-semibold text-sand-50">Return to Shanah City</Link>
          <Link href="/profile#your-giving" className="inline-flex min-h-11 items-center rounded-full border border-night-900/15 px-5 text-sm font-semibold text-night-900 dark:text-sand-50">View giving history</Link>
        </div>
      </section>
    </>
  );
}

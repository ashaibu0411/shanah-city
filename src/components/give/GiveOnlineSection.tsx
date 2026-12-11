"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { editorialPremium } from "@/components/app/editorial-premium";
import { anedotCheckoutStorageKey } from "@/lib/anedot-return-shared";
import { premiumTabPill } from "@/components/app/mobile-premium";
import { Button } from "@/components/ui";
import {
  estimateProcessingFeeCoverage,
  formatGivingFeeHint,
  type GivingFeePaymentMethod,
} from "@/lib/giving-fees";
import { givingTodayDateKey, recurringStartSummary } from "@/lib/giving-recurring-start";
import {
  GIVING_AMOUNT_PRESETS,
  GIVING_CHECKOUT_FREQUENCIES,
  GIVING_CHECKOUT_FUNDS,
  fundLabel,
  isRecurringCheckoutFrequency,
  type GivingCheckoutFrequency,
  type GivingFund,
} from "@/lib/giving-types";
import { openExternalUrl, openHostedGiving } from "@/lib/native-app";
import { getFormattedAccountName } from "@/lib/member-display-name";

type Destination = "main" | "building" | "covenant";
type Pages = { enabled: boolean; main: boolean; building: boolean; covenant: boolean };

const PRIMARY: { id: string; label: string; fund: GivingFund; destination: Destination }[] = [
  { id: "tithe", label: "Tithes", fund: "tithe", destination: "main" },
  { id: "offering", label: "Offerings", fund: "offering", destination: "main" },
  { id: "building", label: "Building Fund", fund: "building", destination: "building" },
  { id: "covenant", label: "Covenant Partners", fund: "tithe", destination: "covenant" },
];

const MORE = GIVING_CHECKOUT_FUNDS.filter(
  (option) =>
    option.value !== "tithe" &&
    option.value !== "offering" &&
    option.value !== "building" &&
    option.value !== "covenant_seed",
);

function formatMoney(amount: number) {
  return amount.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

function categoryFromQuery(value: string | undefined) {
  if (!value) return "tithe";
  if (value === "covenant_seed" || value === "covenant_partners") return "covenant";
  if (PRIMARY.some((option) => option.id === value)) return value;
  if (MORE.some((option) => option.value === value)) return value;
  return "tithe";
}

export function GiveOnlineSection({
  stripeInitially = false,
  anedotInitially = false,
  initialCategory,
  initialAmount,
  authorization = "public",
}: {
  stripeInitially?: boolean;
  anedotInitially?: boolean;
  initialCategory?: string;
  initialAmount?: string;
  authorization?: "public" | "pastor-review";
}) {
  const review = authorization === "pastor-review";
  const { user, loading } = useAuth();
  const [stripeEnabled, setStripeEnabled] = useState(stripeInitially);
  const [pages, setPages] = useState<Pages>({
    enabled: anedotInitially,
    main: anedotInitially,
    building: anedotInitially,
    covenant: anedotInitially,
  });
  const [category, setCategory] = useState(categoryFromQuery(initialCategory));
  const [frequency, setFrequency] = useState<GivingCheckoutFrequency>("once");
  const [preset, setPreset] = useState<number | "custom">(() => {
    const amount = Number(initialAmount);
    if (Number.isFinite(amount) && amount >= 1) return "custom";
    return initialCategory === "covenant" || initialCategory === "covenant_seed" ? 100 : 50;
  });
  const [customAmount, setCustomAmount] = useState(() => {
    const amount = Number(initialAmount);
    return Number.isFinite(amount) && amount >= 1 ? String(amount) : "";
  });
  const [useCardCheckout, setUseCardCheckout] = useState(false);
  const [coverFees, setCoverFees] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<GivingFeePaymentMethod>("card");
  const [recurringStartDate, setRecurringStartDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const minStartDate = useMemo(() => givingTodayDateKey(), []);

  useEffect(() => {
    if (!review) {
      fetch("/api/giving/checkout", { cache: "no-store" })
        .then((response) => response.json())
        .then((data) => setStripeEnabled(Boolean(data.enabled)))
        .catch(() => setStripeEnabled(false));
    }
    fetch(review ? "/api/giving/anedot/review" : "/api/giving/anedot", { cache: "no-store", credentials: "include" })
      .then((response) => response.json())
      .then((data) =>
        setPages({
          enabled: Boolean(data.enabled),
          main: Boolean(data.main),
          building: Boolean(data.building),
          covenant: Boolean(data.covenant),
        }),
      )
      .catch(() => setPages({ enabled: false, main: false, building: false, covenant: false }))
      .finally(() => setLoaded(true));
  }, [review]);

  useEffect(() => {
    if (isRecurringCheckoutFrequency(frequency) && !recurringStartDate) {
      setRecurringStartDate(minStartDate);
    }
  }, [frequency, minStartDate, recurringStartDate]);

  const selected =
    PRIMARY.find((option) => option.id === category) ??
    MORE.find((option) => option.value === category);
  const fund: GivingFund = selected && "destination" in selected ? selected.fund : ((selected?.value ?? "tithe") as GivingFund);
  const destination: Destination = selected && "destination" in selected ? selected.destination : "main";
  const hostedReady = destination === "building" ? pages.building : destination === "covenant" ? pages.covenant : pages.main;
  const cardCheckout = review ? false : useCardCheckout || !hostedReady;
  const amount = preset === "custom" ? Number(customAmount) : preset;
  const presets: number[] = destination === "covenant" ? [100, 150, 250] : [...GIVING_AMOUNT_PRESETS];
  const isRecurring = isRecurringCheckoutFrequency(frequency);
  const frequencyOption = GIVING_CHECKOUT_FREQUENCIES.find((option) => option.value === frequency) ?? GIVING_CHECKOUT_FREQUENCIES[0];
  const feeCoverage = useMemo(() => {
    if (!cardCheckout || !Number.isFinite(amount) || amount < 1) return { fee: 0, total: amount || 0 };
    return estimateProcessingFeeCoverage(amount, paymentMethod);
  }, [amount, cardCheckout, paymentMethod]);
  const checkoutTotal = cardCheckout && coverFees ? feeCoverage.total : amount;
  const categoryLabel = destination === "covenant" ? "Covenant Partners" : fundLabel(fund);

  function chooseCategory(next: string) {
    const nextPresets = next === "covenant" ? [100, 150, 250] : [...GIVING_AMOUNT_PRESETS];
    setCategory(next);
    setUseCardCheckout(false);
    setPreset((current) => (typeof current === "number" && !nextPresets.includes(current) ? nextPresets[0] : current));
  }

  async function startHosted() {
    setMessage(null);
    setSubmitting(true);
    const response = await fetch(review ? "/api/giving/anedot/review" : "/api/giving/anedot/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount, fund, frequency, coverFees, destination }),
    });
    const data = await response.json();
    setSubmitting(false);
    if (response.ok && data.redirectUrl) {
      if (typeof data.checkoutReference === "string" && data.checkoutReference) {
        window.sessionStorage.setItem(anedotCheckoutStorageKey(), JSON.stringify({
          reference: data.checkoutReference,
          category: categoryLabel,
        }));
      }
      await openHostedGiving(data.redirectUrl);
      return;
    }
    setMessage(data.error ?? "Could not open secure giving.");
  }

  async function startCard() {
    setMessage(null);
    setSubmitting(true);
    const payload: Record<string, unknown> = { amount, fund, frequency, coverFees, paymentMethod };
    if (isRecurring && recurringStartDate) payload.recurringStartDate = recurringStartDate;
    const response = await fetch("/api/giving/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    setSubmitting(false);
    if (response.ok && data.url) {
      await openExternalUrl(data.url);
      return;
    }
    setMessage(data.error ?? "Could not start checkout.");
  }

  if (review && !loaded) {
    return <p className={`${editorialPremium.leadCard} mb-8`}>Checking the giving pages.</p>;
  }

  if (review && !pages.enabled) {
    return (
      <section className={`${editorialPremium.leadCard} mb-8`}>
        <h2 className={editorialPremium.sectionTitle}>Giving pages are not connected</h2>
        <p className="mt-3 text-sm leading-relaxed text-night-600 dark:text-sand-300">
          The three approved pages have to be configured before this review can open a payment. Public giving stays off.
        </p>
      </section>
    );
  }

  if (!review && !stripeEnabled && !pages.enabled) {
    return (
      <section className={`${editorialPremium.leadCard} mb-8 border-dashed`}>
        <h2 className={editorialPremium.sectionTitle}>Secure giving is being set up</h2>
        <p className="mt-3 text-sm leading-relaxed text-night-600 dark:text-sand-300">
          Use Cash App, Zelle, or the other options below in the meantime.
        </p>
      </section>
    );
  }

  return (
    <section className={`${editorialPremium.surface} mb-10 overflow-hidden`} aria-labelledby="give-online-title">
      <div className="border-b border-night-900/8 px-6 py-5 sm:px-8 dark:border-white/10">
        <h2 id="give-online-title" className="font-display text-xl font-semibold tracking-tight text-night-950 dark:text-sand-50">
          Give securely
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-night-600 dark:text-sand-300">
          Choose a category and an amount. One-time and recurring gifts finish on a secure page. Coming back from that page does not record a gift until the payment is confirmed.
        </p>
      </div>
      <div className="space-y-8 px-6 py-6 sm:px-8 sm:py-8">
        {!loading && user ? (
          <p className={`${editorialPremium.leadCard} !py-3.5`}>
            Giving as <span className="font-semibold text-night-950 dark:text-sand-50">{getFormattedAccountName(user)}</span>. Confirmed gifts appear in your giving history.
          </p>
        ) : (
          <p className={`${editorialPremium.leadCard} !py-3.5`}>
            Guests can give without an account. <Link href="/sign-in?next=/give" className="font-semibold text-night-950 underline dark:text-sand-50">Sign in</Link> to attach a confirmed gift to your member history.
          </p>
        )}

        <fieldset>
          <legend className={editorialPremium.sectionLabel}>Category</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {PRIMARY.map((option) => (
              <button key={option.id} type="button" onClick={() => chooseCategory(option.id)} className={premiumTabPill(category === option.id, "min-h-11 px-4 py-3")}>
                {option.label}
              </button>
            ))}
          </div>
          {review ? null : <label className="mt-4 block text-sm text-night-700 dark:text-sand-200" htmlFor="give-more-category">
            Other approved categories
            <select
              id="give-more-category"
              className="mt-2 block w-full max-w-xs rounded-2xl border border-night-900/10 bg-white px-4 py-3 text-sm text-night-900 dark:border-white/10 dark:bg-[var(--color-surface)] dark:text-sand-50"
              value={MORE.some((option) => option.value === category) ? category : ""}
              onChange={(event) => {
                if (!event.target.value) return;
                chooseCategory(event.target.value);
              }}
            >
              <option value="">Choose another category</option>
              {MORE.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>}
        </fieldset>

        {destination === "covenant" ? (
          <p className="text-sm leading-relaxed text-night-600 dark:text-sand-300">
            Covenant Seed and Covenant Partners are the same $250 monthly commitment. A smaller gift counts toward that month. These gifts are recorded as tithe. Giving does not enroll you, and a one-time gift does not start a recurring payment. Enrolled partners can follow the month on the <Link href="/covenant" className="font-semibold text-night-950 underline dark:text-sand-50">Covenant Partners</Link> page.
          </p>
        ) : null}
        {fund === "pastor_appreciation" ? (
          <p className="text-sm leading-relaxed text-night-600 dark:text-sand-300">
            Pastor Appreciation is its own category. The gift stays with the church and is not paid to an individual.
          </p>
        ) : null}
        {destination === "main" ? (
          <p className="text-sm leading-relaxed text-night-600 dark:text-sand-300">
            Tithes and offerings stay separate. Building Fund cannot be recorded from this page.
          </p>
        ) : null}
        {destination === "building" ? (
          <p className="text-sm leading-relaxed text-night-600 dark:text-sand-300">
            Building Fund gifts stay with the Building Fund. They are not added to tithes or general offerings.
          </p>
        ) : null}

        <fieldset>
          <legend className={editorialPremium.sectionLabel}>How often</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setFrequency("once")} className={premiumTabPill(frequency === "once", "min-h-11 px-4 py-3")}>One-time</button>
            <button type="button" onClick={() => setFrequency("monthly")} className={premiumTabPill(frequency === "monthly", "min-h-11 px-4 py-3")}>Monthly</button>
            <button type="button" onClick={() => setFrequency("weekly")} className={premiumTabPill(frequency === "weekly", "min-h-11 px-4 py-3")}>Weekly</button>
            <button type="button" onClick={() => setFrequency("biweekly")} className={premiumTabPill(frequency === "biweekly", "min-h-11 px-4 py-3")}>Every 2 weeks</button>
          </div>
        </fieldset>

        {cardCheckout && isRecurring ? (
          <div>
            <label className={editorialPremium.sectionLabel} htmlFor="recurring-start-date">First gift date</label>
            <input id="recurring-start-date" type="date" min={minStartDate} value={recurringStartDate} onChange={(event) => setRecurringStartDate(event.target.value)} className="mt-2 block w-full max-w-xs rounded-2xl border border-night-900/10 bg-white px-4 py-3 text-sm dark:border-white/10 dark:bg-[var(--color-surface)]" />
            <p className="mt-2 text-sm leading-relaxed text-night-600 dark:text-sand-300">{recurringStartSummary(recurringStartDate || minStartDate)}</p>
          </div>
        ) : null}

        <fieldset>
          <legend className={editorialPremium.sectionLabel}>Amount</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {presets.map((value) => (
              <button key={value} type="button" onClick={() => setPreset(value)} className={premiumTabPill(preset === value, "min-h-11 min-w-[4.5rem] px-4 py-3")}>{formatMoney(value)}</button>
            ))}
            <button type="button" onClick={() => setPreset("custom")} className={premiumTabPill(preset === "custom", "min-h-11 px-4 py-3")}>Other</button>
          </div>
          {preset === "custom" ? (
            <input type="number" min="1" step="0.01" inputMode="decimal" value={customAmount} onChange={(event) => setCustomAmount(event.target.value)} placeholder="Enter amount" aria-label="Contribution amount" className="mt-3 w-full max-w-xs rounded-2xl border border-night-900/10 bg-white px-4 py-3 text-sm dark:border-white/10 dark:bg-[var(--color-surface)]" />
          ) : null}
        </fieldset>

        {cardCheckout ? (
          <div className="space-y-4">
            <fieldset>
              <legend className={editorialPremium.sectionLabel}>Card checkout</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setPaymentMethod("card")} className={premiumTabPill(paymentMethod === "card", "min-h-11 px-4 py-3")}>Card</button>
                <button type="button" onClick={() => setPaymentMethod("ach")} className={premiumTabPill(paymentMethod === "ach", "min-h-11 px-4 py-3")}>Bank account</button>
              </div>
            </fieldset>
            {Number.isFinite(amount) && amount >= 1 ? (
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-night-900/8 bg-sand-50/90 px-4 py-4 dark:border-white/10 dark:bg-[var(--color-bg-soft)]">
                <input type="checkbox" checked={coverFees} onChange={(event) => setCoverFees(event.target.checked)} className="mt-1" />
                <span className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
                  Add {formatMoney(feeCoverage.fee)} so the church receives the full {formatMoney(amount)}. {formatGivingFeeHint(amount)}
                </span>
              </label>
            ) : null}
          </div>
        ) : Number.isFinite(amount) && amount >= 1 ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-night-900/8 bg-sand-50/90 px-4 py-4 dark:border-white/10 dark:bg-[var(--color-bg-soft)]">
            <input type="checkbox" checked={coverFees} onChange={(event) => setCoverFees(event.target.checked)} className="mt-1" />
            <span className="text-sm leading-relaxed text-night-700 dark:text-sand-200">I would like to help cover the processing fee.</span>
          </label>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="button"
            className="!min-h-11 !rounded-full !px-6 !py-3 !text-sm !font-semibold"
            disabled={submitting || !Number.isFinite(amount) || amount < 1 || (cardCheckout && !stripeEnabled) || (!cardCheckout && !hostedReady)}
            onClick={() => void (cardCheckout ? startCard() : startHosted())}
          >
            {submitting ? "Opening secure giving…" : cardCheckout ? `Continue to checkout (${formatMoney(checkoutTotal || 0)}${frequencyOption.suffix})` : `Continue securely (${formatMoney(amount)}${isRecurring ? frequencyOption.suffix : ""})`}
          </Button>
          {review || !(hostedReady && stripeEnabled) ? null : (
            <button type="button" className="min-h-11 text-left text-sm font-semibold text-night-800 underline dark:text-sand-100" onClick={() => setUseCardCheckout((current) => !current)}>
              {cardCheckout ? "Use recommended giving" : "Use the existing card checkout (Stripe)"}
            </button>
          )}
        </div>
        {!hostedReady && stripeEnabled && pages.enabled ? (
          <p className="text-sm leading-relaxed text-night-600 dark:text-sand-300">
            {categoryLabel} still uses the existing card checkout until its giving page is connected.
          </p>
        ) : null}
        <p className="text-sm leading-relaxed text-night-500 dark:text-sand-400">
          {cardCheckout
            ? "Card checkout is processed by Stripe. Existing recurring gifts stay there and can be managed from Profile."
            : "Use the back button if you decide not to finish. A receipt is sent after the gift is confirmed, and it then appears in giving history."}
        </p>
        {message ? <p className="text-sm text-red-700 dark:text-red-300" role="alert">{message}</p> : null}
      </div>
    </section>
  );
}

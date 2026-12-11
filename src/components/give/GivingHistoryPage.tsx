"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MemberRecurringGivingPanel } from "@/components/give/MemberRecurringGivingPanel";
import {
  annualVerifiedTotal,
  denverCalendarYear,
  formatGivingDate,
  formatGivingMoney,
  givingContribution,
  givingPaymentLabel,
  givingStatusLabel,
} from "@/components/give/giving-display";
import { useMemberGiving, type HistoryRecord } from "@/components/give/use-member-giving";
import { PageHeader } from "@/components/ui";
import { statementRange, type StatementPeriodKind } from "@/lib/finance-team/statements";

const MONTHS = [
  ["all", "All months"],
  ["01", "January"],
  ["02", "February"],
  ["03", "March"],
  ["04", "April"],
  ["05", "May"],
  ["06", "June"],
  ["07", "July"],
  ["08", "August"],
  ["09", "September"],
  ["10", "October"],
  ["11", "November"],
  ["12", "December"],
] as const;

export function GivingHistoryPage() {
  const router = useRouter();
  const { user, loading, records, fetching, loadError } = useMemberGiving();
  const currentYear = denverCalendarYear();
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const years = useMemo(() => {
    const found = new Set(records.map((record) => record.givenOn.slice(0, 4)).filter((value) => /^\d{4}$/.test(value)));
    found.add(currentYear);
    return [...found].sort((a, b) => b.localeCompare(a));
  }, [records, currentYear]);

  const visible = useMemo(
    () =>
      records.filter((record) => {
        if (!record.givenOn.startsWith(year)) return false;
        if (month !== "all" && record.givenOn.slice(5, 7) !== month) return false;
        return true;
      }),
    [records, year, month],
  );

  const selected = records.find((record) => record.id === selectedId) ?? null;

  useEffect(() => {
    if (!loading && !user) router.replace("/sign-in?next=/profile/giving");
  }, [loading, user, router]);

  if (loading || !user) return <p className="text-sm text-night-600">Loading giving history…</p>;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        title="Giving History"
        description="Your verified contributions. Open a gift for fees and receipt details."
        backHref="/profile"
        backLabel="Profile"
      />
      <p className="text-xs font-semibold text-night-500 dark:text-sand-300">{year} verified total</p>
      <p className="mt-1 font-display text-3xl font-semibold text-night-900 dark:text-sand-50">
        {formatGivingMoney(annualVerifiedTotal(records, year))}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold text-night-600 dark:text-sand-300">
          Year
          <select
            value={year}
            onChange={(event) => setYear(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl border border-night-900/10 bg-white px-3 text-base text-night-900 dark:border-white/15 dark:bg-night-900 dark:text-sand-50"
          >
            {years.map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-night-600 dark:text-sand-300">
          Month
          <select
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl border border-night-900/10 bg-white px-3 text-base text-night-900 dark:border-white/15 dark:bg-night-900 dark:text-sand-50"
          >
            {MONTHS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      {loadError ? <p className="mt-4 text-sm text-rose-700">{loadError}</p> : null}
      {fetching && records.length === 0 ? <p className="mt-4 text-sm text-night-500">Loading gifts…</p> : null}
      {!fetching && visible.length === 0 ? (
        <p className="mt-4 text-sm text-night-600 dark:text-sand-300">
          No gifts in this period. <Link className="font-semibold underline" href="/give">Make a contribution</Link>
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-night-900/8 dark:divide-white/10">
          {visible.map((record) => (
            <li key={record.id}>
              <button
                type="button"
                className="flex min-h-16 w-full items-center justify-between gap-3 py-3 text-left"
                onClick={() => setSelectedId(record.id === selectedId ? null : record.id)}
                aria-expanded={record.id === selectedId}
              >
                <span className="min-w-0">
                  <span className="block font-semibold text-night-900 dark:text-sand-50">{record.fundLabel}</span>
                  <span className="mt-0.5 block text-sm text-night-500 dark:text-sand-300">
                    {formatGivingDate(record.givenOn)}
                    <span className="ml-2">{givingPaymentLabel(record)}</span>
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold text-night-900 dark:text-sand-50">{formatGivingMoney(givingContribution(record))}</span>
                  <span className="mt-0.5 block text-xs text-night-500 dark:text-sand-300">{givingStatusLabel(record)}</span>
                </span>
              </button>
              {selected?.id === record.id ? <GiftDetail record={record} /> : null}
            </li>
          ))}
        </ul>
      )}
      <section id="recurring" className="mt-8 scroll-mt-24 border-t border-night-900/8 pt-6 dark:border-white/10">
        <h2 className="font-display text-xl font-semibold text-night-900 dark:text-sand-50">Recurring giving</h2>
        <MemberRecurringGivingPanel />
      </section>
      <MemberStatements />
    </div>
  );
}

function MemberStatements() {
  const [kind, setKind] = useState<StatementPeriodKind>("year");
  const [layout, setLayout] = useState<"summary" | "detail">("detail");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const range = statementRange(kind, undefined, { start, end });
  const href = `/api/profile/giving-statement?kind=${kind}&layout=${layout}&start=${range.start}&end=${range.end}`;
  const choices: StatementPeriodKind[] = ["month", "quarter", "year", "lifetime", "custom"];
  return (
    <section id="statements" className="mt-8 scroll-mt-24 border-t border-night-900/8 pt-6 dark:border-white/10">
      <h2 className="font-display text-xl font-semibold text-night-900 dark:text-sand-50">Contribution statements</h2>
      <p className="mt-2 text-sm leading-relaxed text-night-600 dark:text-sand-300">
        Download a statement of your own verified gifts. If Finance has approved that period, the file is the issued statement. Otherwise it is a personal copy and is not a tax statement. Nothing is emailed from here, and another person's giving is never included.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {choices.map((item) => (
          <button key={item} type="button" className={`min-h-11 rounded-full px-3 text-sm font-semibold ${kind === item ? "bg-night-900 text-sand-50 dark:bg-sand-50 dark:text-night-900" : "bg-sand-100 text-night-900 dark:bg-night-800 dark:text-sand-50"}`} onClick={() => setKind(item)}>
            {item === "lifetime" ? "Lifetime" : item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>
      {kind === "custom" ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-night-700 dark:text-sand-200">From
            <input className="mt-1 block min-h-11 w-full rounded-lg border border-night-900/15 bg-transparent px-3 dark:border-white/15" type="date" value={start} onChange={(event) => setStart(event.target.value)} />
          </label>
          <label className="text-sm text-night-700 dark:text-sand-200">Through
            <input className="mt-1 block min-h-11 w-full rounded-lg border border-night-900/15 bg-transparent px-3 dark:border-white/15" type="date" value={end} onChange={(event) => setEnd(event.target.value)} />
          </label>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={`min-h-11 rounded-full px-3 text-sm font-semibold ${layout === "summary" ? "bg-night-900 text-sand-50 dark:bg-sand-50 dark:text-night-900" : "bg-sand-100 text-night-900 dark:bg-night-800 dark:text-sand-50"}`} onClick={() => setLayout("summary")}>Summary</button>
        <button type="button" className={`min-h-11 rounded-full px-3 text-sm font-semibold ${layout === "detail" ? "bg-night-900 text-sand-50 dark:bg-sand-50 dark:text-night-900" : "bg-sand-100 text-night-900 dark:bg-night-800 dark:text-sand-50"}`} onClick={() => setLayout("detail")}>Detailed</button>
      </div>
      <a className="mt-4 inline-flex min-h-11 items-center font-semibold text-night-900 underline dark:text-sand-50" href={href}>Download statement</a>
    </section>
  );
}

function GiftDetail({ record }: { record: HistoryRecord }) {
  const contribution = record.contributionAmount ?? givingContribution(record);
  const covered = record.coveredFeeAmount ?? 0;
  const processing = record.processingFeeAmount ?? 0;
  const charged = record.chargedAmount;
  return (
    <div className="mb-3 rounded-xl bg-sand-50 px-3 py-3 text-sm text-night-800 dark:bg-night-900 dark:text-sand-100">
      <p>Contribution {formatGivingMoney(contribution)}</p>
      {record.processingFeeKnown && processing > 0 ? <p className="mt-1">Processing fee {formatGivingMoney(processing)}</p> : null}
      {!record.processingFeeKnown ? <p className="mt-1">Processing fee is on the Stripe receipt.</p> : null}
      {covered > 0 ? <p className="mt-1">Donor-covered fee {formatGivingMoney(covered)}</p> : null}
      {charged && charged > 0 ? <p className="mt-1">Total charged {formatGivingMoney(charged)}</p> : null}
      <p className="mt-1">{givingPaymentLabel(record)} · {givingStatusLabel(record)}</p>
      <p className="mt-1">{formatGivingDate(record.givenOn)}</p>
      <p className="mt-2 text-night-600 dark:text-sand-300">
        {record.thankYouSentAt
          ? `Receipt emailed ${formatGivingDate(record.thankYouSentAt)}.`
          : "A receipt is emailed to your account when this gift is confirmed."}
      </p>
    </div>
  );
}

"use client";

import Link from "next/link";
import { Card } from "@/components/ui";
import { MemberRecurringGivingPanel } from "@/components/give/MemberRecurringGivingPanel";
import { annualVerifiedTotal, denverCalendarYear, formatGivingMoney } from "@/components/give/giving-display";
import { useMemberGiving } from "@/components/give/use-member-giving";

const linkClass =
  "flex min-h-11 items-center justify-between border-t border-night-900/8 py-2 text-sm font-semibold text-night-900 dark:border-white/10 dark:text-sand-50";

export function MemberGivingHistory() {
  const { user, loading, records, offPlatform, fetching, loadError } = useMemberGiving();
  const year = denverCalendarYear();

  if (loading || !user) return null;

  const pending = offPlatform.filter((row) => row.status === "pending_finance" || row.status === "acknowledged");

  return (
    <div id="your-giving">
      <Card>
        <h2 className="font-display text-xl font-semibold text-night-900 dark:text-sand-50">My Giving</h2>
        <p className="mt-3 text-xs font-semibold text-night-500 dark:text-sand-300">{year} verified contributions</p>
        <p className="mt-1 font-display text-3xl font-semibold text-night-900 dark:text-sand-50">
          {fetching && records.length === 0 ? "…" : formatGivingMoney(annualVerifiedTotal(records, year))}
        </p>
        <div className="mt-3">
          <MemberRecurringGivingPanel variant="summary" />
        </div>
        {pending.length > 0 ? (
          <p className="mt-3 text-sm text-night-600 dark:text-sand-300">
            {pending.length} gift{pending.length === 1 ? "" : "s"} waiting for Finance to match.
          </p>
        ) : null}
        {loadError ? <p className="mt-3 text-sm text-rose-700">{loadError}</p> : null}
        <nav className="mt-4" aria-label="Giving">
          <Link className={linkClass} href="/profile/giving">
            View Giving History <span aria-hidden="true">›</span>
          </Link>
          <Link className={linkClass} href="/profile/giving#recurring">
            Manage Recurring Giving <span aria-hidden="true">›</span>
          </Link>
          <Link className={linkClass} href="/profile/giving#statements">
            Giving Statements and Receipts <span aria-hidden="true">›</span>
          </Link>
          <Link className={linkClass} href="/give">
            Make a Contribution <span aria-hidden="true">›</span>
          </Link>
        </nav>
      </Card>
    </div>
  );
}

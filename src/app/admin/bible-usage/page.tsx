import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { bibleApiUsageReport } from "@/lib/bible/api-bible-server";

export default async function BibleUsagePage() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/admin/bible-usage");
  if (!(await isSeniorPastorUser(user.id))) redirect("/");
  const report = await bibleApiUsageReport();
  const percent = Math.min(100, Math.round((report.requestCount / report.allowance) * 100));
  const warningCopy = report.warning === "exhausted"
    ? "This month's allowance is used. Copyrighted passages stay in the reader without another translation's wording. The plan is not upgraded automatically."
    : report.warning === "90"
      ? "90% of this month's allowance has been used."
      : report.warning === "75"
        ? "75% of this month's allowance has been used."
        : "Usage is below the 75% warning.";

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-night-900 dark:text-sand-50">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-night-600 dark:text-sand-300">Shanah City · Senior Pastor</p>
        <h1 className="font-display text-3xl font-semibold">Scripture API usage</h1>
        <p className="text-sm leading-relaxed text-night-700 dark:text-sand-200">
          API.Bible resets this allowance at 00:00 UTC{report.billingDay ? ` on day ${report.billingDay} of the billing cycle` : ""}. The current period is {report.monthKey} and the next reset is {report.resetsAt}. Public-domain King James, World English, and American Standard passages are not counted here.
        </p>
      </header>
      <section className="rounded-2xl bg-white p-5 ring-1 ring-night-900/10 dark:bg-night-900 dark:ring-white/15">
        <p className="text-sm text-night-600 dark:text-sand-300">Requests this month</p>
        <p className="mt-1 font-display text-4xl font-semibold">{report.requestCount.toLocaleString("en-US")}</p>
        <p className="mt-1 text-sm text-night-700 dark:text-sand-200">of {report.allowance.toLocaleString("en-US")} ({percent}%)</p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-sand-100 dark:bg-night-800" aria-hidden="true">
          <div className="h-full bg-clay-500" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-4 text-sm leading-relaxed" role="status">{warningCopy}</p>
        {report.provisional ? (
          <p className="mt-3 text-sm leading-relaxed">
            The API.Bible dashboard billing day is not set on this server, so this count follows the UTC calendar month. It will follow the provider cycle after API_BIBLE_BILLING_DAY is set to the reset day shown in that dashboard. The plan is not upgraded from here.
          </p>
        ) : null}
      </section>
      <section className="space-y-3 text-sm leading-relaxed text-night-700 dark:text-sand-200">
        <p>
          Copyrighted translations are {report.copyrightedEnabled ? "turned on for this server." : "turned off. NKJV, NLT, and AMP are not requested and are not shown."}
        </p>
        <p>The same passage is fetched once and kept for 14 days. A repeated open does not spend another request. Failed wording is never replaced with a different translation.</p>
        <p>
          <Link href="/bible/copyright" className="font-semibold underline">Copyright and API.Bible attribution</Link>
        </p>
      </section>
    </main>
  );
}

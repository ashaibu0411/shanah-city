import { FollowUpReports } from "@/components/frontliners/FollowUpReports";

export default function FollowUpReportsRoute() {
  return (
    <section aria-labelledby="follow-up-reports-heading">
      <h2 id="follow-up-reports-heading" className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">
        Reports
      </h2>
      <div className="rounded-2xl bg-white p-4 ring-1 ring-night-900/8 dark:bg-night-900/30 dark:ring-white/10">
        <FollowUpReports />
      </div>
    </section>
  );
}
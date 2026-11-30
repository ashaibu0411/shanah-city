import { FollowUpReports } from "@/components/frontliners/FollowUpReports";

export default function AdminGuestReportsPage() {
  return (
    <section>
      <h2 className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">Reports</h2>
      <FollowUpReports />
    </section>
  );
}
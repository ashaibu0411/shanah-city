import { FollowUpReferralsView } from "@/components/follow-up/FollowUpReferralsView";

export default function AdminGuestReferralsPage() {
  return (
    <section>
      <h2 className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">Referrals</h2>
      <FollowUpReferralsView />
    </section>
  );
}
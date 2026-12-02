import { FollowUpReferralsView } from "@/components/follow-up/FollowUpReferralsView";

export default function FollowUpReferralsRoute() {
  return (
    <section aria-labelledby="follow-up-referrals-heading">
      <h2 id="follow-up-referrals-heading" className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">
        Ministry referrals
      </h2>
      <FollowUpReferralsView />
    </section>
  );
}
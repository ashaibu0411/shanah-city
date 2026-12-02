import { FollowUpTeamView } from "@/components/follow-up/FollowUpTeamView";

export default function FollowUpTeamRoute() {
  return (
    <section aria-labelledby="follow-up-team-heading">
      <h2 id="follow-up-team-heading" className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">
        Team management
      </h2>
      <FollowUpTeamView />
    </section>
  );
}
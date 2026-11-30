import { FollowUpTeamView } from "@/components/follow-up/FollowUpTeamView";

export default function AdminGuestTeamPage() {
  return (
    <section>
      <h2 className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">Team</h2>
      <FollowUpTeamView />
    </section>
  );
}
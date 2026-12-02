import { FollowUpCallbacksView } from "@/components/follow-up/FollowUpCallbacksView";

export default function AdminGuestCallbacksPage() {
  return (
    <section>
      <h2 className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">Callbacks</h2>
      <FollowUpCallbacksView />
    </section>
  );
}
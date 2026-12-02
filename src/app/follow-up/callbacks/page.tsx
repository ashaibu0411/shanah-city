import { FollowUpCallbacksView } from "@/components/follow-up/FollowUpCallbacksView";

export default function FollowUpCallbacksRoute() {
  return (
    <section aria-labelledby="follow-up-callbacks-heading">
      <h2 id="follow-up-callbacks-heading" className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">
        Scheduled callbacks
      </h2>
      <FollowUpCallbacksView />
    </section>
  );
}
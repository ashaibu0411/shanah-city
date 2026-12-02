import { FollowUpCallbacksView } from "@/components/follow-up/FollowUpCallbacksView";

export default function FollowUpCallbacksRoute() {
  return (
    <section aria-labelledby="follow-up-callbacks-heading">
      <h2 id="follow-up-callbacks-heading" className="sr-only">
        Scheduled callbacks
      </h2>
      <FollowUpCallbacksView />
    </section>
  );
}
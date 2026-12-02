import { FollowUpTasksWorkspace } from "@/components/follow-up/FollowUpTasksWorkspace";

export default function AdminGuestAssignmentsPage() {
  return (
    <section>
      <h2 className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">Tasks</h2>
      <FollowUpTasksWorkspace />
    </section>
  );
}
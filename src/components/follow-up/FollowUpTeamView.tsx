"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { FollowUpSundayChecklist } from "@/components/frontliners/FollowUpSundayChecklist";
import { FOLLOW_UP_GROUP_ID } from "@/lib/follow-up-types";
import { Button } from "@/components/ui";

export function FollowUpTeamView() {
  const { permissions } = useAuth();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white p-5 ring-1 ring-night-900/8 dark:bg-night-900/30 dark:ring-white/10">
        <h2 className="font-display text-lg font-semibold text-night-900 dark:text-sand-50">Team & access</h2>
        <p className="mt-2 text-sm text-night-600 dark:text-sand-300">
          Add members, approve ministry access, and assign group leaders in the Follow-Up Ministry group.
        </p>
        <Button href={`/groups/${FOLLOW_UP_GROUP_ID}`} className="mt-4 min-h-11 w-full sm:w-auto">
          Open Follow-Up Ministry group
        </Button>
      </section>

      {permissions.canManageFollowUp ? (
        <section className="rounded-2xl bg-white p-4 ring-1 ring-night-900/8 dark:bg-night-900/30 dark:ring-white/10">
          <FollowUpSundayChecklist />
        </section>
      ) : (
        <p className="text-sm text-night-600 dark:text-sand-300">
          Sunday checklist updates are limited to leaders.{" "}
          <Link href={`/groups/${FOLLOW_UP_GROUP_ID}`} className="font-semibold text-[#10264a] underline dark:text-sand-100">
            View the team roster
          </Link>
          .
        </p>
      )}
    </div>
  );
}
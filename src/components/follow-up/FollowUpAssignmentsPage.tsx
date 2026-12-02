"use client";

import Link from "next/link";
import { FollowUpAssignments } from "@/components/frontliners/FollowUpAssignments";
import { useGuestList } from "@/components/follow-up/useGuestList";

export function FollowUpAssignmentsPage() {
  const { guests, reload, loading } = useGuestList(true);

  return (
    <div className="space-y-4">
      <p className="text-sm text-night-600 dark:text-sand-300">
        Record contact on a guest profile after you reach out.{" "}
        <Link href="/follow-up/guests" className="font-semibold text-[#10264a] underline dark:text-sand-100">
          Guest directory
        </Link>
      </p>
      {!loading ? (
        <FollowUpAssignments
          guests={guests.map((g) => ({ id: g.id, name: g.name, status: g.status }))}
          onChanged={() => void reload()}
        />
      ) : (
        <p className="text-sm text-night-500">Loading…</p>
      )}
    </div>
  );
}
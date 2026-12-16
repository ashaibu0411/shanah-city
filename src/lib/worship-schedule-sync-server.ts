import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import {
  listGroupServiceSchedules,
  persistGroupServiceSchedule,
} from "@/lib/choir-service-schedule-server";
import { scheduleAssignmentsFromWorshipTeam } from "@/lib/worship-team-link";
import type { WorshipServicePlan } from "@/lib/worship-types";

/**
 * Keep the choir service schedule aligned with the authoritative published plan.team.
 * Updates or creates the matching date/time entry when publishing an explicit worship plan.
 * Does not invent unrelated service dates.
 */
export async function syncServiceScheduleFromWorshipTeam(
  plan: WorshipServicePlan,
  actor: { id: string; name: string },
) {
  if (plan.status !== "published") return { synced: false as const, reason: "not_published" };
  if (!plan.team.length) return { synced: false as const, reason: "empty_team" };

  const assignments = scheduleAssignmentsFromWorshipTeam(plan.team);
  const existing = await listGroupServiceSchedules(SHANAH_WORSHIP_GROUP_ID);
  const match = existing.find(
    (entry) => entry.serviceDate === plan.serviceDate && entry.serviceTime === plan.serviceTime,
  );

  const program =
    match?.program ??
    (plan.serviceType === "friday" ? "glory-encounter" : "sunday-service");

  await persistGroupServiceSchedule({
    id: match?.id,
    groupId: SHANAH_WORSHIP_GROUP_ID,
    serviceDate: plan.serviceDate,
    serviceTime: plan.serviceTime,
    program,
    assignments,
    notes: match?.notes,
    actor,
  });

  return { synced: true as const, assignmentCount: assignments.length };
}

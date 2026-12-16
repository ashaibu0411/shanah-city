import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";

export function choirTeamReadinessHref(
  groupId: string = SHANAH_WORSHIP_GROUP_ID,
  planKey?: string | null,
) {
  const base = `/groups/${encodeURIComponent(groupId)}/team-readiness`;
  if (!planKey) return base;
  return `${base}?planKey=${encodeURIComponent(planKey)}`;
}

export function choirTeamReadinessSettingsHref(groupId: string = SHANAH_WORSHIP_GROUP_ID) {
  return `${choirTeamReadinessHref(groupId)}?tab=settings`;
}

/** Shared limits and validation for private Vision Center invitations. */
export const MAX_VISION_INVITE_MEMBERS = 50;

type VisionInviteBatch = { error: string } | { userIds: string[]; deadline: Date | null };

export function normalizeVisionInviteBatch(userIds: unknown, deadline: unknown, now = new Date()): VisionInviteBatch {
  if (!Array.isArray(userIds) || !userIds.length || userIds.length > MAX_VISION_INVITE_MEMBERS ||
      userIds.some(id => typeof id !== "string" || !id.trim() || id.length > 120 || id !== id.trim())) {
    return { error: "Choose between 1 and 50 valid members." } as const;
  }
  const ids = [...new Set<string>(userIds)];
  let due: Date | null = null;
  if (deadline !== undefined && deadline !== null && deadline !== "") {
    if (typeof deadline !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
      return { error: "Choose a valid deadline." } as const;
    }
    due = new Date(deadline + "T23:59:59.000Z");
    if (!Number.isFinite(due.getTime()) || due.toISOString().slice(0, 10) !== deadline) {
      return { error: "Choose a valid deadline." } as const;
    }
    if (due.getTime() < now.getTime()) return { error: "Choose a future deadline." } as const;
  }
  return { userIds: ids, deadline: due } as const;
}

export function toggleVisionInviteMember<T extends { id: string }>(selected: T[], member: T): T[] {
  if (selected.some(item => item.id === member.id)) return selected.filter(item => item.id !== member.id);
  return selected.length < MAX_VISION_INVITE_MEMBERS ? [...selected, member] : selected;
}

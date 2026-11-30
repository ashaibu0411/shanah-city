import { getGroups } from "@/lib/group-server";
import { memberHasFullGroupAccess } from "@/lib/ministry-readiness-server";
import type { FormNotificationRuleRecord } from "@/lib/form-notification-types";

export async function resolveFormNotificationRecipientUserIds(
  rule: Pick<FormNotificationRuleRecord, "recipientGroupIds" | "includeAllGroupMembers">,
): Promise<string[]> {
  const groups = await getGroups();
  const ids = new Set<string>();

  for (const groupId of rule.recipientGroupIds) {
    const group = groups.find((item) => item.id === groupId);
    if (!group) continue;

    const candidates = new Set<string>();
    if (rule.includeAllGroupMembers) {
      group.memberIds?.forEach((id) => candidates.add(id));
      group.adminIds?.forEach((id) => candidates.add(id));
      group.assistantAdminIds?.forEach((id) => candidates.add(id));
    } else {
      group.adminIds?.forEach((id) => candidates.add(id));
      group.assistantAdminIds?.forEach((id) => candidates.add(id));
    }

    if (rule.includeAllGroupMembers) {
      await Promise.all(
        [...candidates].map(async (userId) => {
          const access = await memberHasFullGroupAccess(userId, groupId);
          if (access.allowed) ids.add(userId);
        }),
      );
    } else {
      candidates.forEach((userId) => ids.add(userId));
    }
  }

  return [...ids];
}
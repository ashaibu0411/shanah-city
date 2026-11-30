import { getGroups } from "@/lib/group-server";
import type { FormNotificationRuleRecord } from "@/lib/form-notification-types";

export async function resolveFormNotificationRecipientUserIds(
  rule: Pick<FormNotificationRuleRecord, "recipientGroupIds" | "includeAllGroupMembers">,
): Promise<string[]> {
  const groups = await getGroups();
  const ids = new Set<string>();

  for (const groupId of rule.recipientGroupIds) {
    const group = groups.find((item) => item.id === groupId);
    if (!group) continue;

    if (rule.includeAllGroupMembers) {
      group.memberIds?.forEach((id) => ids.add(id));
      group.adminIds?.forEach((id) => ids.add(id));
      group.assistantAdminIds?.forEach((id) => ids.add(id));
    } else {
      group.adminIds?.forEach((id) => ids.add(id));
      group.assistantAdminIds?.forEach((id) => ids.add(id));
    }
  }

  return [...ids];
}
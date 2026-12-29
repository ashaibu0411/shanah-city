// Only the canonical private outreach team can open this operational workspace.
// Never resolve another group by its display name.
import { CARES_GROUP_ID } from "./church-groups";
export { CARES_GROUP_ID };
export function isPrivateCaresGroup(
  group: { id: string; category: string; visibility: string; requiresApproval?: boolean; signupVisible?: boolean; isSystem?: boolean },
) {
  return group.id === CARES_GROUP_ID && group.category === "ministry" &&
    group.visibility === "private" && group.requiresApproval === true && group.signupVisible === false && group.isSystem === true;
}

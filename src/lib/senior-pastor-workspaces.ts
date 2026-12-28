export type HomeWorkspace = {
  path: string; label: string; description: string; iconPath: string;
  /** Present only for the Senior Pastor's collapsed department directory. */
  section?: "departments";
};

const overview: HomeWorkspace = {
  path:"/leadership/vision/workspaces", label:"Senior Pastor Workspace",
  description:"Churchwide vision, leadership and departmental progress", iconPath:"/calendar",
};
const administration: HomeWorkspace = {
  path:"/admin", label:"Administration",
  description:"Your authorized management and oversight tools", iconPath:"/profile",
};
const review: HomeWorkspace = {
  path:"/leadership/vision/access-review", label:"Review my leadership assignments",
  description:"Check current roles and ministry leadership coverage", iconPath:"/groups",
  section:"departments",
};

/** Layout only. The callers must use verified Senior Pastor and existing route
 * permissions. No client input, role grant, membership change or bypass. */
export function seniorPastorHomeWorkspaces(
  assignedDepartments: readonly HomeWorkspace[],
  authorizedEssentials: readonly HomeWorkspace[],
): HomeWorkspace[] {
  const allowed = authorizedEssentials.filter(item=>item.path==="/finance"||item.path==="/leadership/ask-shepherd");
  const ordered = [overview,administration,...allowed,...assignedDepartments.map(item=>({...item,section:"departments" as const})),review];
  const seen=new Set<string>();
  return ordered.filter(item=>{
    if(seen.has(item.path)) return false;
    seen.add(item.path);
    return true;
  });
}

export type LeadershipReviewGroup = {
  id:string; name:string; memberIds:readonly string[]; adminIds:readonly string[];
  assistantAdminIds?:readonly string[];
};
/** Return only counts/own roles, never the identities of other leaders. */
export function leadershipReviewRows(groups:readonly LeadershipReviewGroup[], userId:string, officialIds:ReadonlySet<string>) {
  return groups.filter(group=>officialIds.has(group.id) && group.memberIds.includes(userId) &&
    (group.adminIds.includes(userId) || group.assistantAdminIds?.includes(userId)))
    .map(group=>({
      id:group.id, name:group.name,
      role:group.adminIds.includes(userId)?"Primary leader" as const:"Assistant leader" as const,
      otherPrimaryLeaders:new Set(group.adminIds.filter(id=>id!==userId&&group.memberIds.includes(id))).size,
    })).sort((a,b)=>a.name.localeCompare(b.name));
}

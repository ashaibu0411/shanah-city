import type { GroupCategory, GroupVisibility } from "@/lib/group-types";
import { CARES_GROUP_ID } from "./cares-workspace";

export const ADMIN_GROUP_ID = "group-admin";
/** @deprecated Legacy group ids kept for migration only — not real groups. */
export const SENIOR_PASTOR_GROUP_ID = "group-senior-pastor";
/** @deprecated Legacy group ids kept for migration only — not real groups. */
export const ASSOCIATE_PASTOR_GROUP_ID = "group-associate-pastor";
export const DEPRECATED_PASTORAL_ROLE_GROUP_IDS = new Set([
  SENIOR_PASTOR_GROUP_ID,
  ASSOCIATE_PASTOR_GROUP_ID,
]);

export function isDeprecatedPastoralRoleGroup(groupId: string) {
  return DEPRECATED_PASTORAL_ROLE_GROUP_IDS.has(groupId);
}
export const TEAM_ZNCF_GROUP_ID = "group-team-zncf";
export const PASTORS_GROUP_ID = "group-pastors";
export const LEADERS_GROUP_ID = "group-leaders";
export const SHANAH_POWER_COUPLES_GROUP_ID = "group-shanah-power-couples";
export const FOLLOW_UP_GROUP_ID = "group-follow-up";
export const YOUNG_ADULTS_GROUP_ID = "group-young-adults";

export const CALENDAR_GROUP_TABS = {
  choir: "group-choir",
  pastors: "group-pastors",
} as const;

export type ChurchGroupSeed = {
  id: string;
  name: string;
  description: string;
  category: GroupCategory;
  visibility: GroupVisibility;
  requiresApproval: boolean;
  signupVisible: boolean;
  isSystem: boolean;
};

export const CHURCH_MINISTRY_GROUPS: ChurchGroupSeed[] = [
  {
    id: ADMIN_GROUP_ID,
    name: "Admin Group",
    description:
      "Church administrators with full access to calendar, member tools, and approvals.",
    category: "other",
    visibility: "private",
    requiresApproval: true,
    signupVisible: false,
    isSystem: true,
  },
  {
    id: PASTORS_GROUP_ID,
    name: "Pastors",
    description: "Pastoral team calendar and time away — not ministry report review.",
    category: "ministry",
    visibility: "private",
    requiresApproval: true,
    signupVisible: false,
    isSystem: true,
  },
  {
    id: TEAM_ZNCF_GROUP_ID,
    name: "Team ZNCF",
    description: "Private devotion writers who draft and publish daily devotions.",
    category: "other",
    visibility: "private",
    requiresApproval: true,
    signupVisible: false,
    isSystem: true,
  },
  {
    id: LEADERS_GROUP_ID,
    name: "Leaders",
    description: "Ministry and service leaders across the church.",
    category: "ministry",
    visibility: "private",
    requiresApproval: true,
    signupVisible: false,
    isSystem: true,
  },
  {
    id: "group-team-lead",
    name: "Team Lead",
    description: "Backend and operations team leads.",
    category: "other",
    visibility: "private",
    requiresApproval: true,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-finance",
    name: "Finance Team",
    description: "Treasury counters who record weekly offering totals.",
    category: "other",
    visibility: "private",
    requiresApproval: true,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-frontliners",
    name: "FrontLiners",
    description: "Sunday service teams — ushers, greeters, and door volunteers.",
    category: "ministry",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-ushering",
    name: "Ushering Ministry",
    description: "Ushers and greeters who welcome guests and serve during worship.",
    category: "ministry",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: FOLLOW_UP_GROUP_ID,
    name: "Follow-Up Ministry",
    description:
      "Welcome guests, make follow-up calls within 48 hours, and connect visitors to pastoral care. Admin approval required.",
    category: "ministry",
    visibility: "public",
    requiresApproval: true,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: CARES_GROUP_ID,
    name: "Shanah Cares",
    description: "Private outreach volunteer team for community compassion, practical support and anonymous impact reporting.",
    category: "ministry",
    visibility: "private",
    requiresApproval: true,
    signupVisible: false,
    isSystem: true,
  },
  {
    id: "group-prayer",
    name: "Prayer Ministry",
    description: "Intercessors and prayer team.",
    category: "ministry",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-shanah-ladies",
    name: "Shanah Ladies",
    description: "Women's ministry fellowship and events.",
    category: "ministry",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-men-legacy",
    name: "Men of Legacy",
    description: "Men's ministry and discipleship.",
    category: "ministry",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-shanah-power-couples",
    name: "Shanah Power Couples",
    description:
      "Married couples growing together in faith, prayer, and unity — monthly gatherings and fellowship.",
    category: "ministry",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-teens",
    name: "Teens",
    description: "Teen ministry and youth gatherings.",
    category: "youth",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-kids",
    name: "Shanah Kids Ministry",
    description: "Children's ministry volunteers and helpers.",
    category: "youth",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-choir",
    name: "Shanah Worship (Choir)",
    description: "Worship team and choir — access the worship planner, setlists, and schedules.",
    category: "choir",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
  {
    id: "group-young-adults",
    name: "Young Adults Ministry",
    description: "Young adult fellowship and growth.",
    category: "youth",
    visibility: "public",
    requiresApproval: false,
    signupVisible: true,
    isSystem: true,
  },
];

export function getSignupMinistryGroups() {
  return CHURCH_MINISTRY_GROUPS.filter(
    (group) => group.signupVisible && !isStaffManagedMinistryGroup(group.id),
  );
}

/** Admin, ZNCF, Pastors, and Leaders — not on signup; ZNCF is admin-only to discover. */
export const STAFF_MANAGED_GROUP_IDS = new Set<string>([
  ADMIN_GROUP_ID,
  TEAM_ZNCF_GROUP_ID,
  PASTORS_GROUP_ID,
  LEADERS_GROUP_ID,
]);

export function isAdminManagedOnlyGroup(groupId: string) {
  return groupId === TEAM_ZNCF_GROUP_ID;
}

export function isStaffManagedMinistryGroup(groupId: string) {
  return STAFF_MANAGED_GROUP_IDS.has(groupId);
}

export function isSignupGroupOption(group: { id: string; name?: string; signupVisible?: boolean }) {
  if (isStaffManagedMinistryGroup(group.id)) {
    return false;
  }
  if (group.name && /\bzncf\b/i.test(group.name)) {
    return false;
  }
  return group.signupVisible !== false;
}

export function isPrivilegedMinistryGroup(groupId: string) {
  const group = CHURCH_MINISTRY_GROUPS.find((entry) => entry.id === groupId);
  return group?.requiresApproval ?? false;
}

export const GROUP_CALENDAR_EXCLUDED_IDS = new Set([
  ADMIN_GROUP_ID,
  TEAM_ZNCF_GROUP_ID,
  "group-leaders",
  "group-team-lead",
]);

export function groupHasEmbeddedCalendar(group: {
  id: string;
  name: string;
  category: ChurchGroupSeed["category"];
}) {
  if (GROUP_CALENDAR_EXCLUDED_IDS.has(group.id)) {
    return false;
  }
  if (CHURCH_MINISTRY_GROUPS.some((seed) => seed.id === group.id)) {
    return true;
  }
  return ["ministry", "choir", "youth", "small-group"].includes(group.category);
}

export function unavailabilityCalendarGroupForId(
  groupId: string,
): keyof typeof CALENDAR_GROUP_TABS | null {
  if (groupId === CALENDAR_GROUP_TABS.choir) return "choir";
  if (groupId === CALENDAR_GROUP_TABS.pastors) return "pastors";
  return null;
}

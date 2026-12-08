export const FINANCE_ROLES = ["director", "entry", "counter", "reviewer", "viewer"] as const;
export type FinanceRole = (typeof FINANCE_ROLES)[number];

export const FINANCE_ROLE_PERMISSION: Record<FinanceRole, string> = {
  director: "finance.director",
  entry: "finance.entry",
  counter: "finance.counter",
  reviewer: "finance.reviewer",
  viewer: "finance.viewer",
};

/** Explicit grant to manage Finance Team access. Not a workspace job role. */
export const FINANCE_ACCESS_ADMIN_PERMISSION = "finance.access_admin";

export const FINANCE_ACCESS_LEVELS = ["administrator", "officer", "counter"] as const;
export type FinanceAccessLevel = (typeof FINANCE_ACCESS_LEVELS)[number];

export const FINANCE_ACTIONS = [
  "read",
  "count_read",
  "record",
  "count",
  "submit_count",
  "verify",
  "approve",
  "reopen",
  "correct",
  "export",
  "statement",
  "acknowledge",
  "resend",
  "manage_funds",
  "manage_team",
  "covenant_read",
  "covenant_manage",
  "covenant_allocate",
  "covenant_message",
] as const;
export type FinanceAction = (typeof FINANCE_ACTIONS)[number];

const ROLE_ACTIONS: Record<FinanceRole, readonly FinanceAction[]> = {
  viewer: ["read", "covenant_read"],
  entry: ["read", "record", "covenant_read", "covenant_allocate"],
  counter: ["count", "submit_count", "count_read"],
  reviewer: ["read", "verify", "approve", "export", "statement", "resend", "covenant_read"],
  director: [
    "read",
    "record",
    "count",
    "submit_count",
    "verify",
    "approve",
    "reopen",
    "correct",
    "export",
    "statement",
    "acknowledge",
    "resend",
    "manage_funds",
    "covenant_read",
    "covenant_manage",
    "covenant_allocate",
    "covenant_message",
  ],
};

const CONFIDENTIAL_SECTIONS = new Set([
  "record",
  "pending",
  "activity",
  "reports",
  "reconcile",
  "reconciliation",
  "service-counts/reconciliation",
  "donors",
  "thanks",
  "statements",
  "settings",
  "categories",
  "covenant",
]);

export function isFinanceRole(value: string): value is FinanceRole {
  return (FINANCE_ROLES as readonly string[]).includes(value);
}

export function isFinanceAccessLevel(value: string): value is FinanceAccessLevel {
  return (FINANCE_ACCESS_LEVELS as readonly string[]).includes(value);
}

export function roleFromPermission(permission: string): FinanceRole | null {
  const entry = Object.entries(FINANCE_ROLE_PERMISSION).find(([, key]) => key === permission);
  return entry ? (entry[0] as FinanceRole) : null;
}

export function rolesForAccessLevel(level: FinanceAccessLevel): FinanceRole[] {
  if (level === "administrator") return ["director"];
  if (level === "officer") return ["reviewer", "entry"];
  return ["counter"];
}

export function financeAccessPresentation(roles: readonly FinanceRole[]) {
  if (roles.includes("director")) return { level: "administrator", label: "Finance Administrator" };
  if (roles.includes("reviewer") || roles.includes("entry")) return { level: "officer", label: "Finance Officer" };
  if (roles.includes("counter")) return { level: "counter", label: "Sunday Offering Counter" };
  if (roles.includes("viewer")) return { level: "viewer", label: "Read-only viewer" };
  if (roles.length) return { level: "custom", label: "Finance access" };
  return { level: "none", label: "No finance role" };
}

export function rolesAllow(roles: readonly FinanceRole[], action: FinanceAction): boolean {
  return roles.some((role) => ROLE_ACTIONS[role].includes(action));
}

export function allowsFinanceAction(input: {
  roles: readonly FinanceRole[];
  isAdmin: boolean;
  canManageAccess?: boolean;
  isSeniorPastor?: boolean;
  action: FinanceAction;
}): boolean {
  if (input.isSeniorPastor) {
    if (input.action === "manage_team") return true;
    return rolesAllow(["director"], input.action);
  }
  if (input.action === "manage_team") return Boolean(input.canManageAccess);
  if (input.action === "manage_funds") return input.roles.includes("director");
  if (input.action === "count_read") return rolesAllow(input.roles, "count_read") || rolesAllow(input.roles, "read");
  if (input.action === "read") return rolesAllow(input.roles, "read");
  return rolesAllow(input.roles, input.action);
}

export function canOpenFinanceWorkspace(input: {
  roles: readonly FinanceRole[];
  isAdmin?: boolean;
  canManageAccess?: boolean;
  isSeniorPastor?: boolean;
}) {
  const check = (action: FinanceAction) => allowsFinanceAction({
    roles: input.roles,
    isAdmin: Boolean(input.isAdmin),
    canManageAccess: input.canManageAccess,
    isSeniorPastor: input.isSeniorPastor,
    action,
  });
  return check("read") || check("count_read") || check("manage_team");
}

export function financeSectionAllowed(input: {
  roles: readonly FinanceRole[];
  canManageAccess?: boolean;
  isSeniorPastor?: boolean;
}, section: string) {
  const canRead = allowsFinanceAction({ roles: input.roles, isAdmin: false, canManageAccess: input.canManageAccess, isSeniorPastor: input.isSeniorPastor, action: "read" });
  const canCount = allowsFinanceAction({ roles: input.roles, isAdmin: false, canManageAccess: input.canManageAccess, isSeniorPastor: input.isSeniorPastor, action: "count_read" });
  const canManage = Boolean(input.canManageAccess) || Boolean(input.isSeniorPastor);
  if (section === "access") return canManage;
  if (section === "" || section === "more") return canRead || canCount || canManage;
  if (section === "count" || section === "sheets") return canRead || canCount;
  if (CONFIDENTIAL_SECTIONS.has(section)) return canRead;
  return false;
}

export function defaultFinanceSection(input: { roles: readonly FinanceRole[]; canManageAccess?: boolean; isSeniorPastor?: boolean }) {
  if (input.isSeniorPastor) return "";
  if (allowsFinanceAction({ roles: input.roles, isAdmin: false, canManageAccess: input.canManageAccess, isSeniorPastor: input.isSeniorPastor, action: "read" })) return "";
  if (allowsFinanceAction({ roles: input.roles, isAdmin: false, canManageAccess: input.canManageAccess, action: "count_read" })) return "sheets";
  if (input.canManageAccess) return "access";
  return "";
}

/** The person who counted cannot approve their own count. */
export function canIndependentlyApprove(actorId: string, countedByUserId: string | null | undefined): boolean {
  return Boolean(countedByUserId) && actorId !== countedByUserId;
}

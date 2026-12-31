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
  "reconcile_view",
  "reconcile_preview",
  "reconcile_approve",
  "reconcile_export",
  "reconcile_history",
] as const;
export type FinanceAction = (typeof FINANCE_ACTIONS)[number];

export const FINANCE_RECONCILE_ACTIONS = [
  "reconcile_view",
  "reconcile_preview",
  "reconcile_approve",
  "reconcile_export",
  "reconcile_history",
] as const;
export type FinanceReconcileAction = (typeof FINANCE_RECONCILE_ACTIONS)[number];

export const FINANCE_RECONCILE_PERMISSION: Record<FinanceReconcileAction, string> = {
  reconcile_view: "finance.reconcile_view",
  reconcile_preview: "finance.reconcile_preview",
  reconcile_approve: "finance.reconcile_approve",
  reconcile_export: "finance.reconcile_export",
  reconcile_history: "finance.reconcile_history",
};

export function financeReconcileDenyPermission(action: FinanceReconcileAction) {
  return `finance.deny.${action}`;
}

export function financeReconcilePermissionKeys() {
  return FINANCE_RECONCILE_ACTIONS.flatMap((action) => [FINANCE_RECONCILE_PERMISSION[action], financeReconcileDenyPermission(action)]);
}

export function isFinanceReconcileAction(action: FinanceAction): action is FinanceReconcileAction {
  return (FINANCE_RECONCILE_ACTIONS as readonly string[]).includes(action);
}

export function defaultReconcileActions(roles: readonly FinanceRole[]): FinanceReconcileAction[] {
  if (roles.includes("director")) return [...FINANCE_RECONCILE_ACTIONS];
  if (roles.includes("reviewer") || roles.includes("entry")) {
    return FINANCE_RECONCILE_ACTIONS.filter((action) => action !== "reconcile_approve");
  }
  return [];
}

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
  reconcileGrants?: readonly string[];
  reconcileDenies?: readonly string[];
  action: FinanceAction;
}): boolean {
  if (isFinanceReconcileAction(input.action)) {
    if (input.isSeniorPastor) return true;
    const grant = FINANCE_RECONCILE_PERMISSION[input.action];
    const deny = financeReconcileDenyPermission(input.action);
    if ((input.reconcileDenies ?? []).includes(deny)) return false;
    if ((input.reconcileGrants ?? []).includes(grant)) return true;
    if (input.roles.includes("director")) return true;
    if ((input.roles.includes("reviewer") || input.roles.includes("entry")) && input.action !== "reconcile_approve") return true;
    return false;
  }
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
  reconcileGrants?: readonly string[];
  reconcileDenies?: readonly string[];
}) {
  const check = (action: FinanceAction) => allowsFinanceAction({
    roles: input.roles,
    isAdmin: Boolean(input.isAdmin),
    canManageAccess: input.canManageAccess,
    isSeniorPastor: input.isSeniorPastor,
    reconcileGrants: input.reconcileGrants,
    reconcileDenies: input.reconcileDenies,
    action,
  });
  return check("read") || check("count_read") || check("manage_team") || check("reconcile_view");
}

export function financeSectionAllowed(input: {
  roles: readonly FinanceRole[];
  canManageAccess?: boolean;
  isSeniorPastor?: boolean;
  reconcileGrants?: readonly string[];
  reconcileDenies?: readonly string[];
}, section: string) {
  const check = (action: FinanceAction) => allowsFinanceAction({
    roles: input.roles,
    isAdmin: false,
    canManageAccess: input.canManageAccess,
    isSeniorPastor: input.isSeniorPastor,
    reconcileGrants: input.reconcileGrants,
    reconcileDenies: input.reconcileDenies,
    action,
  });
  const canRead = check("read");
  const canCount = check("count_read");
  const canManage = Boolean(input.canManageAccess) || Boolean(input.isSeniorPastor);
  if (section === "reconciliation" || section === "reconcile" || section === "payouts" || section === "giving-reconciliation") return check("reconcile_view");
  if (section === "access") return canManage;
  if (section === "" || section === "more") return canRead || canCount || canManage || check("reconcile_view");
  if (section === "count" || section === "sheets") return canRead || canCount;
  if (CONFIDENTIAL_SECTIONS.has(section)) return canRead;
  return false;
}

export function defaultFinanceSection(input: { roles: readonly FinanceRole[]; canManageAccess?: boolean; isSeniorPastor?: boolean; reconcileGrants?: readonly string[]; reconcileDenies?: readonly string[] }) {
  if (input.isSeniorPastor) return "";
  if (allowsFinanceAction({ roles: input.roles, isAdmin: false, canManageAccess: input.canManageAccess, isSeniorPastor: input.isSeniorPastor, reconcileGrants: input.reconcileGrants, reconcileDenies: input.reconcileDenies, action: "read" })) return "";
  if (allowsFinanceAction({ roles: input.roles, isAdmin: false, canManageAccess: input.canManageAccess, reconcileGrants: input.reconcileGrants, reconcileDenies: input.reconcileDenies, action: "count_read" })) return "sheets";
  if (input.canManageAccess) return "access";
  if (allowsFinanceAction({ roles: input.roles, isAdmin: false, canManageAccess: input.canManageAccess, reconcileGrants: input.reconcileGrants, reconcileDenies: input.reconcileDenies, action: "reconcile_view" })) return "reconciliation";
  return "";
}

/** The person who counted cannot approve their own count. */
export function canIndependentlyApprove(actorId: string, countedByUserId: string | null | undefined): boolean {
  return Boolean(countedByUserId) && actorId !== countedByUserId;
}

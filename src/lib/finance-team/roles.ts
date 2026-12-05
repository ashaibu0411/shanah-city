export const FINANCE_ROLES = ["director", "entry", "counter", "reviewer", "viewer"] as const;
export type FinanceRole = (typeof FINANCE_ROLES)[number];

export const FINANCE_ROLE_PERMISSION: Record<FinanceRole, string> = {
  director: "finance.director",
  entry: "finance.entry",
  counter: "finance.counter",
  reviewer: "finance.reviewer",
  viewer: "finance.viewer",
};

export const FINANCE_ACTIONS = [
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
  "manage_team",
] as const;
export type FinanceAction = (typeof FINANCE_ACTIONS)[number];

const ROLE_ACTIONS: Record<FinanceRole, readonly FinanceAction[]> = {
  viewer: ["read"],
  entry: ["read", "record"],
  counter: ["read", "count", "submit_count"],
  reviewer: ["read", "verify", "approve", "export", "statement", "resend"],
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
    "manage_team",
  ],
};

export function isFinanceRole(value: string): value is FinanceRole {
  return (FINANCE_ROLES as readonly string[]).includes(value);
}

export function roleFromPermission(permission: string): FinanceRole | null {
  const entry = Object.entries(FINANCE_ROLE_PERMISSION).find(([, key]) => key === permission);
  return entry ? (entry[0] as FinanceRole) : null;
}

export function rolesAllow(roles: readonly FinanceRole[], action: FinanceAction): boolean {
  return roles.some((role) => ROLE_ACTIONS[role].includes(action));
}

export function allowsFinanceAction(input: {
  roles: readonly FinanceRole[];
  isAdmin: boolean;
  action: FinanceAction;
}): boolean {
  if (input.action === "manage_team") return input.isAdmin || input.roles.includes("director");
  if (input.action === "read") return input.isAdmin || input.roles.length > 0;
  return rolesAllow(input.roles, input.action);
}

/** The person who counted cannot approve their own count. */
export function canIndependentlyApprove(actorId: string, countedByUserId: string | null | undefined): boolean {
  return Boolean(countedByUserId) && actorId !== countedByUserId;
}

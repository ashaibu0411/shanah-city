import { prisma } from "@/lib/db";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import type { PublicMember } from "@/lib/auth-types";
import {
  allowsFinanceAction,
  FINANCE_ROLE_PERMISSION,
  roleFromPermission,
  type FinanceAction,
  type FinanceRole,
} from "@/lib/finance-team/roles";

export class FinanceAuthError extends Error {
  constructor() {
    super("Finance permission required.");
  }
}

export type FinanceActor = {
  user: PublicMember;
  isAdmin: boolean;
  roles: FinanceRole[];
};

export async function getFinanceActor(user: PublicMember | null): Promise<FinanceActor | null> {
  if (!user) return null;
  const [isAdmin, grants] = await Promise.all([
    canManageAsAdmin(user),
    prisma.delegatedPermission.findMany({
      where: { userId: user.id, permission: { in: Object.values(FINANCE_ROLE_PERMISSION) } },
      select: { permission: true },
    }),
  ]);
  const roles = grants
    .map((grant) => roleFromPermission(grant.permission))
    .filter((role): role is FinanceRole => Boolean(role));
  return { user, isAdmin, roles };
}

export function actorAllows(actor: FinanceActor, action: FinanceAction) {
  return allowsFinanceAction({ roles: actor.roles, isAdmin: actor.isAdmin, action });
}

export function assertFinanceAction(actor: FinanceActor, action: FinanceAction) {
  if (!actorAllows(actor, action)) throw new FinanceAuthError();
}

export async function userCanOpenFinanceWorkspace(user: PublicMember | null) {
  const actor = await getFinanceActor(user);
  return Boolean(actor && actorAllows(actor, "read"));
}

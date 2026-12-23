import { prisma } from "@/lib/db";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { useDatabase } from "@/lib/use-database";
import type { PublicMember } from "@/lib/auth-types";
import { isSeniorPastor } from "@/lib/marriage-counselor-assignment-authority";
import {
  allowsFinanceAction,
  canOpenFinanceWorkspace,
  FINANCE_ACCESS_ADMIN_PERMISSION,
  FINANCE_RECONCILE_PERMISSION,
  FINANCE_ROLE_PERMISSION,
  financeReconcileDenyPermission,
  financeReconcilePermissionKeys,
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
  isSeniorPastor: boolean;
  canManageAccess: boolean;
  roles: FinanceRole[];
  reconcileGrants: string[];
  reconcileDenies: string[];
};

export async function getFinanceActor(user: PublicMember | null): Promise<FinanceActor | null> {
  if (!user) return null;
  const [isAdmin, senior, grants] = await Promise.all([
    canManageAsAdmin(user),
    isSeniorPastor(user).catch(() => false),
    (useDatabase() || (process.env.ASK_SHEPHERD_ISOLATED_QA === "1" && process.env.MARRIAGE_E2E_ISOLATED === "1" && process.env.NODE_ENV !== "production" && process.env.VERCEL_ENV !== "production" && !process.env.DATABASE_URL?.trim()))
      ? prisma.delegatedPermission.findMany({
          where: {
            userId: user.id,
            active: true,
            permission: { in: [...Object.values(FINANCE_ROLE_PERMISSION), FINANCE_ACCESS_ADMIN_PERMISSION, ...financeReconcilePermissionKeys()] },
          },
          select: { permission: true },
        })
      : Promise.resolve([]),
  ]);
  const roles = grants
    .map((grant) => roleFromPermission(grant.permission))
    .filter((role): role is FinanceRole => Boolean(role));
  const canManageAccess = senior || grants.some((grant) => grant.permission === FINANCE_ACCESS_ADMIN_PERMISSION);
  const reconcileGrants = Object.values(FINANCE_RECONCILE_PERMISSION).filter((permission) => grants.some((grant) => grant.permission === permission));
  const reconcileDenies = (Object.keys(FINANCE_RECONCILE_PERMISSION) as Array<keyof typeof FINANCE_RECONCILE_PERMISSION>)
    .map((action) => financeReconcileDenyPermission(action))
    .filter((permission) => grants.some((grant) => grant.permission === permission));
  return { user, isAdmin, isSeniorPastor: senior, canManageAccess, roles, reconcileGrants, reconcileDenies };
}

export function actorAllows(actor: FinanceActor, action: FinanceAction) {
  return allowsFinanceAction({
    roles: actor.roles,
    isAdmin: actor.isAdmin,
    canManageAccess: actor.canManageAccess,
    isSeniorPastor: actor.isSeniorPastor,
    reconcileGrants: actor.reconcileGrants,
    reconcileDenies: actor.reconcileDenies,
    action,
  });
}

export function assertFinanceAction(actor: FinanceActor, action: FinanceAction) {
  if (!actorAllows(actor, action)) throw new FinanceAuthError();
}

export function assertAnyFinanceAction(actor: FinanceActor, actions: readonly FinanceAction[]) {
  if (!actions.some((action) => actorAllows(actor, action))) throw new FinanceAuthError();
}

export async function userCanOpenFinanceWorkspace(user: PublicMember | null) {
  const actor = await getFinanceActor(user);
  return Boolean(actor && canOpenFinanceWorkspace(actor));
}

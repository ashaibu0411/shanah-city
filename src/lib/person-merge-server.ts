import { prisma } from "@/lib/db";
import { reassignUserReferences } from "@/lib/person-merge-reassign";

export type MergeAccountsInput = {
  survivorUserId: string;
  absorbUserId: string;
  actorUserId: string;
  dryRun?: boolean;
};

export type MergeAccountsPreview = {
  ok: true;
  dryRun: boolean;
  survivor: { id: string; name: string; email: string };
  absorb: { id: string; name: string; email: string };
  updatedTables: string[];
  blockedReason?: string;
};

export async function mergeMemberAccounts(input: MergeAccountsInput): Promise<MergeAccountsPreview> {
  if (input.survivorUserId === input.absorbUserId) {
    throw new Error("Cannot merge an account with itself.");
  }

  const [survivor, absorb] = await Promise.all([
    prisma.user.findUnique({ where: { id: input.survivorUserId } }),
    prisma.user.findUnique({ where: { id: input.absorbUserId } }),
  ]);

  if (!survivor || !absorb) {
    throw new Error("Both member accounts must exist.");
  }

  if (survivor.stripeCustomerId && absorb.stripeCustomerId) {
    return {
      ok: true,
      dryRun: Boolean(input.dryRun),
      survivor: { id: survivor.id, name: survivor.name, email: survivor.email },
      absorb: { id: absorb.id, name: absorb.name, email: absorb.email },
      updatedTables: [],
      blockedReason:
        "Both accounts have Stripe customer records. Finance must reconcile before merging.",
    };
  }

  if (input.dryRun) {
    const familyCount = await prisma.familyMember.count({ where: { userId: input.absorbUserId } });
    const activityCount = await prisma.activityLog.count({ where: { userId: input.absorbUserId } });
    const givingCount = await prisma.givingRecord.count({ where: { userId: input.absorbUserId } });
    return {
      ok: true,
      dryRun: true,
      survivor: { id: survivor.id, name: survivor.name, email: survivor.email },
      absorb: { id: absorb.id, name: absorb.name, email: absorb.email },
      updatedTables: [
        `familyMember:${familyCount}`,
        `activityLog:${activityCount}`,
        `givingRecord:${givingCount}`,
      ],
    };
  }

  const summary = await prisma.$transaction(async (tx) => {
    const { updatedTables } = await reassignUserReferences(
      tx,
      input.absorbUserId,
      input.survivorUserId,
    );

    const mergedRole =
      survivor.role === "admin" || absorb.role === "admin"
        ? "admin"
        : survivor.role || absorb.role;

    const mergedStripeCustomerId = survivor.stripeCustomerId ?? absorb.stripeCustomerId ?? null;

    await tx.user.update({
      where: { id: input.survivorUserId },
      data: {
        role: mergedRole,
        stripeCustomerId: mergedStripeCustomerId,
        phone: survivor.phone ?? absorb.phone,
        displayName: survivor.displayName ?? absorb.displayName,
        updatedAt: new Date(),
      },
    });

    await tx.userMergeAudit.create({
      data: {
        id: `merge-${Date.now()}-${input.absorbUserId.slice(-6)}`,
        survivorUserId: input.survivorUserId,
        mergedUserId: input.absorbUserId,
        actorUserId: input.actorUserId,
        mergedEmail: absorb.email,
        mergedName: absorb.name,
        summary: { updatedTables },
      },
    });

    await tx.user.delete({ where: { id: input.absorbUserId } });

    return updatedTables;
  });

  return {
    ok: true,
    dryRun: false,
    survivor: { id: survivor.id, name: survivor.name, email: survivor.email },
    absorb: { id: absorb.id, name: absorb.name, email: absorb.email },
    updatedTables: summary,
  };
}
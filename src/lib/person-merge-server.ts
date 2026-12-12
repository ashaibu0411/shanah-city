import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { phonesMatch, preferredPhone } from "@/lib/person-name-normalize";
import { reassignUserReferences } from "@/lib/person-merge-reassign";

export type MergeAccountsInput = {
  survivorUserId: string;
  absorbUserId: string;
  actorUserId: string;
  sessionToken?: string | null;
  dryRun?: boolean;
};

export type MergeImpactLine = { label: string; detail: string };

export type MergeAccountsPreview = {
  ok: true;
  dryRun: boolean;
  survivor: { id: string; name: string; email: string };
  absorb: { id: string; name: string; email: string };
  survivingLogin: string;
  removedLogin: string;
  signedInAbsorbed: boolean;
  lines: MergeImpactLine[];
  updatedTables: string[];
  blockedReason?: string;
};

function accountRef(user: { id: string; name: string; email: string }) {
  return { id: user.id, name: user.name, email: user.email };
}

export function describeMergeFailure(error: unknown): string {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return "The merge stopped and no account was changed. Two records would have occupied the same unique place.";
    }
    if (error.code === "P2003") {
      return "The merge stopped and no account was changed. A related record still has to move before the duplicate login can be removed.";
    }
    return "The merge stopped and no account was changed. The database rejected the update.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "The merge stopped and no account was changed.";
}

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

  const signedInAbsorbed = input.actorUserId === absorb.id;
  const lines = await describeImpact(survivor, absorb, signedInAbsorbed);

  if (survivor.stripeCustomerId && absorb.stripeCustomerId) {
    return {
      ok: true,
      dryRun: Boolean(input.dryRun),
      survivor: accountRef(survivor),
      absorb: accountRef(absorb),
      survivingLogin: survivor.email,
      removedLogin: absorb.email,
      signedInAbsorbed,
      lines,
      updatedTables: [],
      blockedReason:
        "Both accounts have separate Stripe customers. Finance must reconcile those customers before merging so a contribution is not copied.",
    };
  }

  if (input.dryRun) {
    return {
      ok: true,
      dryRun: true,
      survivor: accountRef(survivor),
      absorb: accountRef(absorb),
      survivingLogin: survivor.email,
      removedLogin: absorb.email,
      signedInAbsorbed,
      lines,
      updatedTables: lines.map((line) => `${line.label}: ${line.detail}`),
    };
  }

  const summary = await prisma.$transaction(async (tx) => {
    const { updatedTables } = await reassignUserReferences(
      tx,
      input.absorbUserId,
      input.survivorUserId,
      { absorbEmail: absorb.email, survivorEmail: survivor.email },
    );

    if (input.sessionToken) {
      const current = await tx.session.findUnique({ where: { token: input.sessionToken } });
      if (current?.userId === input.absorbUserId) {
        await tx.session.update({
          where: { token: input.sessionToken },
          data: { userId: input.survivorUserId },
        });
      }
    }
    await tx.session.deleteMany({ where: { userId: input.absorbUserId } });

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
        phone: preferredPhone(survivor.phone, absorb.phone),
        displayName: survivor.displayName ?? absorb.displayName,
        updatedAt: new Date(),
      },
    });

    await tx.userMergeAudit.create({
      data: {
        id: `merge-${Date.now()}-${input.absorbUserId.slice(-6)}`,
        survivorUserId: input.survivorUserId,
        mergedUserId: input.absorbUserId,
        actorUserId: input.actorUserId === absorb.id ? survivor.id : input.actorUserId,
        mergedEmail: absorb.email,
        mergedName: absorb.name,
        summary: { updatedTables },
      },
    });

    await tx.user.delete({ where: { id: input.absorbUserId } });

    return updatedTables;
  }, { timeout: 20000, maxWait: 5000 });

  return {
    ok: true,
    dryRun: false,
    survivor: accountRef(survivor),
    absorb: accountRef(absorb),
    survivingLogin: survivor.email,
    removedLogin: absorb.email,
    signedInAbsorbed,
    lines,
    updatedTables: summary,
  };
}

async function describeImpact(
  survivor: { id: string; name: string; email: string; phone: string | null },
  absorb: { id: string; name: string; email: string; phone: string | null },
  signedInAbsorbed: boolean,
): Promise<MergeImpactLine[]> {
  const [
    giving,
    covenant,
    attendance,
    family,
    birthday,
    roles,
    sessions,
    inbox,
    groups,
  ] = await Promise.all([
    prisma.givingRecord.count({ where: { userId: absorb.id } }),
    prisma.covenantPartnership.count({ where: { userId: absorb.id } }),
    prisma.serviceAttendance.count({ where: { userId: absorb.id } }),
    prisma.familyMember.count({ where: { userId: absorb.id } }),
    prisma.memberBirthday.findUnique({ where: { userId: absorb.id } }),
    prisma.pastoralRoleSlot.findMany({ where: { userId: absorb.id }, select: { role: true } }),
    prisma.session.count({ where: { userId: absorb.id } }),
    prisma.pushInboxItem.count({ where: { userId: absorb.id } }),
    prisma.group.findMany({ select: { id: true, memberIds: true, adminIds: true, assistantAdminIds: true } }),
  ]);
  const ministry = groups.filter((group) => {
    const ids = [group.memberIds, group.adminIds, group.assistantAdminIds].flatMap((value) =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [],
    );
    return ids.includes(absorb.id);
  }).length;
  const survivorBirthday = await prisma.memberBirthday.findUnique({ where: { userId: survivor.id } });
  const lines: MergeImpactLine[] = [
    { label: "Login that remains", detail: `${survivor.name} · ${survivor.email}` },
    { label: "Login that is removed", detail: `${absorb.name} · ${absorb.email}` },
    {
      label: "Phone",
      detail: phonesMatch(survivor.phone, absorb.phone)
        ? "Both numbers match once the US country code is ignored."
        : "The surviving account keeps its saved phone number.",
    },
    { label: "Giving", detail: `${giving} contribution record${giving === 1 ? "" : "s"} move. None are copied.` },
    { label: "Covenant Partners", detail: `${covenant} partnership${covenant === 1 ? "" : "s"} move.` },
    { label: "Attendance", detail: `${attendance} check-in${attendance === 1 ? "" : "s"} move. A duplicate service check-in is kept once.` },
    { label: "Family", detail: `${family} family record${family === 1 ? "" : "s"} move.` },
    { label: "Ministry", detail: `${ministry} group membership${ministry === 1 ? "" : "s"} move without adding a second seat.` },
    {
      label: "Birthday",
      detail: birthday
        ? survivorBirthday
          ? "The surviving birthday is kept. The duplicate birthday is not copied over it."
          : "The birthday record moves to the surviving login."
        : "No birthday record is on the account being removed.",
    },
    {
      label: "Pastoral access",
      detail: roles.length
        ? `Roles move with the surviving login: ${roles.map((role) => role.role).join(", ")}.`
        : "No pastoral role is on the account being removed.",
    },
    { label: "Notifications", detail: `${inbox} inbox item${inbox === 1 ? "" : "s"} are consolidated. Shared items stay once.` },
    {
      label: "This sign-in",
      detail: signedInAbsorbed
        ? "You are signed in on the account being removed. This session will continue on the surviving login."
        : `${sessions} other session${sessions === 1 ? "" : "s"} on the removed login will end.`,
    },
  ];
  return lines;
}
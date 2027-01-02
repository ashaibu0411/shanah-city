import type { Prisma } from "@prisma/client";
import type { ContributionDraft } from "./entry";
import { memberReceiptIdentity } from "./entry";
import { emailGiftHasDuplicate, EmailConfirmationError } from "./giving-email-confirmation";
import { nearbyNoticeDays } from "./giving-email-matching";
import type { PaymentNotice } from "./giving-email";
import { centsFromLegacyFloat, dollarsFromCents } from "./money";

/** Must run inside the authorized caller's serializable database transaction. No
 * network or messaging side effects are permitted before this function commits. */
export async function commitConfirmedEmailGift(tx: Prisma.TransactionClient, {
  receipt, draft, fundKey, actorId, actorName, contributionId, recordId, allocationId, auditId, now,
}: {
  receipt: PaymentNotice; draft: ContributionDraft; fundKey: string; actorId: string; actorName: string;
  contributionId: string; recordId: string; allocationId: string; auditId: string; now: Date;
}) {
  const days = [...new Set([...nearbyNoticeDays(receipt.noticeDate), ...nearbyNoticeDays(draft.givenOn)])];
  const method = { in: ["zelle", "cashapp", "cash app", "cash_app", "cash-app"], mode: "insensitive" as const };
  // Recheck immediately before writing, across dates and both ledgers.
  const [existing, legacy] = await Promise.all([
    tx.financeContribution.findMany({
      where: { OR: [{ idempotencyKey: draft.idempotencyKey }, { method, OR: [{ reference: { contains: receipt.reference, mode: "insensitive" } }, { givenOn: { in: days }, amountCents: draft.amountCents }] }] },
      select: { idempotencyKey: true, method: true, reference: true, amountCents: true, givenOn: true, donorName: true, userId: true },
      take: 5001,
    }),
    tx.givingRecord.findMany({
      where: { method, givenOn: { in: days }, OR: [{ amountCents: draft.amountCents }, { amount: dollarsFromCents(draft.amountCents) }] },
      select: { method: true, amount: true, amountCents: true, givenOn: true, donorName: true, userId: true },
      take: 5001,
    }),
  ]);
  if (existing.length > 5000 || legacy.length > 5000 || existing.some(row => row.idempotencyKey === draft.idempotencyKey) ||
      emailGiftHasDuplicate(receipt, draft, [...existing, ...legacy.map(row => ({ ...row, amountCents: row.amountCents ?? centsFromLegacyFloat(row.amount), reference: null }))])) {
    throw new EmailConfirmationError("An existing or possible duplicate payment was found. Review Finance Activity.", 409);
  }
  let donorName = draft.donorName, donorEmail = draft.donorEmail ?? null, donorPhone = draft.donorPhone ?? null;
  const userId = draft.donorKind === "member" ? draft.userId ?? null : null;
  if (userId) {
    const member = await tx.user.findUnique({ where: { id: userId }, select: { name: true, displayName: true, email: true, phone: true } });
    if (!member || member.name.trim() !== draft.donorName.trim()) throw new EmailConfirmationError("The member changed. Rescan Outlook.", 409);
    const identity = memberReceiptIdentity(member);
    if ("error" in identity) throw new EmailConfirmationError(identity.error ?? "Invalid member identity.");
    ({ donorName, donorEmail, donorPhone } = identity);
    // Reported payments have their own existing verification workflow. Do not create a second gift.
    const pendingIntent = await tx.givingHubOffPlatformIntent.findFirst({ where: { userId, status: "pending_finance", methodKey: { in: ["zelle", "cashapp", "cash app", "cash_app", "cash-app"], mode: "insensitive" }, amount: dollarsFromCents(draft.amountCents) }, select: { id: true } });
    if (pendingIntent) throw new EmailConfirmationError("A member-reported payment may match this receipt. Verify it through the existing Finance workflow.", 409);
  } else if (donorEmail && await tx.user.findFirst({ where: { email: { equals: donorEmail, mode: "insensitive" } }, select: { id: true } })) {
    throw new EmailConfirmationError("This giver has an app account. Match the member instead.", 409);
  }
  await tx.givingRecord.create({ data: {
    id: recordId, userId, donorName, donorEmail: donorEmail?.trim().toLowerCase() || null,
    amount: dollarsFromCents(draft.amountCents), amountCents: draft.amountCents, fund: fundKey,
    method: draft.method, givenOn: draft.givenOn, notes: draft.notes, source: "manual",
    recordedBy: actorId, recordedByName: actorName, createdAt: now, updatedAt: now,
  } });
  const contribution = await tx.financeContribution.create({ data: {
    id: contributionId, idempotencyKey: draft.idempotencyKey, donorKind: draft.donorKind, userId,
    donorName, donorEmail, donorPhone, amountCents: draft.amountCents, method: draft.method,
    reference: receipt.reference, givenOn: draft.givenOn, status: "verified", source: "manual",
    acknowledgmentPreference: draft.acknowledgmentPreference, notes: draft.notes,
    recordedBy: actorId, recordedByName: actorName,
    allocations: { create: { id: allocationId, fundKey, amountCents: draft.amountCents, givingRecordId: recordId } },
  } });
  await tx.financeAuditEvent.create({ data: {
    id: auditId, actorId: actorId, actorName: actorName, action: "record",
    entityType: "contribution", entityId: contribution.id, summary: "Finance confirmed an Outlook payment notice",
    after: { status: "verified", amountCents: draft.amountCents, method: draft.method, reference: receipt.reference },
  } });
  return contribution;
}

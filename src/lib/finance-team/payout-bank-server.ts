import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertFinanceAction, type FinanceActor } from "@/lib/finance-team/access-server";
import { centsFromLegacyFloat } from "@/lib/finance-team/money";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import {
  contributionStage,
  donationAlreadyAllocated,
  knownImport,
  matchAllocation,
  parseAnedotPayoutCsv,
  parseBankCsv,
  parseDonationLinkCsv,
  PAYOUT_BANK_NOTE,
  reconciliationReportRows,
  summarizePayoutDashboard,
  type ParsedDeposit,
  type ParsedPayout,
  type PayoutStatus,
} from "@/lib/finance-team/payout-bank";

export class PayoutBankError extends Error {}

function assertWritesAllowed() {
  if (financePreviewWritesBlocked()) throw new PayoutBankError("Preview deployments cannot change finance records.");
}

function id(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function audit(actor: FinanceActor, action: string, entityType: string, entityId: string, summary: string, after?: unknown) {
  await prisma.financeAuditEvent.create({
    data: {
      id: id("faudit"),
      actorId: actor.user.id,
      actorName: actor.user.name,
      action,
      entityType,
      entityId,
      summary,
      after: after === undefined ? undefined : (after as Prisma.InputJsonValue),
    },
  });
}

function payoutIdentity(row: { processor: string; payoutKey: string; payoutType: string }) {
  return `${row.processor}:${row.payoutKey}:${row.payoutType}`;
}

export async function previewPayoutImport(actor: FinanceActor, csv: string, processor: "anedot" | "stripe") {
  assertFinanceAction(actor, "reconcile_preview");
  const parsed = parseAnedotPayoutCsv(csv, processor);
  const existing = await prisma.processorPayout.findMany({
    where: { processor },
    select: { processor: true, payoutKey: true, payoutType: true },
  });
  const plan = knownImport(parsed, new Set(existing.map(payoutIdentity)), payoutIdentity);
  return { plan, createsGifts: false };
}

export async function approvePayoutImport(actor: FinanceActor, csv: string, processor: "anedot" | "stripe") {
  assertFinanceAction(actor, "reconcile_approve");
  assertWritesAllowed();
  const preview = await previewPayoutImport(actor, csv, processor);
  const created: ParsedPayout[] = [];
  for (const row of preview.plan.accepted) {
    try {
      await prisma.processorPayout.create({
        data: {
          id: id("payout"),
          processor: row.processor,
          payoutKey: row.payoutKey,
          transferId: row.transferId,
          payoutDate: row.payoutDate,
          bankLabel: row.bankLabel,
          status: row.status,
          payoutType: row.payoutType,
          direction: row.direction,
          amountCents: row.amountCents,
          source: processor === "stripe" ? "stripe_csv" : "anedot_csv",
          importedBy: actor.user.id,
        },
      });
      created.push(row);
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    }
  }
  if (created.length) {
    await audit(actor, "import", "processor_payout", created[0].payoutKey, `Imported ${created.length} ${processor} payout${created.length === 1 ? "" : "s"}.`, {
      payouts: created.map((row) => row.payoutKey),
    });
  }
  return { imported: created.length, duplicates: preview.plan.duplicates.length, invalid: preview.plan.invalid, createsGifts: false };
}

export async function previewDonationLinks(actor: FinanceActor, csv: string, processor: "anedot" | "stripe") {
  assertFinanceAction(actor, "reconcile_preview");
  const parsed = parseDonationLinkCsv(csv);
  const payouts = await prisma.processorPayout.findMany({
    where: { processor, payoutKey: { in: parsed.accepted.map((line) => line.payoutKey) } },
    select: { id: true, payoutKey: true, payoutType: true, status: true },
  });
  const gifts = parsed.accepted.length
    ? await prisma.givingRecord.findMany({
      where: {
        OR: [
          { anedotDonationId: { in: parsed.accepted.map((line) => line.donationId) } },
          { stripeSessionId: { in: parsed.accepted.map((line) => line.donationId) } },
          { id: { in: parsed.accepted.map((line) => line.donationId) } },
        ],
      },
      select: { id: true, anedotDonationId: true, stripeSessionId: true },
    })
    : [];
  const lines = parsed.accepted.length
    ? await prisma.processorPayoutLine.findMany({
      where: { donationId: { in: parsed.accepted.map((line) => line.donationId) } },
      select: { donationId: true, payout: { select: { status: true } } },
    })
    : [];
  const active = new Set(lines.filter((line) => line.payout.status !== "rejected" && line.payout.status !== "returned").map((line) => line.donationId));
  const duplicateAllocations = donationAlreadyAllocated(active, parsed.accepted);
  const matched = [];
  const unknown = [];
  const missingPayout = [];
  for (const line of parsed.accepted) {
    if (duplicateAllocations.some((row) => row.donationId === line.donationId && row.payoutKey === line.payoutKey)) continue;
    const payout = payouts.find((row) => row.payoutKey === line.payoutKey);
    const gift = gifts.find((row) => row.anedotDonationId === line.donationId || row.stripeSessionId === line.donationId || row.id === line.donationId);
    if (!payout) missingPayout.push(line);
    else if (!gift) unknown.push(line);
    else matched.push({ ...line, givingRecordId: gift.id, payoutId: payout.id });
  }
  return { matched, unknown, missingPayout, duplicateAllocations, invalid: parsed.invalid, createsGifts: false };
}

export async function approveDonationLinks(actor: FinanceActor, csv: string, processor: "anedot" | "stripe") {
  assertFinanceAction(actor, "reconcile_approve");
  assertWritesAllowed();
  const preview = await previewDonationLinks(actor, csv, processor);
  let linked = 0;
  for (const line of preview.matched) {
    try {
      await prisma.processorPayoutLine.create({
        data: {
          id: id("pline"),
          payoutId: line.payoutId,
          givingRecordId: line.givingRecordId,
          donationId: line.donationId,
          grossCents: line.grossCents,
          donorFeeCents: line.donorFeeCents,
          processorFeeCents: line.processorFeeCents,
          refundCents: line.refundCents,
          adjustmentCents: line.adjustmentCents,
          netCents: line.netCents,
        },
      });
      linked += 1;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    }
  }
  if (linked) {
    await audit(actor, "allocate", "processor_payout", preview.matched[0].payoutId, `Linked ${linked} existing contribution${linked === 1 ? "" : "s"} to a payout.`, {
      donationIds: preview.matched.slice(0, linked).map((line) => line.donationId),
    });
  }
  return {
    linked,
    unknown: preview.unknown.length,
    missingPayout: preview.missingPayout.length,
    duplicates: preview.duplicateAllocations.length,
    createsGifts: false,
  };
}

export async function previewBankImport(actor: FinanceActor, csv: string) {
  assertFinanceAction(actor, "reconcile_preview");
  const parsed = parseBankCsv(csv);
  const existing = parsed.accepted.length === 0 ? [] : await prisma.bankDeposit.findMany({
    where: { OR: parsed.accepted.map((row) => ({ depositDate: row.depositDate, amountCents: row.amountCents, reference: row.reference })) },
    select: { depositDate: true, amountCents: true, reference: true },
  });
  const keys = new Set(existing.map((row) => `${row.depositDate}:${row.amountCents}:${row.reference}`));
  return { plan: knownImport(parsed, keys, (row) => `${row.depositDate}:${row.amountCents}:${row.reference}`), createsGifts: false };
}

export async function approveBankImport(actor: FinanceActor, csv: string, evidenceNote: string) {
  assertFinanceAction(actor, "reconcile_approve");
  assertWritesAllowed();
  const note = evidenceNote.trim();
  if (note.length < 8) throw new PayoutBankError("Add a short note describing where the bank file was verified.");
  const preview = await previewBankImport(actor, csv);
  return storeDeposits(actor, preview.plan.accepted, note, preview.plan.duplicates.length, preview.plan.invalid);
}

export async function recordBankDeposit(actor: FinanceActor, input: ParsedDeposit & { evidenceNote: string }) {
  assertFinanceAction(actor, "reconcile_approve");
  assertWritesAllowed();
  const note = input.evidenceNote.trim();
  if (note.length < 8) throw new PayoutBankError("Add a short note describing how the deposit was verified.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.depositDate) || !input.reference.trim() || !Number.isInteger(input.amountCents) || input.amountCents === 0) {
    throw new PayoutBankError("A deposit needs a date, reference, and nonzero amount.");
  }
  const existing = await prisma.bankDeposit.findFirst({
    where: { depositDate: input.depositDate, amountCents: input.amountCents, reference: input.reference.trim() },
    select: { id: true },
  });
  if (existing) throw new PayoutBankError("That deposit is already recorded.");
  return storeDeposits(actor, [{
    depositDate: input.depositDate,
    amountCents: input.amountCents,
    reference: input.reference.trim().slice(0, 80),
    description: input.description?.trim().slice(0, 160) || null,
  }], note, 0, []);
}

async function storeDeposits(actor: FinanceActor, rows: ParsedDeposit[], evidenceNote: string, duplicates: number, invalid: { row: number; reason: string }[]) {
  let imported = 0;
  for (const row of rows) {
    try {
      const saved = await prisma.bankDeposit.create({
        data: {
          id: id("deposit"),
          depositDate: row.depositDate,
          amountCents: row.amountCents,
          reference: row.reference,
          description: row.description,
          evidenceNote,
          recordedBy: actor.user.id,
        },
      });
      imported += 1;
      await audit(actor, "import", "bank_deposit", saved.id, `Recorded a bank deposit of ${(row.amountCents / 100).toFixed(2)} on ${row.depositDate}.`, {
        reference: row.reference,
        evidenceNote,
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    }
  }
  return { imported, duplicates, invalid, createsGifts: false };
}

export async function matchPayoutToDeposit(actor: FinanceActor, input: { payoutId: string; depositId: string; amountCents: number; note: string }) {
  assertFinanceAction(actor, "reconcile_approve");
  assertWritesAllowed();
  const [payout, deposit, payoutAllocations, depositAllocations, pair] = await Promise.all([
    prisma.processorPayout.findUnique({ where: { id: input.payoutId } }),
    prisma.bankDeposit.findUnique({ where: { id: input.depositId } }),
    prisma.bankDepositAllocation.aggregate({ where: { payoutId: input.payoutId, status: "applied" }, _sum: { amountCents: true } }),
    prisma.bankDepositAllocation.aggregate({ where: { depositId: input.depositId, status: "applied" }, _sum: { amountCents: true } }),
    prisma.bankDepositAllocation.findUnique({ where: { depositId_payoutId: { depositId: input.depositId, payoutId: input.payoutId } } }),
  ]);
  if (!payout || !deposit) throw new PayoutBankError("Choose a recorded payout and a recorded deposit.");
  if (payout.status !== "sent") throw new PayoutBankError("Only a sent payout can be matched to a bank deposit.");
  const decision = matchAllocation({
    payoutAmountCents: payout.amountCents,
    payoutAllocatedCents: payoutAllocations._sum.amountCents ?? 0,
    depositAmountCents: deposit.amountCents,
    depositAllocatedCents: depositAllocations._sum.amountCents ?? 0,
    amountCents: input.amountCents,
    duplicatePair: Boolean(pair && pair.status === "applied"),
  });
  if (!decision.ok) throw new PayoutBankError(decision.reason);
  const saved = pair
    ? await prisma.bankDepositAllocation.update({
      where: { id: pair.id },
      data: { amountCents: input.amountCents, status: "applied", note: input.note.trim().slice(0, 240) || null, createdBy: actor.user.id },
    })
    : await prisma.bankDepositAllocation.create({
      data: {
        id: id("alloc"),
        depositId: deposit.id,
        payoutId: payout.id,
        amountCents: input.amountCents,
        note: input.note.trim().slice(0, 240) || null,
        createdBy: actor.user.id,
      },
    });
  await audit(actor, "match", "bank_deposit", deposit.id, `Matched ${(input.amountCents / 100).toFixed(2)} from payout ${payout.payoutKey} to deposit ${deposit.reference}.`, {
    payoutId: payout.id,
    allocationId: saved.id,
    amountCents: input.amountCents,
  });
  return { allocationId: saved.id, createsGifts: false };
}

export async function reverseAllocation(actor: FinanceActor, allocationId: string, reason: string) {
  assertFinanceAction(actor, "reconcile_approve");
  assertWritesAllowed();
  const note = reason.trim();
  if (note.length < 8) throw new PayoutBankError("A reversal needs a short reason.");
  const row = await prisma.bankDepositAllocation.findUnique({ where: { id: allocationId } });
  if (!row || row.status !== "applied") throw new PayoutBankError("That match is not active.");
  await prisma.bankDepositAllocation.update({ where: { id: row.id }, data: { status: "void", note } });
  await audit(actor, "reversal", "bank_deposit", row.depositId, `Reversed the match for ${(row.amountCents / 100).toFixed(2)}.`, { allocationId, reason: note });
  return { ok: true };
}

export async function recordDepositDiscrepancy(actor: FinanceActor, depositId: string, note: string) {
  assertFinanceAction(actor, "reconcile_approve");
  assertWritesAllowed();
  const text = note.trim();
  if (text.length < 8) throw new PayoutBankError("Describe the discrepancy.");
  const deposit = await prisma.bankDeposit.findUnique({ where: { id: depositId }, select: { id: true } });
  if (!deposit) throw new PayoutBankError("That deposit is not recorded.");
  await prisma.bankDeposit.update({ where: { id: deposit.id }, data: { discrepancyNote: text.slice(0, 240) } });
  await audit(actor, "discrepancy", "bank_deposit", deposit.id, "Recorded a bank reconciliation discrepancy.", { note: text });
  return { ok: true };
}

function inRange(date: string, start: string, end: string) {
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

export async function payoutWorkspace(actor: FinanceActor, filters: { processor?: string; start?: string; end?: string; q?: string }) {
  assertFinanceAction(actor, "reconcile_view");
  const processor = filters.processor === "stripe" || filters.processor === "anedot" ? filters.processor : "";
  const start = /^\d{4}-\d{2}-\d{2}$/.test(filters.start ?? "") ? filters.start! : "";
  const end = /^\d{4}-\d{2}-\d{2}$/.test(filters.end ?? "") ? filters.end! : "";
  const q = (filters.q ?? "").trim().toLowerCase();
  const [payouts, deposits, ledgers, stripeSettlements, history] = await Promise.all([
    prisma.processorPayout.findMany({
      where: processor ? { processor } : undefined,
      include: {
        lines: true,
        allocations: { where: { status: "applied" }, select: { amountCents: true, depositId: true, id: true, note: true } },
      },
      orderBy: { payoutDate: "desc" },
      take: 200,
    }),
    prisma.bankDeposit.findMany({
      include: { allocations: { where: { status: "applied" }, select: { amountCents: true, payoutId: true, id: true } } },
      orderBy: { depositDate: "desc" },
      take: 200,
    }),
    prisma.givingAnedotDonationLedger.findMany({
      where: { lifecycleStatus: { notIn: ["voided", "reversed"] } },
      select: { anedotDonationId: true, lifecycleStatus: true, settlementAt: true, effectiveAmount: true, netAmount: true, lastEventAt: true },
    }),
    prisma.givingProcessorSettlement.findMany({
      where: { source: "stripe" },
      select: { payoutId: true, payoutStatus: true, contributionCents: true, processorFeeCents: true, refundCents: true, retrievedAt: true },
    }),
    prisma.financeAuditEvent.findMany({
      where: { entityType: { in: ["processor_payout", "bank_deposit"] } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, actorName: true, action: true, summary: true, createdAt: true },
    }),
  ]);
  const lineByDonation = new Map(payouts.flatMap((payout) => payout.lines.map((line) => [line.donationId, payout] as const)));
  const gifts = [
    ...ledgers.filter((row) => inRange(row.lastEventAt.toISOString().slice(0, 10), start, end)).map((row) => {
      const payout = lineByDonation.get(row.anedotDonationId);
      const allocated = payout?.allocations.reduce((sum, row) => sum + row.amountCents, 0) ?? 0;
      return {
        settled: Boolean(row.settlementAt) || row.lifecycleStatus === "settled",
        contributionCents: centsFromLegacyFloat(row.effectiveAmount ?? row.netAmount ?? 0),
        payoutStatus: (payout?.status as PayoutStatus | undefined) ?? null,
        payoutAmountCents: payout?.amountCents ?? 0,
        allocatedCents: allocated,
        openDiscrepancy: false,
        processor: "anedot" as const,
      };
    }),
    ...stripeSettlements.filter((row) => inRange(row.retrievedAt.toISOString().slice(0, 10), start, end)).map((row) => {
      const payout = row.payoutId ? payouts.find((item) => item.processor === "stripe" && item.payoutKey === row.payoutId) : undefined;
      return {
        settled: row.payoutStatus !== "stripe_balance_pending",
        contributionCents: row.contributionCents,
        payoutStatus: (payout?.status as PayoutStatus | undefined) ?? (row.payoutId ? "sent" as const : null),
        payoutAmountCents: payout?.amountCents ?? 0,
        allocatedCents: payout?.allocations.reduce((sum, item) => sum + item.amountCents, 0) ?? 0,
        openDiscrepancy: false,
        processor: "stripe" as const,
      };
    }),
  ].filter((gift) => !processor || gift.processor === processor);
  const visiblePayouts = payouts.filter((payout) => inRange(payout.payoutDate, start, end) && (!q || `${payout.payoutKey} ${payout.bankLabel ?? ""}`.toLowerCase().includes(q)));
  const visibleDeposits = deposits.filter((deposit) => inRange(deposit.depositDate, start, end) && (!q || `${deposit.reference} ${deposit.description ?? ""}`.toLowerCase().includes(q)));
  const dashboard = summarizePayoutDashboard({
    gifts,
    payouts: visiblePayouts.map((payout) => ({
      status: payout.status as PayoutStatus,
      amountCents: payout.amountCents,
      allocatedCents: payout.allocations.reduce((sum, row) => sum + row.amountCents, 0),
      lineFeeCents: payout.lines.reduce((sum, line) => sum + (line.processorFeeCents ?? 0), 0),
      batchFeeCents: payout.payoutType === "anedot_fees" || payout.payoutType === "vendor_fees" ? Math.abs(payout.amountCents) : 0,
    })),
    deposits: visibleDeposits.map((deposit) => ({
      amountCents: deposit.amountCents,
      allocatedCents: deposit.allocations.reduce((sum, row) => sum + row.amountCents, 0),
      openDiscrepancy: Boolean(deposit.discrepancyNote),
    })),
    refundCents: visiblePayouts.reduce((sum, payout) => sum + payout.lines.reduce((lineSum, line) => lineSum + (line.refundCents ?? 0), 0), 0)
      + (processor === "anedot" ? 0 : stripeSettlements.reduce((sum, row) => sum + row.refundCents, 0)),
  });
  return {
    note: PAYOUT_BANK_NOTE,
    dashboard,
    payouts: visiblePayouts.map((payout) => ({
      id: payout.id,
      processor: payout.processor,
      payoutKey: payout.payoutKey,
      payoutDate: payout.payoutDate,
      bankLabel: payout.bankLabel,
      status: payout.status,
      payoutType: payout.payoutType,
      amountCents: payout.amountCents,
      allocatedCents: payout.allocations.reduce((sum, row) => sum + row.amountCents, 0),
      stage: contributionStage({
        settled: true,
        payoutStatus: payout.status as PayoutStatus,
        payoutAmountCents: payout.amountCents,
        allocatedCents: payout.allocations.reduce((sum, row) => sum + row.amountCents, 0),
        openDiscrepancy: payout.status === "rejected" || payout.status === "returned",
      }),
      lines: payout.lines.map((line) => ({
        donationId: line.donationId,
        givingRecordId: line.givingRecordId,
        grossCents: line.grossCents,
        donorFeeCents: line.donorFeeCents,
        processorFeeCents: line.processorFeeCents,
        refundCents: line.refundCents,
        adjustmentCents: line.adjustmentCents,
        netCents: line.netCents,
      })),
    })),
    deposits: visibleDeposits.map((deposit) => {
      const allocatedCents = deposit.allocations.reduce((sum, row) => sum + row.amountCents, 0);
      return {
        id: deposit.id,
        depositDate: deposit.depositDate,
        amountCents: deposit.amountCents,
        reference: deposit.reference,
        description: deposit.description,
        evidenceNote: deposit.evidenceNote,
        discrepancyNote: deposit.discrepancyNote,
        allocatedCents,
        unmatched: allocatedCents === 0 && !deposit.discrepancyNote,
        allocations: deposit.allocations.map((row) => ({ id: row.id, payoutId: row.payoutId, amountCents: row.amountCents })),
      };
    }),
    history: history.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
    report: reconciliationReportRows(visiblePayouts.map((payout) => ({
      processor: payout.processor,
      payoutKey: payout.payoutKey,
      payoutDate: payout.payoutDate,
      status: payout.status,
      payoutType: payout.payoutType,
      amountCents: payout.amountCents,
      allocatedCents: payout.allocations.reduce((sum, row) => sum + row.amountCents, 0),
      bankLabel: payout.bankLabel,
    }))),
  };
}

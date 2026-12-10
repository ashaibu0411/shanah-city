import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fundLabel, summarizeGivingRecords, type GivingRecord } from "@/lib/giving-types";
import { presentRecordedFees, splitProcessorGift } from "@/lib/finance-team/processor-gift";
import { listGivingRecordsForMember } from "@/lib/giving-member-history-server";
import { afterHistoryVerifiedStripeMemberSync } from "@/lib/giving-history-after";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { listOffPlatformIntentsForMember } from "@/lib/giving-hub-offplatform-server";

export const runtime = "nodejs";

function presentMemberGift(
  record: GivingRecord,
  ledger?: { grossAmount: number | null; netAmount: number | null; feeAmount: number | null } | null,
): GivingRecord {
  const split = presentRecordedFees(splitProcessorGift({
    amount: record.amount,
    effectiveAmount: record.effectiveAmount,
    grossAmount: ledger?.grossAmount,
    netAmount: ledger?.netAmount,
    feeAmount: ledger?.feeAmount,
    reversalStatus: record.anedotReversalStatus,
  }), { notes: record.notes, source: record.source });
  return {
    ...record,
    contributionAmount: split.contributionCents / 100,
    coveredFeeAmount: split.coveredFeeCents / 100,
    processingFeeAmount: split.withheldFeeCents / 100,
    processingFeeKnown: split.churchFeeKnown,
    chargedAmount: split.chargedCents / 100,
    effectiveAmount: split.contributionCents / 100,
  };
}

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in to view your giving history." }, { status: 401 });
  }

  const { records, lastStripeSync } = await listGivingRecordsForMember(user);
  const ledgers = records.length
    ? await prisma.givingAnedotDonationLedger.findMany({ where: { givingRecordId: { in: records.map((record) => record.id) } } })
    : [];
  const ledgerByGift = new Map(ledgers.map((row) => [row.givingRecordId, row]));
  const presented = records.map((record) => presentMemberGift(record, ledgerByGift.get(record.id)));
  const summary = summarizeGivingRecords(presented);
  const offPlatform = await listOffPlatformIntentsForMember(user.id);

  afterHistoryVerifiedStripeMemberSync(user);

  return NextResponse.json(
    {
      records: presented.map((record) => ({
        ...record,
        fundLabel: fundLabel(record.fund),
      })),
      summary,
      offPlatformIntents: offPlatform.map((row) => ({
        id: row.id,
        methodKey: row.methodKey,
        amount: row.amount,
        fund: row.fund,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      })),
      stripeSync: {
        mode: "deferred",
        lastRun: lastStripeSync,
      },
    },
    {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
      },
    },
  );
}

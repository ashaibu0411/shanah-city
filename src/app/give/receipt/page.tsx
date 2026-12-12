import { prisma } from "@/lib/db";
import {
  developmentReceiptSample,
  officialReceiptAcknowledgment,
  presentPublicReceipt,
  publicReceiptFromContribution,
  publicReceiptFromGivingRecord,
} from "@/lib/finance-team/public-receipt";
import { verifyFinanceReceiptToken } from "@/lib/finance-team/receipt-link";

export const dynamic = "force-dynamic";

export default async function FinanceReceiptPage({ searchParams }: { searchParams: Promise<{ t?: string; sample?: string }> }) {
  const params = await searchParams;
  const developmentSample = process.env.NODE_ENV !== "production" && params.sample === "1";
  const view = developmentSample ? developmentReceiptSample() : await loadPublicReceipt(params.t);
  const receiptCheck = developmentSample ? null : verifyFinanceReceiptToken(decodeURIComponent(params.t ?? ""), process.env.FINANCE_RECEIPT_LINK_SECRET ?? "");
  const expired = !developmentSample && view === null && receiptCheck !== null && !receiptCheck.ok && receiptCheck.reason === "expired";
  return (
    <main className="mx-auto min-h-screen max-w-lg bg-[#f8f7f4] px-5 py-10 text-night-900 dark:bg-night-950 dark:text-sand-50">
      <p className="text-sm font-semibold">Shanah City</p>
      <h1 className="mt-2 font-display text-3xl">Giving receipt</h1>
      {view ? (
        <div className="mt-6 rounded-2xl bg-white p-5 dark:bg-night-900">
          <p className="text-sm text-night-600 dark:text-sand-200">Contribution</p>
          <p className="text-2xl font-semibold">${view.amount}</p>
          <p className="mt-2">{view.givenOn}</p>
          <p className="capitalize">{view.method}</p>
          {view.funds.length ? (
            <ul className="mt-4 space-y-2">
              {view.funds.map((fund, index) => (
                <li key={`${fund.name}-${index}`} className="flex justify-between gap-4">
                  <span>{fund.name}</span>
                  <span>${fund.amount}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-5 text-sm leading-6 text-night-700 dark:text-sand-200">{view.acknowledgment}</p>
        </div>
      ) : (
        <p className="mt-6">{expired ? "This receipt link has expired." : "This receipt link is not valid."}</p>
      )}
    </main>
  );
}

async function loadPublicReceipt(tokenValue: string | undefined) {
  const verified = verifyFinanceReceiptToken(decodeURIComponent(tokenValue ?? ""), process.env.FINANCE_RECEIPT_LINK_SECRET ?? "");
  if (!verified.ok) return null;
  const id = verified.contributionId;
  const contribution = await prisma.financeContribution.findUnique({ where: { id }, include: { allocations: true } });
  const source = contribution
    ? publicReceiptFromContribution(contribution)
    : publicReceiptFromGivingRecord(await prisma.givingRecord.findUnique({ where: { id } }));
  if (!source) return null;
  return presentPublicReceipt(source, await officialReceiptAcknowledgment());
}

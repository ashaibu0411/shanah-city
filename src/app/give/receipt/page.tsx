import { prisma } from "@/lib/db";
import { readFinanceReceiptToken } from "@/lib/finance-team/acknowledgments";

export const dynamic = "force-dynamic";

export default async function FinanceReceiptPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const token = decodeURIComponent((await searchParams).t ?? "");
  const id = readFinanceReceiptToken(token, process.env.FINANCE_RECEIPT_LINK_SECRET ?? "");
  const row = id
    ? await prisma.financeContribution.findUnique({ where: { id }, include: { allocations: true } })
    : null;
  const visible = Boolean(row && row.status === "verified" && row.donorKind !== "anonymous");
  return (
    <main className="mx-auto min-h-screen max-w-lg bg-[#f3f5fa] px-5 py-10 text-[#172033]">
      <p className="text-sm font-semibold">Shanah City</p>
      <h1 className="mt-2 font-display text-3xl">Giving receipt</h1>
      {visible && row ? (
        <div className="mt-6 rounded-2xl bg-white p-5">
          <p className="text-2xl font-semibold">${(row.amountCents / 100).toFixed(2)}</p>
          <p className="mt-2">{row.givenOn}</p>
          <p className="capitalize">{row.method.replace(/[_-]/g, " ")}</p>
          <ul className="mt-4 space-y-2">
            {row.allocations.map((allocation) => (
              <li key={allocation.id}>{allocation.fundKey.replace(/[_-]/g, " ")} · ${(allocation.amountCents / 100).toFixed(2)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-6">This receipt link is not valid.</p>
      )}
    </main>
  );
}

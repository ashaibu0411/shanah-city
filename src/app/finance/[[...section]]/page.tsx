import { FinanceWorkspace } from "@/components/finance-team/FinanceWorkspace";

export default async function FinanceTeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<{ sample?: string; step?: string; intent?: string; tab?: string }>;
}) {
  const { section } = await params;
  const query = await searchParams;
  const sample = process.env.VERCEL_ENV !== "production" && query.sample === "1";
  const step = Number(query.step ?? 0);
  return <FinanceWorkspace section={section?.[0] ?? ""} sample={sample} initialStep={Number.isFinite(step) ? step : 0} initialIntent={query.intent ?? ""} initialTab={query.tab || "overview"} />;
}

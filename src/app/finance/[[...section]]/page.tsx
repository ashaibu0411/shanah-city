import { FinanceWorkspace } from "@/components/finance-team/FinanceWorkspace";

export default async function FinanceTeamPage({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
  return <FinanceWorkspace section={section?.[0] ?? ""} />;
}

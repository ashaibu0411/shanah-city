import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FinanceWorkspace } from "@/components/finance-team/FinanceWorkspace";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { userCanOpenFinanceWorkspace } from "@/lib/finance-team/access-server";

export default async function FinanceTeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<{ sample?: string; step?: string; intent?: string; tab?: string; member?: string; from?: string; more?: string; date?: string }>;
}) {
  const { section } = await params;
  const query = await searchParams;
  const sample = process.env.VERCEL_ENV !== "production" && query.sample === "1";
  if (!sample) {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    const user = await getUserFromSession(token);
    if (!user) redirect("/sign-in?next=/finance");
    if (!(await userCanOpenFinanceWorkspace(user))) redirect("/");
  }
  const step = Number(query.step ?? 0);
  return <FinanceWorkspace section={section?.[0] ?? ""} sample={sample} initialStep={Number.isFinite(step) ? step : 0} initialIntent={query.intent ?? ""} initialTab={query.tab || "overview"} initialMemberId={query.member ?? ""} initialFrom={query.from ?? ""} initialMore={query.more === "1"} initialDate={query.date ?? ""} />;
}

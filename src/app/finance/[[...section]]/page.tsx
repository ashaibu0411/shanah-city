import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FinanceWorkspace } from "@/components/finance-team/FinanceWorkspace";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getFinanceActor } from "@/lib/finance-team/access-server";
import { financeHref } from "@/lib/finance-team/navigation";
import { canOpenFinanceWorkspace, defaultFinanceSection, financeSectionAllowed } from "@/lib/finance-team/roles";

export const dynamic = "force-dynamic";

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
  const current = (section ?? []).join("/");
  if (current === "reconcile") redirect(financeHref("reconciliation", sample));
  let seniorPastor = sample;
  if (!sample) {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    const user = await getUserFromSession(token);
    if (!user) redirect(`/sign-in?next=${encodeURIComponent(current ? `/finance/${current}` : "/finance")}`);
    const actor = await getFinanceActor(user);
    if (!actor || !canOpenFinanceWorkspace(actor)) redirect("/");
    if (!financeSectionAllowed(actor, current)) redirect(financeHref(defaultFinanceSection(actor)));
    seniorPastor = actor.isSeniorPastor;
  }
  const step = Number(query.step ?? 0);
  return <FinanceWorkspace section={current} sample={sample} isSeniorPastor={seniorPastor} initialStep={Number.isFinite(step) ? step : 0} initialIntent={query.intent ?? ""} initialTab={query.tab || "overview"} initialMemberId={query.member ?? ""} initialFrom={query.from ?? ""} initialMore={query.more === "1"} initialDate={query.date ?? ""} />;
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getFinanceActor } from "@/lib/finance-team/access-server";
import { financeHref } from "@/lib/finance-team/navigation";
import { canOpenFinanceWorkspace, defaultFinanceSection, financeSectionAllowed } from "@/lib/finance-team/roles";

export const dynamic = "force-dynamic";

export default async function AdminGivingPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) redirect("/sign-in?next=/finance/record");
  const actor = await getFinanceActor(user);
  if (!actor || !canOpenFinanceWorkspace(actor)) redirect("/");
  if (!financeSectionAllowed(actor, "record")) redirect(financeHref(defaultFinanceSection(actor)));
  redirect("/finance/record");
}

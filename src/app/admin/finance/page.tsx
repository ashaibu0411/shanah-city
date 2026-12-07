import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getFinanceActor } from "@/lib/finance-team/access-server";
import { financeHref } from "@/lib/finance-team/navigation";
import { canOpenFinanceWorkspace, defaultFinanceSection } from "@/lib/finance-team/roles";

export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) redirect("/sign-in?next=/finance");
  const actor = await getFinanceActor(user);
  if (!actor || !canOpenFinanceWorkspace(actor)) redirect("/");
  redirect(financeHref(defaultFinanceSection(actor)));
}

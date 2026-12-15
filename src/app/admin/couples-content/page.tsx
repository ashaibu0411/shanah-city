import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CouplesContentPanel } from "@/components/admin/CouplesContentPanel";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

export default async function CouplesContentPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canManageAsAdmin(user))) redirect("/admin");
  const params = (await searchParams) ?? {};
  const raw = params.editTrivia;
  const initialEditTrivia = Array.isArray(raw) ? raw[0] : raw;
  return <CouplesContentPanel initialEditTrivia={initialEditTrivia ?? null} />;
}

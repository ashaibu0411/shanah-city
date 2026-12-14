import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CouplesContentPanel } from "@/components/admin/CouplesContentPanel";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

export default async function CouplesContentPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canManageAsAdmin(user))) redirect("/admin");
  return <CouplesContentPanel />;
}

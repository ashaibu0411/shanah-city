import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminPeoplePanel } from "@/components/admin/AdminPeoplePanel";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { cookies } from "next/headers";

export default async function AdminPeoplePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    redirect("/sign-in?next=/admin/people");
  }

  const isAdmin = await canManageAsAdmin(user);
  if (!isAdmin) {
    redirect("/admin/approvals");
  }

  return (
    <Suspense fallback={<p className="text-sm text-[#10264a] dark:text-[#f8f4ea]">Loading the directory…</p>}>
      <AdminPeoplePanel />
    </Suspense>
  );
}

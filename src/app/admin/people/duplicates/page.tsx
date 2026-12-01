import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminPeopleDuplicatesPanel } from "@/components/admin/AdminPeopleDuplicatesPanel";
import { PageHeader } from "@/components/ui";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { cookies } from "next/headers";

export default async function AdminPeopleDuplicatesPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    redirect("/sign-in?next=/admin/people/duplicates");
  }

  const isAdmin = await canManageAsAdmin(user);
  if (!isAdmin) {
    redirect("/admin/approvals");
  }

  return (
    <>
      <PageHeader
        eyebrow="Directory"
        title="Potential duplicate accounts"
        description="Administrator review only. Merges preserve the survivor login and audit every absorption."
      />
      <Suspense fallback={<p className="text-sm text-night-600">Loading duplicate scan…</p>}>
        <AdminPeopleDuplicatesPanel />
      </Suspense>
    </>
  );
}
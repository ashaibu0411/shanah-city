import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { AdminPortalHome } from "@/components/admin/AdminPortalHome";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canAccessFinance } from "@/lib/finance-access-server";
import { canReviewMinistryReports } from "@/lib/ministry-report-access-server";
import { canAccessAdminPortal } from "@/lib/admin-portal-links";
import { userCanOpenAttendanceAdmin } from "@/lib/attendance-access-server";
import { canManageBirthdays } from "@/lib/birthday-server";
import { canManageCertificates } from "@/lib/certificates/access-server";

export default async function AdminPortalPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    redirect("/sign-in?next=/admin");
  }

  const [isAdmin, isPastoral, canFinance, canAttendance, certificates, birthdays] = await Promise.all([
    canManageAsAdmin(user),
    canReviewMinistryReports(user),
    canAccessFinance(user),
    userCanOpenAttendanceAdmin(user),
    canManageCertificates(user),
    canManageBirthdays(user),
  ]);

  if (
    !canAccessAdminPortal({
      canManageAdmin: isAdmin,
      canReviewMinistryReports: isPastoral,
      canAccessFinance: canFinance,
      canManageAttendance: canAttendance,
      canManageCertificates: certificates,
      canManageBirthdays: birthdays,
    })
  ) {
    redirect("/");
  }

  return <AdminPortalHome />;
}

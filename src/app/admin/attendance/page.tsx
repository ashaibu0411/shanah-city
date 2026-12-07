import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AttendanceWorkspace } from "@/components/admin/AttendanceWorkspace";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canReadAttendanceReports, getAttendanceActor } from "@/lib/attendance-access-server";

export const dynamic = "force-dynamic";

export default async function AttendanceAdminPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) redirect("/sign-in?next=/admin/attendance");
  const actor = await getAttendanceActor(user);
  if (!actor || !canReadAttendanceReports(actor)) redirect("/");
  return <AttendanceWorkspace />;
}

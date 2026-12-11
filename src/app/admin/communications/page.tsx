import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { loadCommunicationsAccess } from "@/lib/communications/server";
import CommunicationsWorkspace from "./workspace";

export default async function CommunicationsPage({ searchParams }: { searchParams: Promise<{ section?: string; filter?: string; sample?: string }> }) {
  const params = await searchParams;
  if (params.sample === "1" && process.env.NODE_ENV !== "production") {
    return <CommunicationsWorkspace section={params.section ?? "whatsapp"} filter={params.filter ?? ""} role="senior_pastor" canApprove canEditSettings canManageTemplates sample />;
  }
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/admin/communications");
  const { access } = await loadCommunicationsAccess(user.id);
  if (!access.allowed) redirect("/sms-consent");
  return <CommunicationsWorkspace section={params.section ?? ""} filter={params.filter ?? ""} role={access.role} canApprove={access.canApprove} canEditSettings={access.canEditSettings} canManageTemplates={access.canManageTemplates} />;
}

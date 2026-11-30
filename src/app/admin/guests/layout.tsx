import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FollowUpWorkspaceProvider } from "@/components/follow-up/FollowUpWorkspaceContext";
import { FollowUpWorkspaceShell } from "@/components/follow-up/FollowUpWorkspaceShell";
import { canManageGuestSubmissions } from "@/lib/frontliners-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

export default async function AdminGuestsLayout({ children }: { children: ReactNode }) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/admin/guests");
  if (!(await canManageGuestSubmissions(user))) redirect("/groups");

  return (
    <FollowUpWorkspaceProvider variant="admin">
      <FollowUpWorkspaceShell title="Guest submissions" subtitle="Admin workspace">
        {children}
      </FollowUpWorkspaceShell>
    </FollowUpWorkspaceProvider>
  );
}
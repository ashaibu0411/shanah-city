import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FollowUpWorkspaceProvider } from "@/components/follow-up/FollowUpWorkspaceContext";
import { FollowUpWorkspaceShell } from "@/components/follow-up/FollowUpWorkspaceShell";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canAccessFollowUp } from "@/lib/follow-up-access-server";

export default async function FollowUpLayout({ children }: { children: ReactNode }) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/follow-up");
  if (!(await canAccessFollowUp(user))) redirect("/groups");

  return (
    <FollowUpWorkspaceProvider variant="ministry">
      <FollowUpWorkspaceShell title="Guest care" subtitle="Follow-Up Ministry">
        {children}
      </FollowUpWorkspaceShell>
    </FollowUpWorkspaceProvider>
  );
}
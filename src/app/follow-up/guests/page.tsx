import { MinistryPerformanceLink } from "@/components/vision/MinistryPerformanceLink";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GuestDirectory } from "@/components/follow-up/GuestDirectory";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canAccessFollowUp, canManageFollowUp } from "@/lib/follow-up-access-server";

export default async function FollowUpGuestsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    redirect("/sign-in?next=/follow-up/guests");
  }

  if (!(await canAccessFollowUp(user))) {
    redirect("/");
  }

  const canAdd = await canManageFollowUp(user);

  return <>
    <MinistryPerformanceLink ministry="follow-up" />
    <GuestDirectory canAddGuest={canAdd} />
  </>;
}
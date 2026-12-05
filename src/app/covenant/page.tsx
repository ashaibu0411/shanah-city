import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CovenantMember, CovenantUnavailable } from "@/components/covenant/CovenantMember";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { memberCovenant } from "@/lib/covenant-partners/server";

export const dynamic = "force-dynamic";

export default async function CovenantPage({ searchParams }: { searchParams: Promise<{ sample?: string }> }) {
  const query = await searchParams;
  const sample = process.env.VERCEL_ENV !== "production" && query.sample === "1";
  if (!sample) {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    const user = await getUserFromSession(token);
    if (!user) redirect("/sign-in?next=/covenant");
    const partnership = await memberCovenant(user.id);
    if (!partnership || partnership.status === "ended") return <CovenantUnavailable />;
  }
  return <CovenantMember sample={sample} />;
}

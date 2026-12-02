import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { MiracleWallMyPrayersPanel } from "@/components/miracle-wall/MiracleWallMyPrayersPanel";
import { MiracleWallSubpage } from "@/components/miracle-wall/MiracleWallSubpage";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { miracleWallPilotUiEnabled } from "@/lib/miracle-wall-feature";

export const metadata = { title: "My prayers | Miracle Wall" };

export default async function MiracleWallMyPage() {
  if (!miracleWallPilotUiEnabled()) notFound();

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) redirect("/sign-in?next=/miracle-wall/my");

  return (
    <MiracleWallSubpage
      title="My prayers"
      lede="See what you have shared, and add a testimony when a prayer is answered."
    >
      <MiracleWallMyPrayersPanel />
    </MiracleWallSubpage>
  );
}

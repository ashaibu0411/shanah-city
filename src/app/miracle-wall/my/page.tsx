import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { MiracleWallMyPrayersPanel } from "@/components/miracle-wall/MiracleWallMyPrayersPanel";
import { PageHeader } from "@/components/ui";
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
    <>
      <PageHeader eyebrow="Prayer" title="My prayers" description="Track status and share testimonies." sectionIndex={0} />
      <MiracleWallMyPrayersPanel />
    </>
  );
}
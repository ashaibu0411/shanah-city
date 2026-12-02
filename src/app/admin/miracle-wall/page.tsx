import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AdminMiracleWallPanel } from "@/components/admin/AdminMiracleWallPanel";
import { PageHeader } from "@/components/ui";
import { canModerateMiracleWall } from "@/lib/miracle-wall-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { miracleWallPilotUiEnabled } from "@/lib/miracle-wall-feature";

type Props = { searchParams: Promise<{ request?: string }> };

export default async function AdminMiracleWallPage({ searchParams }: Props) {
  if (!miracleWallPilotUiEnabled()) notFound();

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) redirect("/sign-in?next=/admin/miracle-wall");
  if (!(await canModerateMiracleWall(user))) redirect("/miracle-wall");

  const params = await searchParams;

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Prayer Warriors"
        description="Review Miracle Wall submissions — approve, hide, and mark answered prayers."
        sectionIndex={0}
        accentWord="Warriors"
      />
      <AdminMiracleWallPanel initialRequestId={params.request?.trim()} />
    </>
  );
}
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { MiracleWallPublicPanel } from "@/components/miracle-wall/MiracleWallPublicPanel";
import { PageHeader } from "@/components/ui";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { miracleWallPilotUiEnabled } from "@/lib/miracle-wall-feature";

export const metadata = { title: "Miracle Wall | Shanah City" };

export default async function MiracleWallPage() {
  if (!miracleWallPilotUiEnabled()) notFound();

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  return (
    <>
      <PageHeader
        eyebrow="Prayer"
        title="Miracle Wall"
        description="Share prayer requests with the church family. Prayer Warriors review submissions before they appear on the wall."
        sectionIndex={0}
        accentWord="Wall"
      />
      <MiracleWallPublicPanel signedIn={Boolean(user)} />
    </>
  );
}
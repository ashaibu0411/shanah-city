import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { MiracleWallSubmitForm } from "@/components/miracle-wall/MiracleWallSubmitForm";
import { PageHeader } from "@/components/ui";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { miracleWallPilotUiEnabled } from "@/lib/miracle-wall-feature";

export const metadata = { title: "Submit a prayer | Miracle Wall" };

export default async function MiracleWallSubmitPage() {
  if (!miracleWallPilotUiEnabled()) notFound();

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  return (
    <>
      <PageHeader
        eyebrow="Prayer"
        title="Submit a request"
        description="Choose public, anonymous wall sharing, or a confidential pastoral-only request."
        sectionIndex={0}
      />
      <MiracleWallSubmitForm
        signedIn={Boolean(user)}
        defaultName={user?.displayName?.trim() || user?.name}
        defaultEmail={user?.email}
      />
    </>
  );
}
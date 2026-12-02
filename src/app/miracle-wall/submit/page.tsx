import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { MiracleWallSubmitForm } from "@/components/miracle-wall/MiracleWallSubmitForm";
import { MiracleWallSubpage } from "@/components/miracle-wall/MiracleWallSubpage";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { miracleWallPilotUiEnabled } from "@/lib/miracle-wall-feature";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { kind } = await searchParams;
  return {
    title: kind === "testimony" ? "Share a testimony | Miracle Wall" : "Share a prayer | Miracle Wall",
  };
}

export default async function MiracleWallSubmitPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  if (!miracleWallPilotUiEnabled()) notFound();

  const { kind } = await searchParams;
  const testimony = kind === "testimony";
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  return (
    <MiracleWallSubpage
      title={testimony ? "Share a testimony" : "Share a prayer request"}
      lede={
        testimony
          ? "Tell what God has done. A church account is not required. Prayer Warriors review it before it appears."
          : "A church account is not required. Confidential requests stay with the pastoral team. Public requests appear only after review."
      }
    >
      <MiracleWallSubmitForm
        signedIn={Boolean(user)}
        defaultName={user?.displayName?.trim() || user?.name}
        defaultEmail={user?.email}
        mode={testimony ? "testimony" : "prayer"}
      />
    </MiracleWallSubpage>
  );
}

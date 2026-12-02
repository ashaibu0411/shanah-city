import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { MiracleWallDestination } from "@/components/miracle-wall/MiracleWallDestination";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canModerateMiracleWall } from "@/lib/miracle-wall-access-server";
import { miracleWallPilotUiEnabled } from "@/lib/miracle-wall-feature";

export const metadata = {
  title: "Miracle Wall | Shanah City",
  description: "Submit prayers, celebrate answered prayer, and share testimonies with Shanah City Church.",
};

export default async function MiracleWallPage() {
  if (!miracleWallPilotUiEnabled()) notFound();

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  return (
    <MiracleWallDestination
      signedIn={Boolean(user)}
      surface="app"
      canModerate={await canModerateMiracleWall(user)}
      defaultName={user?.displayName?.trim() || user?.name}
      defaultEmail={user?.email}
    />
  );
}
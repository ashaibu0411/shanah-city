import { cookies } from "next/headers";
import { GiveReturnStatus } from "@/components/give/GiveReturnStatus";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { anedotReturnView } from "@/lib/anedot-return";

export const dynamic = "force-dynamic";

export default async function GiveReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ donation?: string }>;
}) {
  const query = await searchParams;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const result = await anedotReturnView({
    donationParam: query.donation,
    viewerUserId: user?.id ?? null,
  });

  return (
    <div className="give-page-premium pb-8">
      <GiveReturnStatus initial={result} donation={query.donation ?? ""} />
    </div>
  );
}

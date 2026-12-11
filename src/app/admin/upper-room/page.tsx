import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { UpperRoomAdmin } from "@/components/upper-room/UpperRoomAdmin";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canLeadUpperRoom } from "@/lib/upper-room/server";

export const dynamic = "force-dynamic";

export default async function UpperRoomAdminPage() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/admin/upper-room");
  if (!(await canLeadUpperRoom(user))) redirect("/admin");
  return <UpperRoomAdmin />;
}

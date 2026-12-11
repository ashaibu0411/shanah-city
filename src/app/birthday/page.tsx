import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

export default async function BirthdayEntryRedirect() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/profile%23birthday");
  redirect("/profile#birthday");
}

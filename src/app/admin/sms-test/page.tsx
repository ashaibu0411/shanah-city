import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import SmsPastorTest from "./workspace";

export default async function SmsPastorTestPage() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/admin/sms-test");
  if (!(await isSeniorPastorUser(user.id))) redirect("/");
  return <SmsPastorTest />;
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BirthdayAdminCenter } from "@/components/birthday/BirthdayAdminCenter";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageBirthdays } from "@/lib/birthday-server";

export default async function BirthdayAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  const sample = process.env.VERCEL_ENV !== "production" && (await searchParams).sample === "1";
  if (sample) return <BirthdayAdminCenter sample />;
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/admin/birthdays");
  if (!(await canManageBirthdays(user))) redirect("/");
  return <BirthdayAdminCenter />;
}

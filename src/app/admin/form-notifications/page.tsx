import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { FormNotificationsPanel } from "@/components/admin/FormNotificationsPanel";
import { PageHeader } from "@/components/ui";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

export default async function AdminFormNotificationsPage() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/sign-in?next=/admin/form-notifications");
  if (!(await canManageAsAdmin(user))) redirect("/groups");

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Form notifications"
        description="Central routing for public form emails, device push, and in-app inbox alerts."
      />
      <FormNotificationsPanel />
    </>
  );
}
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { WebsiteInquiriesPanel } from "@/components/admin/WebsiteInquiriesPanel";
import { PageHeader } from "@/components/ui";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

type Props = { searchParams: Promise<{ inquiry?: string }> };

export default async function AdminWebsiteInquiriesPage({ searchParams }: Props) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    redirect("/sign-in?next=/admin/website-inquiries");
  }

  if (!(await canManageAsAdmin(user))) {
    redirect("/groups");
  }

  const params = await searchParams;
  const inquiryId = params.inquiry?.trim();

  return (
    <>
      <PageHeader
        eyebrow="Website"
        title="Website inquiries"
        description="Business and general contact messages from shanahcity.org/contact. Separate from first-time guest follow-up at /guest."
      />
      <WebsiteInquiriesPanel initialInquiryId={inquiryId} />
    </>
  );
}
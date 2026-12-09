import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CertificatesWorkspace } from "@/components/certificates/CertificatesWorkspace";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageCertificates, certificateSampleOpen } from "@/lib/certificates/access-server";

export const dynamic = "force-dynamic";

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  const query = await searchParams;
  const sample = certificateSampleOpen(process.env.VERCEL_ENV, query.sample);
  if (sample) return <CertificatesWorkspace sample />;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) redirect("/sign-in?next=/admin/certificates");
  if (!(await canManageCertificates(user))) redirect("/");
  return <CertificatesWorkspace />;
}

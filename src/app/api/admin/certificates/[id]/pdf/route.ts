import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageCertificates } from "@/lib/certificates/access-server";
import { certificateStore } from "@/lib/certificates/store";
import { certificateFilename } from "@/lib/certificates/wording";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canManageCertificates(user))) {
    return NextResponse.json({ error: "Certificates are limited to church administrators." }, { status: user ? 403 : 401 });
  }
  const { id } = await context.params;
  const record = await certificateStore.findById(id);
  if (!record) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
  await certificateStore.audit({
    certificateId: record.id,
    action: "reprinted",
    reason: "",
    actorId: user.id,
    actorName: (user.displayName || user.name || "Shanah City").trim(),
  });
  const filename = certificateFilename(record.childName, record.dedicationDate);
  return new NextResponse(Buffer.from(record.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageCertificates } from "@/lib/certificates/access-server";
import { combineCertificatePdfs } from "@/lib/certificates/pdf";
import { batchPdfs } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ batchId: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canManageCertificates(user))) {
    return NextResponse.json({ error: "Certificates are limited to church administrators." }, { status: user ? 403 : 401 });
  }
  const { batchId } = await context.params;
  if (!/^cbatch-[a-zA-Z0-9_-]{4,40}$/.test(batchId)) {
    return NextResponse.json({ error: "That batch was not found." }, { status: 404 });
  }
  const parts = await batchPdfs(batchId);
  if (!parts.length) return NextResponse.json({ error: "That batch was not found." }, { status: 404 });
  const bytes = await combineCertificatePdfs(parts);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="baby-dedication-${batchId}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

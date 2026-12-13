import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageCertificates } from "@/lib/certificates/access-server";
import { combineCertificatePdfs } from "@/lib/certificates/pdf";
import {
  certificatePdfResponse,
  pdfBytesLookValid,
  wantsPdfAttachment,
  wantsReprintAudit,
} from "@/lib/certificates/pdf-response";
import { batchPdfs, certificateStore } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ batchId: string }> }) {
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
  const bytes = await combineCertificatePdfs(parts.map((part) => part.pdf));
  if (!pdfBytesLookValid(bytes)) {
    return NextResponse.json({ error: "The certificate file was empty or was not a PDF." }, { status: 422 });
  }
  const url = new URL(request.url);
  const attachment = wantsPdfAttachment(url);
  if (wantsReprintAudit(url)) {
    const actorName = (user.displayName || user.name || "Shanah City").trim();
    const reason = attachment ? "Downloaded the original batch PDF." : "Opened the original batch PDF.";
    for (const part of parts) {
      await certificateStore.audit({
        certificateId: part.id,
        action: "reprinted",
        reason,
        actorId: user.id,
        actorName,
      });
    }
  }
  return certificatePdfResponse(bytes, "baby-dedication-service.pdf", attachment);
}

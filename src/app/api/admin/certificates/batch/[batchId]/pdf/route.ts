import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageCertificates } from "@/lib/certificates/access-server";
import { combineCertificatePdfs, renderBabyDedicationPdf } from "@/lib/certificates/pdf";
import {
  certificateAccessResponse,
  certificateHtmlResponse,
  certificatePdfResponse,
  pdfBytesLookValid,
  wantsPdfAttachment,
  wantsReprintAudit,
} from "@/lib/certificates/pdf-response";
import { shouldRenderFreshPdf, stationerySnapshot } from "@/lib/certificates/reprint";
import { batchPdfs, certificateStore } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ batchId: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canManageCertificates(user))) {
    return certificateAccessResponse(request, user ? 403 : 401);
  }
  const { batchId } = await context.params;
  const missing = "That batch was not found.";
  const html = (request.headers.get("accept") || "").includes("text/html");
  if (!/^cbatch-[a-zA-Z0-9_-]{4,40}$/.test(batchId)) {
    return html ? certificateHtmlResponse(missing, 404) : NextResponse.json({ error: missing }, { status: 404 });
  }
  const parts = await batchPdfs(batchId);
  if (!parts.length) {
    return html ? certificateHtmlResponse(missing, 404) : NextResponse.json({ error: missing }, { status: 404 });
  }
  const url = new URL(request.url);
  const pages = await Promise.all(parts.map(async (part) => (
    shouldRenderFreshPdf(part.snapshot.mode, url)
      ? new Uint8Array(await renderBabyDedicationPdf(stationerySnapshot(part.snapshot, url)))
      : part.pdf
  )));
  const bytes = await combineCertificatePdfs(pages);
  if (!pdfBytesLookValid(bytes)) {
    return certificatePdfResponse(bytes, "baby-dedication-service.pdf", false, request);
  }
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
  const response = certificatePdfResponse(bytes, "baby-dedication-service.pdf", attachment, request);
  const fresh = parts.some((part) => shouldRenderFreshPdf(part.snapshot.mode, url));
  response.headers.set("X-Certificate-Render", fresh ? "fresh-preprinted" : "stored-original");
  return response;
}

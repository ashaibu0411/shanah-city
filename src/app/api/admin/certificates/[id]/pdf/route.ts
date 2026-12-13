import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageCertificates } from "@/lib/certificates/access-server";
import {
  certificateAccessResponse,
  certificateHtmlResponse,
  certificatePdfResponse,
  pdfBytesLookValid,
  wantsPdfAttachment,
  wantsReprintAudit,
} from "@/lib/certificates/pdf-response";
import { renderBabyDedicationPdf } from "@/lib/certificates/pdf";
import { shouldRenderFreshPdf, stationerySnapshot } from "@/lib/certificates/reprint";
import { certificateStore } from "@/lib/certificates/store";
import { certificateFilename } from "@/lib/certificates/wording";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canManageCertificates(user))) {
    return certificateAccessResponse(request, user ? 403 : 401);
  }
  const { id } = await context.params;
  const record = await certificateStore.findById(id);
  if (!record) {
    const message = "That certificate was not found.";
    if ((request.headers.get("accept") || "").includes("text/html")) return certificateHtmlResponse(message, 404);
    return NextResponse.json({ error: message }, { status: 404 });
  }
  const url = new URL(request.url);
  const fresh = shouldRenderFreshPdf(record.snapshot.mode, url);
  const bytes = fresh
    ? new Uint8Array(await renderBabyDedicationPdf(stationerySnapshot(record.snapshot, url)))
    : new Uint8Array(record.pdf);
  if (!pdfBytesLookValid(bytes)) {
    return certificatePdfResponse(bytes, "certificate.pdf", false, request);
  }
  const attachment = wantsPdfAttachment(url);
  if (wantsReprintAudit(url)) {
    await certificateStore.audit({
      certificateId: record.id,
      action: "reprinted",
      reason: attachment ? "Downloaded the original PDF." : "Opened the original PDF.",
      actorId: user.id,
      actorName: (user.displayName || user.name || "Shanah City").trim(),
    });
  }
  const filename = certificateFilename(record.childName, record.dedicationDate);
  const response = certificatePdfResponse(bytes, filename, attachment, request);
  response.headers.set("X-Certificate-Render", fresh ? "fresh-preprinted" : "stored-original");
  return response;
}

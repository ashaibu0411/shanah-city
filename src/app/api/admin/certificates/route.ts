import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canManageCertificates, certificateSampleOpen } from "@/lib/certificates/access-server";
import { CertificateRuleError, correctBabyDedication, issueBabyDedication, voidBabyDedication } from "@/lib/certificates/issue";
import { searchDirectory } from "@/lib/certificates/directory";
import { combineCertificatePdfs, renderBabyDedicationPdf, renderCalibrationPdf } from "@/lib/certificates/pdf";
import { PAPER_SIZES, PRINT_MODES, type BabyDedicationDraft, type CertificateSnapshot } from "@/lib/certificates/types";
import { certificateFilename, dedicationParagraphs, presentedBy, signatureLines } from "@/lib/certificates/wording";
import { certificateIssueAllowed, parseDraft, validateDraft } from "@/lib/certificates/validate";
import {
  certificateAudits,
  certificateStore,
  currentProfile,
  currentTemplate,
  listCertificates,
  saveProfile,
  saveTemplate,
  searchCertificateDirectory,
} from "@/lib/certificates/store";
import type { PublicMember } from "@/lib/auth-types";

export const dynamic = "force-dynamic";

function actorName(user: PublicMember) {
  return (user.displayName || user.name || "Shanah City").trim();
}

function pdfResponse(bytes: Uint8Array, filename: string) {
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

function newId() {
  return `cert-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function viewer() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

function snapshotPreview(draft: BabyDedicationDraft): CertificateSnapshot {
  return {
    ...draft,
    reference: "PREVIEW",
    version: 0,
    presentedBy: presentedBy(draft),
    paragraphs: dedicationParagraphs(draft),
    signatureLines: signatureLines(draft),
    renderedAt: new Date().toISOString(),
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sample = certificateSampleOpen(process.env.VERCEL_ENV, url.searchParams.get("sample"));
  const user = await viewer();
  if (!sample && (!user || !(await canManageCertificates(user)))) {
    return NextResponse.json({ error: "Certificates are limited to church administrators." }, { status: user ? 403 : 401 });
  }
  if (sample && !user) {
    const template = { version: 1, wording: (await import("@/lib/certificates/types")).DEFAULT_WORDING };
    return NextResponse.json({ certificates: [], template, profile: null, audits: [], sample: true });
  }
  if (!user || !(await canManageCertificates(user))) {
    return NextResponse.json({ error: "Certificates are limited to church administrators." }, { status: 403 });
  }
  const id = url.searchParams.get("id")?.trim() ?? "";
  const template = await currentTemplate();
  if (id) {
    const record = await certificateStore.findById(id);
    if (!record) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
    const audits = await certificateAudits(id);
    return NextResponse.json({
      certificate: {
        id: record.id,
        reference: record.reference,
        version: record.version,
        status: record.status,
        childName: record.childName,
        dedicationDate: record.dedicationDate,
        issuedByName: record.issuedByName,
        issuedAt: record.issuedAt,
        notes: record.notes,
        snapshot: record.snapshot,
        batchId: record.batchId,
      },
      audits,
      template,
    });
  }
  const paper = url.searchParams.get("paper") ?? "letter";
  const mode = url.searchParams.get("mode") ?? "complete";
  const [certificates, profile] = await Promise.all([
    listCertificates(url.searchParams.get("q") ?? ""),
    (PAPER_SIZES as readonly string[]).includes(paper) && (PRINT_MODES as readonly string[]).includes(mode)
      ? currentProfile(paper, mode)
      : currentProfile("letter", "complete"),
  ]);
  return NextResponse.json({ certificates, template, profile });
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const sample = certificateSampleOpen(process.env.VERCEL_ENV, url.searchParams.get("sample"));
  const user = await viewer();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "The certificate request could not be read." }, { status: 400 });
  const action = String(body.action ?? "");
  const previewAction = action === "preview" || action === "preview-batch" || action === "calibration";
  if (sample && !previewAction) {
    return NextResponse.json({ error: "Sample preview does not create a certificate." }, { status: 403 });
  }
  if (!sample && (!user || !(await canManageCertificates(user)))) {
    return NextResponse.json({ error: "Certificates are limited to church administrators." }, { status: user ? 403 : 401 });
  }
  if (!previewAction && (!user || !(await canManageCertificates(user)))) {
    return NextResponse.json({ error: "Certificates are limited to church administrators." }, { status: 403 });
  }
  if (!certificateIssueAllowed(sample) && !previewAction) {
    return NextResponse.json({ error: "Sample preview does not create a certificate." }, { status: 403 });
  }

  try {
    if (action === "directory") {
      if (!user) return NextResponse.json({ hits: [] });
      const query = String(body.query ?? "");
      const people = await searchCertificateDirectory(query);
      return NextResponse.json({ hits: searchDirectory(people, query) });
    }
    if (action === "preview" || action === "calibration") {
      const draft = parseDraft(body.draft);
      if (!draft) return NextResponse.json({ error: "Enter the certificate details." }, { status: 400 });
      if (action === "calibration") {
        const bytes = await renderCalibrationPdf({ paper: draft.paper, alignment: draft.alignment, mode: draft.mode });
        return pdfResponse(bytes, "certificate-calibration.pdf");
      }
      const problem = validateDraft(draft);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
      const bytes = await renderBabyDedicationPdf(snapshotPreview(draft));
      return pdfResponse(bytes, certificateFilename(draft.childName, draft.dedicationDate));
    }
    if (action === "preview-batch") {
      const shared = parseDraft(body.draft);
      const children = Array.isArray(body.children) ? body.children : [];
      if (!shared || !children.length || children.length > 24) {
        return NextResponse.json({ error: "Add the children for this service." }, { status: 400 });
      }
      const parts: Uint8Array[] = [];
      for (const child of children) {
        const draft = parseDraft({ ...(body.draft as object), ...(child as object) });
        if (!draft) return NextResponse.json({ error: "A child entry could not be read." }, { status: 400 });
        const problem = validateDraft(draft);
        if (problem) return NextResponse.json({ error: problem }, { status: 400 });
        parts.push(await renderBabyDedicationPdf(snapshotPreview(draft)));
      }
      return pdfResponse(await combineCertificatePdfs(parts), "baby-dedication-batch-preview.pdf");
    }
    if (!user) return NextResponse.json({ error: "Certificates are limited to church administrators." }, { status: 401 });
    const name = actorName(user);
    if (action === "save-template") {
      const draft = parseDraft({ ...defaultShape(), ...(body.wording ? { wording: body.wording } : {}) });
      if (!draft) return NextResponse.json({ error: "The wording could not be read." }, { status: 400 });
      const saved = await saveTemplate(draft.wording, user.id, name);
      return NextResponse.json({ template: saved });
    }
    if (action === "save-profile") {
      const draft = parseDraft(body.draft);
      if (!draft) return NextResponse.json({ error: "The print settings could not be read." }, { status: 400 });
      const alignment = await saveProfile(draft.paper, draft.mode, draft.alignment, user.id, name);
      return NextResponse.json({ alignment });
    }
    if (action === "issue") {
      const draft = parseDraft(body.draft);
      if (!draft) return NextResponse.json({ error: "Enter the certificate details." }, { status: 400 });
      const result = await issueBabyDedication({
        store: certificateStore,
        draft,
        actorId: user.id,
        actorName: name,
        idempotencyKey: String(body.idempotencyKey ?? ""),
        render: renderBabyDedicationPdf,
        id: newId(),
      });
      return NextResponse.json({ certificate: publicRecord(result.certificate), replayed: result.replayed });
    }
    if (action === "correct") {
      const draft = parseDraft(body.draft);
      if (!draft) return NextResponse.json({ error: "Enter the corrected certificate." }, { status: 400 });
      const result = await correctBabyDedication({
        store: certificateStore,
        certificateId: String(body.certificateId ?? ""),
        draft,
        reason: String(body.reason ?? ""),
        actorId: user.id,
        actorName: name,
        idempotencyKey: String(body.idempotencyKey ?? ""),
        render: renderBabyDedicationPdf,
        id: newId(),
      });
      return NextResponse.json({ certificate: publicRecord(result.certificate), replayed: result.replayed });
    }
    if (action === "void") {
      const result = await voidBabyDedication({
        store: certificateStore,
        certificateId: String(body.certificateId ?? ""),
        reason: String(body.reason ?? ""),
        actorId: user.id,
        actorName: name,
      });
      return NextResponse.json({ certificate: { id: result.id, status: result.status, reference: result.reference } });
    }
    if (action === "batch") {
      const children = Array.isArray(body.children) ? body.children : [];
      const key = String(body.idempotencyKey ?? "").trim();
      if (!key || !children.length || children.length > 24) {
        return NextResponse.json({ error: "Add the children for this service." }, { status: 400 });
      }
      const batchId = `cbatch-${key.slice(0, 12)}`;
      const saved = [];
      for (let index = 0; index < children.length; index += 1) {
        const draft = parseDraft({ ...(body.draft as object), ...(children[index] as object) });
        if (!draft) return NextResponse.json({ error: "A child entry could not be read." }, { status: 400 });
        const result = await issueBabyDedication({
          store: certificateStore,
          draft,
          actorId: user.id,
          actorName: name,
          idempotencyKey: `${key}:${index}`,
          batchId,
          render: renderBabyDedicationPdf,
          id: newId(),
        });
        saved.push(publicRecord(result.certificate));
      }
      return NextResponse.json({ batchId, certificates: saved });
    }
    return NextResponse.json({ error: "That certificate action is not available." }, { status: 400 });
  } catch (error) {
    if (error instanceof CertificateRuleError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("certificate action failed");
    return NextResponse.json({ error: "The certificate could not be prepared." }, { status: 500 });
  }
}

function defaultShape() {
  return {
    childName: "Template",
    dedicationDate: "2026-01-01",
    officiantName: "Apostle Zaq Nombre",
  };
}

function publicRecord(record: { id: string; reference: string; version: number; status: string; childName: string; dedicationDate: string }) {
  return {
    id: record.id,
    reference: record.reference,
    version: record.version,
    status: record.status,
    childName: record.childName,
    dedicationDate: record.dedicationDate,
  };
}

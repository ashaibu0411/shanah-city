import { CERTIFICATE_LAYOUT_VERSION, type BabyDedicationDraft, type CertificateSnapshot } from "@/lib/certificates/types";
import { dedicationParagraphs, makeReference, presentedBy, signatureLines } from "@/lib/certificates/wording";
import { normalizeDraft, validateDraft } from "@/lib/certificates/validate";

export type StoredCertificate = {
  id: string;
  reference: string;
  version: number;
  status: "issued" | "superseded" | "void";
  childName: string;
  dedicationDate: string;
  snapshot: CertificateSnapshot;
  pdf: Uint8Array;
  idempotencyKey: string | null;
  batchId: string | null;
  supersedesId: string | null;
  supersededById: string | null;
  issuedById: string;
  issuedByName: string;
  issuedAt: string;
  notes: string;
};

export type CertificateStore = {
  findIdempotent(key: string): Promise<StoredCertificate | null>;
  findById(id: string): Promise<StoredCertificate | null>;
  insert(record: StoredCertificate): Promise<StoredCertificate>;
  markSuperseded(id: string, supersededById: string): Promise<void>;
  markVoid(id: string, reason: string, actorId: string): Promise<void>;
  audit(entry: { certificateId: string; action: string; reason: string; actorId: string; actorName: string }): Promise<void>;
};

export class CertificateRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CertificateRuleError";
  }
}

function snapshotFor(draft: BabyDedicationDraft, reference: string, version: number): CertificateSnapshot {
  return {
    ...draft,
    reference,
    version,
    presentedBy: presentedBy(draft),
    paragraphs: dedicationParagraphs(draft),
    signatureLines: signatureLines(draft),
    renderedAt: new Date().toISOString(),
    layoutVersion: CERTIFICATE_LAYOUT_VERSION,
  };
}

export async function issueBabyDedication(input: {
  store: CertificateStore;
  draft: BabyDedicationDraft;
  actorId: string;
  actorName: string;
  idempotencyKey: string;
  batchId?: string | null;
  reference?: string;
  version?: number;
  supersedesId?: string | null;
  render: (snapshot: CertificateSnapshot) => Promise<Uint8Array>;
  id: string;
}) {
  const key = input.idempotencyKey.trim();
  if (!key) throw new CertificateRuleError("A retry key is required before a certificate can be issued.");
  const existing = await input.store.findIdempotent(key);
  if (existing) return { certificate: existing, replayed: true };
  const draft = normalizeDraft(input.draft);
  const problem = validateDraft(draft);
  if (problem) throw new CertificateRuleError(problem);
  const requested = input.reference?.trim() ?? "";
  const reference = requested && !/^preview$/i.test(requested)
    ? requested
    : makeReference(draft.dedicationDate, input.id);
  const version = input.version ?? 1;
  const snapshot = snapshotFor(draft, reference, version);
  const pdf = await input.render(snapshot);
  if (pdf.length < 500) throw new CertificateRuleError("The certificate PDF could not be prepared.");
  const record: StoredCertificate = {
    id: input.id,
    reference,
    version,
    status: "issued",
    childName: draft.childName,
    dedicationDate: draft.dedicationDate,
    snapshot,
    pdf,
    idempotencyKey: key,
    batchId: input.batchId ?? null,
    supersedesId: input.supersedesId ?? null,
    supersededById: null,
    issuedById: input.actorId,
    issuedByName: input.actorName,
    issuedAt: new Date().toISOString(),
    notes: draft.notes,
  };
  try {
    const saved = await input.store.insert(record);
    await input.store.audit({
      certificateId: saved.id,
      action: version > 1 ? "reissued" : "issued",
      reason: "",
      actorId: input.actorId,
      actorName: input.actorName,
    });
    return { certificate: saved, replayed: false };
  } catch (error) {
    const raced = await input.store.findIdempotent(key);
    if (raced) return { certificate: raced, replayed: true };
    throw error;
  }
}

export async function correctBabyDedication(input: {
  store: CertificateStore;
  certificateId: string;
  draft: BabyDedicationDraft;
  reason: string;
  actorId: string;
  actorName: string;
  idempotencyKey: string;
  render: (snapshot: CertificateSnapshot) => Promise<Uint8Array>;
  id: string;
}) {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new CertificateRuleError("Enter a reason for this correction.");
  const current = await input.store.findById(input.certificateId);
  if (!current) throw new CertificateRuleError("Certificate not found.");
  if (current.status === "void") throw new CertificateRuleError("A voided certificate cannot be corrected.");
  if (current.status === "superseded") throw new CertificateRuleError("Correct the current certificate, not a superseded copy.");
  const result = await issueBabyDedication({
    store: input.store,
    draft: input.draft,
    actorId: input.actorId,
    actorName: input.actorName,
    idempotencyKey: input.idempotencyKey,
    reference: current.reference,
    version: current.version + 1,
    supersedesId: current.id,
    render: input.render,
    id: input.id,
  });
  if (!result.replayed) {
    await input.store.markSuperseded(current.id, result.certificate.id);
    await input.store.audit({
      certificateId: current.id,
      action: "superseded",
      reason,
      actorId: input.actorId,
      actorName: input.actorName,
    });
    await input.store.audit({
      certificateId: result.certificate.id,
      action: "correction",
      reason,
      actorId: input.actorId,
      actorName: input.actorName,
    });
  }
  return result;
}

export async function voidBabyDedication(input: {
  store: CertificateStore;
  certificateId: string;
  reason: string;
  actorId: string;
  actorName: string;
}) {
  const reason = input.reason.trim();
  if (reason.length < 3) throw new CertificateRuleError("Enter a reason for voiding this certificate.");
  const current = await input.store.findById(input.certificateId);
  if (!current) throw new CertificateRuleError("Certificate not found.");
  if (current.status !== "issued") throw new CertificateRuleError("Only a current certificate can be voided.");
  await input.store.markVoid(input.certificateId, reason, input.actorId);
  await input.store.audit({
    certificateId: input.certificateId,
    action: "void",
    reason,
    actorId: input.actorId,
    actorName: input.actorName,
  });
  return { ...current, status: "void" as const };
}

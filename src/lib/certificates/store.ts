import { prisma } from "@/lib/db";
import type { CertificateStore, StoredCertificate } from "@/lib/certificates/issue";
import type { BabyDedicationDraft, CertificateSnapshot, PrintAlignment } from "@/lib/certificates/types";
import { CERTIFICATE_LAYOUT_VERSION, DEFAULT_WORDING } from "@/lib/certificates/types";
import { clampAlignment } from "@/lib/certificates/paper";

function bytesOf(value: Uint8Array | Buffer) {
  return Buffer.from(value);
}

function snapshotOf(value: unknown): CertificateSnapshot {
  return value as CertificateSnapshot;
}

function toStored(row: {
  id: string;
  reference: string;
  version: number;
  status: string;
  childName: string;
  dedicationDate: string;
  snapshot: unknown;
  pdf: Uint8Array;
  idempotencyKey: string | null;
  batchId: string | null;
  supersedesId: string | null;
  supersededById: string | null;
  issuedById: string;
  issuedByName: string;
  issuedAt: Date;
  notes: string;
}): StoredCertificate {
  const status = row.status === "void" || row.status === "superseded" ? row.status : "issued";
  return {
    id: row.id,
    reference: row.reference,
    version: row.version,
    status,
    childName: row.childName,
    dedicationDate: row.dedicationDate,
    snapshot: snapshotOf(row.snapshot),
    pdf: row.pdf,
    idempotencyKey: row.idempotencyKey,
    batchId: row.batchId,
    supersedesId: row.supersedesId,
    supersededById: row.supersededById,
    issuedById: row.issuedById,
    issuedByName: row.issuedByName,
    issuedAt: row.issuedAt.toISOString(),
    notes: row.notes,
  };
}

export const certificateStore: CertificateStore = {
  async findIdempotent(key) {
    const row = await prisma.certificateRecord.findUnique({ where: { idempotencyKey: key } });
    return row ? toStored(row) : null;
  },
  async findById(id) {
    const row = await prisma.certificateRecord.findUnique({ where: { id } });
    return row ? toStored(row) : null;
  },
  async insert(record) {
    const row = await prisma.certificateRecord.create({
      data: {
        id: record.id,
        type: "baby_dedication",
        reference: record.reference,
        version: record.version,
        status: record.status,
        childName: record.childName,
        dedicationDate: record.dedicationDate,
        officiantName: record.snapshot.officiantName,
        paper: record.snapshot.paper,
        mode: record.snapshot.mode,
        templateVersion: Math.max(
          (await prisma.certificateTemplate.findUnique({ where: { type: "baby_dedication" }, select: { version: true } }))?.version ?? 0,
          CERTIFICATE_LAYOUT_VERSION,
        ),
        snapshot: record.snapshot,
        pdf: bytesOf(record.pdf),
        notes: record.notes,
        idempotencyKey: record.idempotencyKey,
        batchId: record.batchId,
        supersedesId: record.supersedesId,
        issuedById: record.issuedById,
        issuedByName: record.issuedByName,
        issuedAt: new Date(record.issuedAt),
      },
    });
    return toStored(row);
  },
  async markSuperseded(id, supersededById) {
    await prisma.certificateRecord.update({
      where: { id },
      data: { status: "superseded", supersededById },
    });
  },
  async markVoid(id, reason, actorId) {
    await prisma.certificateRecord.update({
      where: { id },
      data: { status: "void", voidReason: reason, voidedById: actorId, voidedAt: new Date() },
    });
  },
  async audit(entry) {
    await prisma.certificateAudit.create({
      data: {
        id: `caudit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        certificateId: entry.certificateId,
        action: entry.action,
        reason: entry.reason,
        actorId: entry.actorId,
        actorName: entry.actorName,
      },
    });
  },
};

export async function currentTemplate() {
  const row = await prisma.certificateTemplate.findUnique({ where: { type: "baby_dedication" } });
  if (!row) return { version: 1, wording: DEFAULT_WORDING };
  const wording = row.wording as BabyDedicationDraft["wording"];
  return { version: row.version, wording: { ...DEFAULT_WORDING, ...wording } };
}

export async function saveTemplate(wording: BabyDedicationDraft["wording"], actorId: string, actorName: string) {
  const existing = await prisma.certificateTemplate.findUnique({ where: { type: "baby_dedication" } });
  const version = (existing?.version ?? 0) + 1;
  const row = await prisma.certificateTemplate.upsert({
    where: { type: "baby_dedication" },
    create: {
      id: "ctpl-baby-dedication",
      type: "baby_dedication",
      version,
      wording,
      updatedAt: new Date(),
      updatedById: actorId,
      updatedByName: actorName,
    },
    update: { version, wording, updatedAt: new Date(), updatedById: actorId, updatedByName: actorName },
  });
  return { version: row.version, wording };
}

export async function currentProfile(paper: string, mode: string): Promise<PrintAlignment> {
  const row = await prisma.certificatePrintProfile.findUnique({ where: { paper_mode: { paper, mode } } });
  return clampAlignment((row?.alignment as PrintAlignment | undefined) ?? undefined);
}

export async function saveProfile(paper: string, mode: string, alignment: PrintAlignment, actorId: string, actorName: string) {
  const saved = clampAlignment(alignment);
  await prisma.certificatePrintProfile.upsert({
    where: { paper_mode: { paper, mode } },
    create: {
      id: `cprint-${paper}-${mode}`,
      paper,
      mode,
      alignment: saved,
      updatedAt: new Date(),
      updatedById: actorId,
      updatedByName: actorName,
    },
    update: { alignment: saved, updatedAt: new Date(), updatedById: actorId, updatedByName: actorName },
  });
  return saved;
}

export async function listCertificates(query: string) {
  const needle = query.trim();
  const rows = await prisma.certificateRecord.findMany({
    where: needle
      ? {
          OR: [
            { childName: { contains: needle, mode: "insensitive" } },
            { reference: { contains: needle, mode: "insensitive" } },
            { officiantName: { contains: needle, mode: "insensitive" } },
            { dedicationDate: { contains: needle } },
          ],
        }
      : undefined,
    orderBy: { issuedAt: "desc" },
    take: 80,
    select: {
      id: true,
      reference: true,
      version: true,
      status: true,
      childName: true,
      dedicationDate: true,
      officiantName: true,
      paper: true,
      mode: true,
      templateVersion: true,
      issuedByName: true,
      issuedAt: true,
      batchId: true,
      supersedesId: true,
      supersededById: true,
      notes: true,
      snapshot: true,
    },
  });
  return rows.map((row) => ({
    ...row,
    issuedAt: row.issuedAt.toISOString(),
    snapshot: snapshotOf(row.snapshot),
  }));
}

export async function certificateAudits(certificateId: string) {
  const rows = await prisma.certificateAudit.findMany({
    where: { certificateId },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

export async function searchCertificateDirectory(query: string) {
  const needle = query.trim();
  if (!needle) return [];
  const people = await prisma.user.findMany({
    where: {
      OR: [
        { name: { contains: needle, mode: "insensitive" } },
        { displayName: { contains: needle, mode: "insensitive" } },
        { family: { some: { name: { contains: needle, mode: "insensitive" } } } },
      ],
    },
    select: {
      id: true,
      name: true,
      displayName: true,
      family: { select: { id: true, name: true, relationship: true } },
    },
    take: 30,
  });
  return people.map((person) => ({
    id: person.id,
    name: person.displayName?.trim() || person.name,
    family: person.family,
  }));
}

export async function batchPdfs(batchId: string) {
  const rows = await prisma.certificateRecord.findMany({
    where: { batchId, status: "issued" },
    orderBy: { childName: "asc" },
    select: { id: true, pdf: true, snapshot: true },
  });
  return rows.map((row) => ({ id: row.id, pdf: new Uint8Array(row.pdf), snapshot: snapshotOf(row.snapshot) }));
}

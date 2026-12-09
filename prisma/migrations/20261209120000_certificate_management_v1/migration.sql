-- Private baby dedication certificates. No public file URLs and no link to member accounts.
CREATE TABLE "CertificateTemplate" (
  "id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "wording" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  CONSTRAINT "CertificateTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CertificateTemplate_type_key" ON "CertificateTemplate"("type");

CREATE TABLE "CertificatePrintProfile" (
  "id" TEXT NOT NULL,
  "paper" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "alignment" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedByName" TEXT NOT NULL,
  CONSTRAINT "CertificatePrintProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CertificatePrintProfile_paper_mode_key" ON "CertificatePrintProfile"("paper", "mode");

CREATE TABLE "CertificateRecord" (
  "id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "childName" TEXT NOT NULL,
  "dedicationDate" TEXT NOT NULL,
  "officiantName" TEXT NOT NULL,
  "paper" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "templateVersion" INTEGER NOT NULL DEFAULT 1,
  "snapshot" JSONB NOT NULL,
  "pdf" BYTEA NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "idempotencyKey" TEXT,
  "batchId" TEXT,
  "supersedesId" TEXT,
  "supersededById" TEXT,
  "issuedById" TEXT NOT NULL,
  "issuedByName" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL,
  "voidReason" TEXT,
  "voidedById" TEXT,
  "voidedAt" TIMESTAMP(3),
  CONSTRAINT "CertificateRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CertificateRecord_reference_version_key" ON "CertificateRecord"("reference", "version");
CREATE UNIQUE INDEX "CertificateRecord_idempotencyKey_key" ON "CertificateRecord"("idempotencyKey");
CREATE INDEX "CertificateRecord_status_issuedAt_idx" ON "CertificateRecord"("status", "issuedAt");
CREATE INDEX "CertificateRecord_childName_idx" ON "CertificateRecord"("childName");
CREATE INDEX "CertificateRecord_batchId_idx" ON "CertificateRecord"("batchId");

CREATE TABLE "CertificateAudit" (
  "id" TEXT NOT NULL,
  "certificateId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "reason" TEXT NOT NULL DEFAULT '',
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CertificateAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CertificateAudit_certificateId_idx" ON "CertificateAudit"("certificateId");

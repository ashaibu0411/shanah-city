import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  certificatePdfDisposition,
  pdfBytesLookValid,
  wantsPdfAttachment,
  wantsReprintAudit,
} from "../src/lib/certificates/pdf-response";

const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
assert.equal(pdfBytesLookValid(pdf), true);
assert.equal(pdfBytesLookValid(new Uint8Array()), false);
assert.equal(pdfBytesLookValid(new TextEncoder().encode("<!DOCTYPE html>")), false);
assert.equal(pdfBytesLookValid(new TextEncoder().encode('{"error":"signed out"}')), false);

const attachment = certificatePdfDisposition('baby-dedication-ama-"\n.pdf', true);
assert.match(attachment, /^attachment;/);
assert.doesNotMatch(attachment, /[\r\n]/);
assert.match(attachment, /filename="baby-dedication-ama-.pdf"/);
assert.match(attachment, /filename\*=UTF-8''/);
const inline = certificatePdfDisposition("baby-dedication-service.pdf", false);
assert.match(inline, /^inline; filename="baby-dedication-service.pdf"/);

const preview = new URL("https://shanahcity.org/api/admin/certificates/cert-1/pdf");
const download = new URL("https://shanahcity.org/api/admin/certificates/cert-1/pdf?download=1&intent=reprint");
const opened = new URL("https://shanahcity.org/api/admin/certificates/batch/cbatch-abc123/pdf?intent=reprint");
assert.equal(wantsPdfAttachment(preview), false);
assert.equal(wantsReprintAudit(preview), false);
assert.equal(wantsPdfAttachment(download), true);
assert.equal(wantsReprintAudit(download), true);
assert.equal(wantsPdfAttachment(opened), false);
assert.equal(wantsReprintAudit(opened), true);

const root = process.cwd();
const viewer = readFileSync(path.join(root, "src/components/certificates/CertificatePdfViewer.tsx"), "utf8");
const single = readFileSync(path.join(root, "src/app/api/admin/certificates/[id]/pdf/route.ts"), "utf8");
const batch = readFileSync(path.join(root, "src/app/api/admin/certificates/batch/[batchId]/pdf/route.ts"), "utf8");
assert.match(viewer, /download: "1"/);
assert.match(viewer, /Open original PDF|Open PDF/);
assert.doesNotMatch(viewer, /void share\(\)/);
assert.doesNotMatch(viewer, /iframe/);
assert.match(single, /certificatePdfResponse/);
assert.match(single, /Content-Type is set in certificatePdfResponse|certificatePdfResponse/);
assert.doesNotMatch(single, /issueBabyDedication/);
assert.match(batch, /certificatePdfResponse/);
assert.match(batch, /action: "reprinted"/);
assert.doesNotMatch(batch, /issueBabyDedication/);
assert.match(single, /canManageCertificates/);
assert.match(batch, /canManageCertificates/);

console.log("certificate download ok");

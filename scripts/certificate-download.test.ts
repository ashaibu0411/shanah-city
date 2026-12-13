import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  canonicalAppUrl,
  isProductionVercelHost,
  shouldCanonicalizeProductionHost,
} from "../src/lib/certificates/app-origin";
import {
  certificateAccessResponse,
  certificateDeniedMessage,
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
assert.equal(certificateDeniedMessage(401), "Sign in again on shanahcity.org to open this certificate.");
assert.equal(certificateDeniedMessage(403), "This account does not have permission to open certificates.");
assert.notEqual(certificateDeniedMessage(401), certificateDeniedMessage(403));
assert.equal(isProductionVercelHost("shanah-city.vercel.app"), true);
assert.equal(isProductionVercelHost("shanah-city-1rhl9ltj3-zaqnombre-9816s-projects.vercel.app"), true);
assert.equal(isProductionVercelHost("shanahcity.org"), false);
assert.equal(isProductionVercelHost("www.shanahcity.org"), false);
assert.equal(isProductionVercelHost("shanah-city-staging.vercel.app"), false);
assert.equal(shouldCanonicalizeProductionHost("shanah-city.vercel.app", "production"), true);
assert.equal(shouldCanonicalizeProductionHost("shanah-city.vercel.app", "preview"), false);
assert.equal(shouldCanonicalizeProductionHost("shanahcity.org", "production"), false);
assert.equal(canonicalAppUrl("/admin/certificates", "?sample=1"), "https://shanahcity.org/admin/certificates?sample=1");

async function assertResponses() {
  const htmlDenied = await certificateAccessResponse(new Request("https://shanah-city.vercel.app/api/admin/certificates/cert-1/pdf", { headers: { accept: "text/html" } }), 401);
  assert.equal(htmlDenied.status, 401);
  assert.match(htmlDenied.headers.get("content-type") || "", /text\/html/);
  const htmlBody = await htmlDenied.text();
  assert.match(htmlBody, /Sign in/);
  assert.match(htmlBody, /shanahcity\.org\/sign-in/);
  assert.doesNotMatch(htmlBody, /\{"error"/);
  const jsonDenied = await certificateAccessResponse(new Request("https://shanahcity.org/api/admin/certificates/cert-1/pdf", { headers: { accept: "*/*" } }), 403);
  assert.equal(jsonDenied.status, 403);
  assert.match(jsonDenied.headers.get("content-type") || "", /json/);
}

assert.match(viewer, /Save to Files/);
assert.match(viewer, /present\("print"\)/);
assert.match(viewer, /credentials: "same-origin"/);
assert.doesNotMatch(viewer, /target="_blank"/);
assert.doesNotMatch(viewer, /iframe/);
const middleware = readFileSync(path.join(root, "src/middleware.ts"), "utf8");
assert.match(middleware, /shouldCanonicalizeProductionHost/);
assert.match(middleware, /!path\.startsWith\("\/api"\)/);
assert.match(single, /certificatePdfResponse/);
assert.match(single, /Content-Type is set in certificatePdfResponse|certificatePdfResponse/);
assert.doesNotMatch(single, /issueBabyDedication/);
assert.match(batch, /certificatePdfResponse/);
assert.match(batch, /action: "reprinted"/);
assert.doesNotMatch(batch, /issueBabyDedication/);
assert.match(single, /canManageCertificates/);
assert.match(batch, /canManageCertificates/);

assertResponses().then(() => {
  console.log("certificate download ok");
}).catch((error) => {
  console.error(error);
  process.exit(1);
});

import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { certificateAccessAllowed } from "../src/lib/certificates/access";
import { searchDirectory, type DirectoryPerson } from "../src/lib/certificates/directory";
import { correctBabyDedication, issueBabyDedication, voidBabyDedication, type CertificateStore, type StoredCertificate } from "../src/lib/certificates/issue";
import { paperPoints, stationerySafeBox } from "../src/lib/certificates/paper";
import { certificateReprintPath, shouldRenderFreshPdf, stationerySnapshot } from "../src/lib/certificates/reprint";
import { combineCertificatePdfs, renderBabyDedicationPdf, renderCalibrationPdf, visibleCertificateLines } from "../src/lib/certificates/pdf";
import { OFFICIAL_LOGO_ASSET } from "../src/lib/certificates/types";
import { certificateIssueAllowed, parseDraft } from "../src/lib/certificates/validate";
import { dedicationParagraphs, defaultDraft, presentationKind } from "../src/lib/certificates/wording";
import { certificateDisplaySize } from "../src/lib/certificates/viewer-fit";

const fittedPhone = certificateDisplaySize({
  pageWidth: 792,
  pageHeight: 612,
  viewportWidth: 320,
  viewportHeight: 180,
  mode: "page",
  userZoom: 1,
});
assert.ok(fittedPhone.width <= 320.1 && fittedPhone.height <= 180.1, "fit page stays inside a short phone viewport");
assert.ok(Math.abs(fittedPhone.width / fittedPhone.height - 792 / 612) < 0.01);
const fittedWidth = certificateDisplaySize({
  pageWidth: 792,
  pageHeight: 612,
  viewportWidth: 390,
  viewportHeight: 200,
  mode: "width",
  userZoom: 1,
});
assert.ok(Math.abs(fittedWidth.width - 390) < 0.1);
assert.ok(fittedWidth.height > 200, "fit width may be taller than the screen");
const once = certificateDisplaySize({
  pageWidth: 792,
  pageHeight: 612,
  viewportWidth: 390,
  viewportHeight: 500,
  mode: "page",
  userZoom: 1,
});
const twice = certificateDisplaySize({
  pageWidth: 792,
  pageHeight: 612,
  viewportWidth: 390,
  viewportHeight: 500,
  mode: "page",
  userZoom: 2,
});
assert.ok(Math.abs(twice.width - once.width * 2) < 0.2, "zoom is applied once");

const logo = readFileSync(path.join(process.cwd(), OFFICIAL_LOGO_ASSET));
assert.equal(logo.readUInt32BE(16), 1024);
assert.equal(logo.readUInt32BE(20), 862);
assert.equal(logo[25], 6, "official logo is a transparent PNG");

assert.equal(certificateAccessAllowed({ seniorPastor: false, admin: false }), false);
assert.equal(certificateAccessAllowed({ seniorPastor: true, admin: false }), true);
assert.equal(certificateAccessAllowed({ seniorPastor: false, admin: true }), true);
assert.equal(certificateIssueAllowed(true), false);
assert.equal(certificateIssueAllowed(false), true);

assert.deepEqual(paperPoints("letter"), { width: 792, height: 612 });
assert.equal(paperPoints("tenByEight").width, 720);
assert.equal(paperPoints("tenByEight").height, 576);
assert.ok(Math.abs(paperPoints("a4").width - (297 / 25.4) * 72) < 0.01);
assert.ok(Math.abs(paperPoints("a4").height - (210 / 25.4) * 72) < 0.01);

const one = defaultDraft(new Date("2026-06-15T18:00:00Z"));
one.childName = "Amara";
one.motherName = "Ruth Boateng";
assert.equal(presentationKind(one), "one-parent");
assert.match(dedicationParagraphs(one).join(" "), /by Ruth Boateng/);
one.fatherName = "Kwame Boateng";
assert.equal(presentationKind(one), "two-parents");
assert.match(dedicationParagraphs(one).join(" "), /Kwame Boateng and Ruth Boateng/);
one.fatherName = "";
one.motherName = "";
one.guardianName = "Elena Boateng";
assert.equal(presentationKind(one), "guardian");

const people: DirectoryPerson[] = [
  { id: "ada-1", name: "Ada Mensah", family: [{ id: "child-1", name: "Kojo Mensah", relationship: "child" }] },
  { id: "ada-2", name: "Ada Mensah", family: [] },
];
const hits = searchDirectory(people, "Ada");
assert.equal(hits.length, 2);
assert.notEqual(hits[0].id, hits[1].id);
assert.equal(searchDirectory(people, "Kojo")[0].familyMemberId, "child-1");
assert.equal(searchDirectory(people, "Mensah").filter((hit) => hit.kind === "child").length, 1);

function memoryStore() {
  const rows = new Map<string, StoredCertificate>();
  const audits: string[] = [];
  const store: CertificateStore = {
    async findIdempotent(key) {
      return [...rows.values()].find((row) => row.idempotencyKey === key) ?? null;
    },
    async findById(id) {
      return rows.get(id) ?? null;
    },
    async insert(record) {
      rows.set(record.id, record);
      return record;
    },
    async markSuperseded(id, supersededById) {
      const row = rows.get(id);
      if (row) rows.set(id, { ...row, status: "superseded", supersededById });
    },
    async markVoid(id) {
      const row = rows.get(id);
      if (row) rows.set(id, { ...row, status: "void" });
    },
    async audit(entry) {
      audits.push(`${entry.action}:${entry.certificateId}:${entry.reason}`);
    },
  };
  return { store, rows, audits };
}

const draft = parseDraft({
  ...defaultDraft(new Date("2026-12-09T18:00:00Z")),
  childName: "Élise Ama",
  motherName: "Ama Serwaa",
  notes: "Private admin note that must stay off the page.",
});
assert.ok(draft);
assert.equal(draft.alignment.offsetXMm, 0);

async function main() {
const memory = memoryStore();
const first = await issueBabyDedication({
  store: memory.store,
  draft,
  actorId: "pastor",
  actorName: "Shanah City",
  idempotencyKey: "issue-1",
  render: renderBabyDedicationPdf,
  id: "cert-1",
});
const replay = await issueBabyDedication({
  store: memory.store,
  draft,
  actorId: "pastor",
  actorName: "Shanah City",
  idempotencyKey: "issue-1",
  render: renderBabyDedicationPdf,
  id: "cert-2",
});
assert.equal(replay.replayed, true);
assert.equal(replay.certificate.id, first.certificate.id);
assert.equal(visibleCertificateLines(first.certificate.snapshot).join("\n").includes("Private admin note"), false);
assert.equal(first.certificate.snapshot.layoutVersion, 3);
assert.equal(/preview/i.test(first.certificate.reference), false);
const guarded = await issueBabyDedication({
  store: memory.store,
  draft,
  actorId: "pastor",
  actorName: "Shanah City",
  idempotencyKey: "issue-preview-label",
  reference: "PREVIEW",
  render: renderBabyDedicationPdf,
  id: "cert-preview",
});
assert.equal(/preview/i.test(guarded.certificate.reference), false);
assert.equal(/preview/i.test(guarded.certificate.snapshot.reference), false);
const printed = visibleCertificateLines(first.certificate.snapshot);
const certifyAt = printed.indexOf("This is to certify that");
const childAt = printed.indexOf("Élise Ama");
const presentationAt = printed.indexOf("Was lovingly presented and dedicated unto the Lord by");
const parentAt = printed.indexOf("Ama Serwaa");
assert.ok(certifyAt >= 0 && certifyAt < childAt && childAt < presentationAt && presentationAt < parentAt);

async function expectPage(bytes: Uint8Array, width: number, height: number) {
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  const size = pdf.getPage(0).getSize();
  assert.ok(Math.abs(size.width - width) < 0.2, `width ${size.width}`);
  assert.ok(Math.abs(size.height - height) < 0.2, `height ${size.height}`);
}

await expectPage(first.certificate.pdf, 792, 612);
const storedComplete = new URL("https://shanahcity.org/api/admin/certificates/cert-1/pdf");
const stationeryRequest = new URL(`https://shanahcity.org${certificateReprintPath("cert-1", first.certificate.snapshot.alignment)}`);
assert.equal(shouldRenderFreshPdf("complete", storedComplete), false);
assert.equal(shouldRenderFreshPdf("complete", stationeryRequest), true);
assert.equal(shouldRenderFreshPdf("preprinted", storedComplete), true);
const reprinted = stationerySnapshot(first.certificate.snapshot, stationeryRequest);
assert.equal(reprinted.mode, "preprinted");
assert.equal(reprinted.reference, first.certificate.reference);
assert.equal(first.certificate.snapshot.mode, "complete");
const stationeryPdf = await renderBabyDedicationPdf(reprinted);
await expectPage(stationeryPdf, 792, 612);
{
  const loadedPdf = await PDFDocument.load(stationeryPdf);
  assert.match((loadedPdf.getKeywords() ?? "").toString(), /preprinted-safe-80x70/);
  const completePdf = await PDFDocument.load(first.certificate.pdf);
  assert.equal(String(completePdf.getKeywords() ?? "").includes("preprinted-safe-80x70"), false);
  const { getDocument: readPdf, GlobalWorkerOptions: worker, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { pathToFileURL: fileUrl } = await import("node:url");
  worker.workerSrc = fileUrl(path.join(process.cwd(), "public/certificates/pdf.worker.min.mjs")).href;
  const safe = stationerySafeBox(792, 612, reprinted.alignment);
  async function inspect(bytes: Uint8Array) {
    const loaded = await readPdf({ data: bytes, isEvalSupported: false }).promise;
    const page = await loaded.getPage(1);
    const items = (await page.getTextContent()).items.flatMap((item) => (
      "str" in item ? [{ str: item.str, x: item.transform[4], y: item.transform[5], w: item.width, h: item.height }] : []
    ));
    const ops = await page.getOperatorList();
    let ctm = [1, 0, 0, 1, 0, 0];
    const stack: number[][] = [];
    const images: { x: number; y: number; w: number; h: number }[] = [];
    const rectangles: { w: number; h: number }[] = [];
    const multiply = (left: number[], right: number[]) => [
      left[0] * right[0] + left[2] * right[1],
      left[1] * right[0] + left[3] * right[1],
      left[0] * right[2] + left[2] * right[3],
      left[1] * right[2] + left[3] * right[3],
      left[0] * right[4] + left[2] * right[5] + left[4],
      left[1] * right[4] + left[3] * right[5] + left[5],
    ];
    ops.fnArray.forEach((fn, index) => {
      const args = ops.argsArray[index] as number[];
      if (fn === OPS.save) stack.push(ctm);
      else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
      else if (fn === OPS.transform) ctm = multiply(ctm, args);
      else if (fn === OPS.paintImageXObject) images.push({ x: ctm[4], y: ctm[5], w: ctm[0], h: ctm[3] });
      else if (fn === OPS.constructPath) {
        const bounds = args[2] as number[] | undefined;
        if (bounds) rectangles.push({ w: bounds[2] - bounds[0], h: bounds[3] - bounds[1] });
      }
    });
    await loaded.destroy();
    return { items, images, rectangles };
  }
  const completeDrawn = await inspect(new Uint8Array(first.certificate.pdf));
  assert.ok(completeDrawn.rectangles.some((rect) => rect.w > 700 && rect.h > 500), "complete certificates keep the full-page ground");
  const stationery = await inspect(new Uint8Array(stationeryPdf));
  assert.equal(stationery.rectangles.some((rect) => rect.w > 500 && rect.h > 200), false, "preprinted certificates do not draw a decorative border");
  assert.ok(stationery.images.length >= 1, "logo is drawn in the generated PDF");
  for (const image of stationery.images) {
    assert.ok(image.x >= safe.left - 1 && image.y >= safe.bottom - 1, "logo is inside the safe area");
    assert.ok(image.x + image.w <= safe.right + 1 && image.y + image.h <= safe.top + 1, "logo stays below the upper safe edge");
  }
  const logo = stationery.images[0];
  assert.ok(612 - (logo.y + logo.h) >= 612 * 0.15 - 1, "logo clears the top 15 percent of the page");
  for (const item of stationery.items) {
    assert.ok(item.x >= safe.left - 1 && item.x + item.w <= safe.right + 1, `${item.str} crosses the side of the safe area`);
    assert.ok(item.y >= safe.bottom - 2 && item.y + item.h <= safe.top + 2, `${item.str} crosses the top or bottom of the safe area`);
  }
  const signs = stationery.items.filter((item) => item.str === "Senior Pastor" || item.str === "Parent");
  assert.ok(signs.length >= 2, "both signature sections are present");
  const longNamePdf = await renderBabyDedicationPdf({
    ...reprinted,
    childName: "Carmiel Jadon Kyeremeh-Dapaah and a longer dedication name",
  });
  const longItems = (await inspect(new Uint8Array(longNamePdf))).items;
  assert.ok(longItems.some((item) => item.str.includes("Carmiel")));
  for (const item of longItems) {
    assert.ok(item.x >= safe.left - 1 && item.x + item.w <= safe.right + 1, `long name crosses the safe area: ${item.str}`);
  }
  assert.match(longItems.map((item) => item.str).join(" "), /Psalm 127:3/);
  const commitment = stationery.items.filter((item) => /faith|knowledge|precious|Christ/.test(item.str));
  assert.ok(commitment.length >= 1);
  assert.ok(commitment.every((item) => item.w <= safe.width));
}
const preprinted = { ...draft, mode: "preprinted" as const, paper: "a4" as const };
const second = await renderBabyDedicationPdf({
  ...first.certificate.snapshot,
  ...preprinted,
  reference: "BD-SAMPLE",
  paragraphs: dedicationParagraphs(preprinted),
});
await expectPage(second, paperPoints("a4").width, paperPoints("a4").height);
const ten = await renderBabyDedicationPdf({ ...first.certificate.snapshot, paper: "tenByEight" });
await expectPage(ten, 720, 576);
const calibration = await renderCalibrationPdf({ paper: "letter", alignment: draft.alignment, mode: "complete" });
await expectPage(calibration, 792, 612);
const longName = { ...draft, childName: "A very long dedication name that must stay on one certificate page without a second sheet" };
const longPdf = await renderBabyDedicationPdf({
  ...first.certificate.snapshot,
  childName: longName.childName,
  paragraphs: dedicationParagraphs(longName),
});
await expectPage(longPdf, 792, 612);
const combined = await combineCertificatePdfs([first.certificate.pdf, second]);
assert.equal((await PDFDocument.load(combined)).getPageCount(), 2);

const corrected = await correctBabyDedication({
  store: memory.store,
  certificateId: first.certificate.id,
  draft: { ...draft, childName: "Élise Ama Serwaa" },
  reason: "Spelling correction",
  actorId: "pastor",
  actorName: "Shanah City",
  idempotencyKey: "correct-1",
  render: renderBabyDedicationPdf,
  id: "cert-3",
});
assert.equal(corrected.certificate.reference, first.certificate.reference);
assert.equal(corrected.certificate.version, 2);
assert.equal(memory.rows.get(first.certificate.id)?.status, "superseded");
await assert.rejects(() => correctBabyDedication({
  store: memory.store,
  certificateId: first.certificate.id,
  draft,
  reason: "Again",
  actorId: "pastor",
  actorName: "Shanah City",
  idempotencyKey: "correct-2",
  render: renderBabyDedicationPdf,
  id: "cert-4",
}));
await voidBabyDedication({
  store: memory.store,
  certificateId: corrected.certificate.id,
  reason: "Issued for the wrong service",
  actorId: "pastor",
  actorName: "Shanah City",
});
assert.equal(memory.rows.get(corrected.certificate.id)?.status, "void");

const out = path.join(process.cwd(), "docs", "certificates", "samples");
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, "baby-dedication-complete-letter.pdf"), first.certificate.pdf);
writeFileSync(path.join(out, "baby-dedication-preprinted-a4.pdf"), second);
const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
const { pathToFileURL } = await import("node:url");
GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(process.cwd(), "public/certificates/pdf.worker.min.mjs")).href;
for (const file of ["baby-dedication-complete-letter.pdf", "baby-dedication-preprinted-a4.pdf"]) {
  const data = new Uint8Array(readFileSync(path.join(out, file)));
  const loaded = await getDocument({ data, isEvalSupported: false }).promise;
  assert.equal(loaded.numPages, 1);
  const page = await loaded.getPage(1);
  const text = (await page.getTextContent()).items.map((item) => ("str" in item ? item.str : "")).join(" ");
  assert.match(text, /BABY DEDICATION/);
  assert.match(text, /Élise Ama/);
  assert.match(text, /Psalm 127:3/);
  assert.equal(text.includes("Private admin note"), false);
  assert.equal(/\bPREVIEW\b/.test(text), false);
  await loaded.destroy();
}
console.log("certificates ok");
}

main();

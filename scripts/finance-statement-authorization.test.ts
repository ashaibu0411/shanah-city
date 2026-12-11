import assert from "node:assert/strict";
import fs from "node:fs";
import { allowsFinanceAction } from "../src/lib/finance-team/roles";
import { assertOwnStatementRequest, STATEMENT_APPROVAL_SENDS, StatementAccessError } from "../src/lib/finance-team/statement-access";
import { canEditChurchEin, normalizeChurchEin } from "../src/lib/finance-team/church-legal";
import { acknowledgmentBody, smsThankYouBody } from "../src/lib/finance-team/acknowledgments";
import { LEGACY_ISSUED_STATEMENT_LANGUAGE } from "../src/lib/finance-team/statements";
import { birthdayPublishResult, validBirthday } from "../src/lib/birthday-center";
import { buildStatementPdf } from "../src/lib/finance-team/exports";
import { PDFDocument, StandardFonts } from "pdf-lib";

const session = { id: "member-ada", email: "ada@example.com", name: "Ada Mensah" };

assert.doesNotThrow(() => assertOwnStatementRequest(session, new URL("http://local/api/profile/giving-statement?kind=year")));
assert.doesNotThrow(() => assertOwnStatementRequest(session, new URL("http://local/api/profile/giving-statement?userId=member-ada&email=ada@example.com&donorKey=member:member-ada")));
for (const url of [
  "http://local/api/profile/giving-statement?userId=member-other",
  "http://local/api/profile/giving-statement?memberId=member-other",
  "http://local/api/profile/giving-statement?donorId=donor-other",
  "http://local/api/profile/giving-statement?member=member-other",
  "http://local/api/profile/giving-statement?email=other@example.com",
  "http://local/api/profile/giving-statement?donorKey=email:other@example.com",
  "http://local/api/profile/giving-statement?donorKey=member:member-other",
  "http://local/api/profile/giving-statement?name=Jordan%20Cole",
]) {
  assert.throws(() => assertOwnStatementRequest(session, new URL(url)), StatementAccessError);
}

const route = fs.readFileSync("src/app/api/profile/giving-statement/route.ts", "utf8");
assert.match(route, /assertOwnStatementRequest\(user, url\)/);
assert.match(route, /id: user\.id/);
assert.equal(route.includes("searchParams.get(\"userId\")"), false);

function allow(roles: Array<"director" | "entry" | "counter" | "reviewer" | "viewer">, extra?: { isSeniorPastor?: boolean; isAdmin?: boolean }) {
  return allowsFinanceAction({
    roles,
    isAdmin: extra?.isAdmin ?? false,
    isSeniorPastor: extra?.isSeniorPastor ?? false,
    action: "statement",
  });
}
assert.equal(allow(["reviewer"]), true);
assert.equal(allow(["director"]), true);
assert.equal(allow([], { isSeniorPastor: true }), true);
assert.equal(allow(["entry"]), false);
assert.equal(allow(["counter"]), false);
assert.equal(allow(["viewer"]), false);
assert.equal(allow([], { isAdmin: true }), false);
assert.equal(STATEMENT_APPROVAL_SENDS, false);

const workspace = fs.readFileSync("src/lib/finance-team/workspace-server.ts", "utf8");
const issue = workspace.slice(workspace.indexOf("export async function issueStatement"), workspace.indexOf("export async function memberStatementForUser"));
assert.match(issue, /assertFinanceAction\(actor, "statement"\)/);
assert.match(issue, /identitySnapshot/);
assert.match(issue, /delivery: "not_sent"/);
assert.doesNotMatch(issue, /sendMail|resend\(|twilio|nodemailer|acknowledgmentBody/);
assert.match(workspace, /correct_statement/);
assert.match(workspace, /save_church_ein/);

assert.equal(canEditChurchEin({ isSeniorPastor: true, roles: [] }), true);
assert.equal(canEditChurchEin({ canManageAccess: true, roles: [] }), true);
assert.equal(canEditChurchEin({ roles: ["director"] }), true);
assert.equal(canEditChurchEin({ roles: ["reviewer"] }), false);
assert.equal(canEditChurchEin({ roles: ["entry"] }), false);
assert.equal(normalizeChurchEin("824763392"), "82-4763392");
assert.equal(normalizeChurchEin("12"), null);
assert.doesNotMatch(LEGACY_ISSUED_STATEMENT_LANGUAGE, /82-4763392/);
assert.match(acknowledgmentBody(), /82-4763392/);
assert.doesNotMatch(smsThankYouBody(), /82-4763392/);
assert.equal(fs.readFileSync("src/lib/site.ts", "utf8").includes("82-4763392"), false);

assert.equal(validBirthday(2, 29), true);
assert.equal(validBirthday(2, 30), false);
assert.equal(birthdayPublishResult("2026-12-10").enabled, false);
assert.equal(birthdayPublishResult("2026-12-10").published, 0);
assert.equal(birthdayPublishResult("2027-01-01").published, 0);
assert.equal(birthdayPublishResult("2027-01-01").enabled, true);

const birthdayRoute = fs.readFileSync("src/app/api/birthday/route.ts", "utf8");
assert.match(birthdayRoute, /requested !== user\.id/);
assert.match(birthdayRoute, /String\(source\.userId\) !== user\.id/);

async function checkPdf() {
const pdf = await buildStatementPdf({
  donorName: "Ada Mensah",
  start: "2026-01-01",
  end: "2026-12-31",
  totalCents: 51000,
  lines: [{ givenOn: "2026-12-06", fundKey: "tithe", method: "check", amountCents: 51000 }],
  language: "Official statement.",
  letterhead: "Shanah City Church, 380 S Potomac Street, Unit 120, Aurora, CO 80012. EIN 82-4763392.",
  generatedOn: "2026-12-10",
  status: "issued",
  format: "summary",
});
assert.ok(pdf.byteLength > 1000);
const measure = await PDFDocument.create();
const font = await measure.embedFont(StandardFonts.Helvetica);
const contentWidth = 612 - 108;
const letterhead = "Shanah City Church, 380 S Potomac Street, Unit 120, Aurora, CO 80012. EIN 82-4763392.";
assert.ok(font.widthOfTextAtSize(letterhead, 9) < contentWidth);
assert.ok(font.widthOfTextAtSize("EIN 82-4763392.", 9) < contentWidth);
}

checkPdf().then(() => console.log("finance-statement-authorization.test.ts OK")).catch((error) => {
  console.error(error);
  process.exit(1);
});

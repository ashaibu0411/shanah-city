import assert from "node:assert/strict";
import { emailMonthRange, knownNoticeSender, parsePaymentNotice, consolidateNotices, type NoticeMessage } from "../src/lib/finance-team/giving-email";
import { emailScanAvailability, givingEmailSameOrigin, givingEmailConfiguration, scanGivingEmail } from "../src/lib/finance-team/giving-email-graph";
import { financeSectionAllowed, allowsFinanceAction, financeReconcileDenyPermission } from "../src/lib/finance-team/roles";
import { financeHref, financeParent } from "../src/lib/finance-team/navigation";

const now = new Date("2027-02-01T07:00:00.000Z");
const month = "2027-01";
const range = emailMonthRange(month, now)!;
assert.deepEqual(range, { start: "2027-01-01T07:00:00.000Z", end: "2027-02-01T07:00:00.000Z" });
assert.equal(emailMonthRange("2026-12", now), null);
assert.equal(emailMonthRange("2027-01", new Date("2027-01-01T06:59:59Z")), null);
assert.equal(emailMonthRange("2027-13", now), null);
assert.equal(emailMonthRange("2027-11", new Date("2027-12-01T07:00:00Z"))?.start, "2027-11-01T06:00:00.000Z");
assert.equal(emailMonthRange("2027-07", new Date("2027-08-01T06:00:00Z"))?.start, "2027-07-01T06:00:00.000Z");
const zelleBody = "Dear Sample,\nWe have successfully deposited the $200.00 payment from SAMPLE ZELLE GIVER (confirmation number 0000012345) into your account (Bellco Credit Union, Business Checking, XXXXX0000).\nThank you for using Zelle.";
const cashBody = "Sample Cash Giver\nToday\nFor Offering\n+$30.00\nTransaction details\nComplete\nPayment received\nPayment between\nRecipient: Shanah City\nSender: Sample Cash Giver\nDeposited to\nCash balance\nTransaction number\n#D-TEST00001\nFees\n$0.93 in added fees";
function message(method: "zelle" | "cashapp", content: string): NoticeMessage {
  const domain = method === "zelle" ? "bellco.org" : "notifications.cash.app";
  const address = method === "zelle" ? `notifications@${domain}` : `noreply@${domain}`;
  return { subject: method === "zelle" ? "We deposited your payment" : "Payment received", from: { emailAddress: { address } }, sender: { emailAddress: { address } }, sentDateTime: "2027-01-02T17:00:00Z", receivedDateTime: "2027-01-02T17:00:03Z", body: { contentType: "text", content }, internetMessageHeaders: [{ name: "Authentication-Results", value: `spf=pass smtp.mailfrom=${domain}; dkim=pass header.d=${domain}; dmarc=pass action=none header.from=${domain}; compauth=pass` }] };
}
const z = message("zelle", zelleBody), c = message("cashapp", cashBody);
const zr = parsePaymentNotice(z, range), cr = parsePaymentNotice(c, range);
assert.equal(zr.kind, "candidate"); assert.equal(cr.kind, "candidate");
if (zr.kind !== "candidate" || cr.kind !== "candidate") throw new Error("Bad fixture");
assert.deepEqual(zr.notice, { method: "zelle", reference: "0000012345", donorName: "SAMPLE ZELLE GIVER", amountCents: 20000, noticeDate: "2027-01-02", feeCents: null, suggestedFund: null, reportedStatus: "Deposited" });
assert.deepEqual(cr.notice, { method: "cashapp", reference: "D-TEST00001", donorName: "Sample Cash Giver", amountCents: 3000, noticeDate: "2027-01-02", feeCents: 93, suggestedFund: "offering", reportedStatus: "Complete" });
assert.equal(parsePaymentNotice({ ...z, receivedDateTime: "2027-01-01T06:59:59Z", sentDateTime: "2027-01-01T06:59:58Z" }, range).kind, "ignored");
assert.equal(parsePaymentNotice({ ...z, sentDateTime: "2027-01-01T06:59:59Z" }, range).kind, "ignored");
assert.equal(parsePaymentNotice({ ...z, receivedDateTime: "2027-02-01T07:00:00Z" }, range).kind, "ignored");
assert.equal(parsePaymentNotice({ ...z, internetMessageHeaders: [] }, range).kind, "review");
assert.equal(parsePaymentNotice({ ...z, internetMessageHeaders: [{ name: "Authentication-Results", value: "dmarc=fail header.from=bellco.org" }] }, range).kind, "review");
assert.equal(parsePaymentNotice({ ...z, internetMessageHeaders: [{ name: "Authentication-Results", value: "dmarc=pass header.from=bellco.org.attacker.test" }] }, range).kind, "review");
assert.equal(parsePaymentNotice({ ...z, internetMessageHeaders: [...z.internetMessageHeaders!, ...z.internetMessageHeaders!] }, range).kind, "review");
assert.equal(knownNoticeSender({ ...z, sender: { emailAddress: { address: "notifications@bellco.org.attacker.test" } } }), null);
assert.equal(parsePaymentNotice({ ...z, body: { contentType: "html", content: zelleBody } }, range).kind, "review");
assert.equal(parsePaymentNotice(message("cashapp", cashBody.replace("Complete", "Pending")), range).kind, "review");
assert.equal(parsePaymentNotice(message("cashapp", cashBody.replace("Recipient: Shanah City", "Recipient: Another organization")), range).kind, "review");
assert.equal(parsePaymentNotice(message("cashapp", cashBody + "\n+$40.00"), range).kind, "review");
assert.equal(parsePaymentNotice(message("cashapp", cashBody.replace("$0.93", "$90.00")), range).kind, "review");
assert.equal(parsePaymentNotice(message("cashapp", cashBody.replace("#D-TEST00001", "")), range).kind, "review");
assert.equal(parsePaymentNotice(message("zelle", zelleBody + "\n" + zelleBody), range).kind, "review");
assert.equal(parsePaymentNotice(message("zelle", "From: stranger\n" + zelleBody), range).kind, "review");
assert.equal(consolidateNotices([zr.notice, zr.notice, cr.notice]).duplicates, 1);
assert.equal(consolidateNotices([zr.notice, { ...zr.notice, amountCents: 1 }, cr.notice]).conflicts, 1);
assert.equal(consolidateNotices([zr.notice, { ...zr.notice, amountCents: 1 }, cr.notice]).candidates.length, 1);
for (const roles of [[], ["viewer"], ["counter"]] as const) assert.equal(financeSectionAllowed({ roles }, "giving-reconciliation"), false);
assert.equal(financeSectionAllowed({ roles: [], canManageAccess: true }, "giving-reconciliation"), false);
assert.equal(financeSectionAllowed({ roles: [], isSeniorPastor: true }, "giving-reconciliation"), true);
for (const roles of [["director"], ["entry"], ["reviewer"]] as const) assert.equal(financeSectionAllowed({ roles }, "giving-reconciliation"), true);
assert.equal(financeSectionAllowed({ roles: ["director"], reconcileDenies: [financeReconcileDenyPermission("reconcile_view")] }, "giving-reconciliation"), false);
assert.equal(allowsFinanceAction({ roles: ["director"], isAdmin: false, reconcileDenies: [financeReconcileDenyPermission("reconcile_preview")], action: "reconcile_preview" }), false);
assert.equal(financeHref("giving-reconciliation"), "/finance/giving-reconciliation");
assert.equal(financeParent("giving-reconciliation").href, "/finance");
const env = { VERCEL_ENV: "production", FINANCE_OUTLOOK_SCAN_ENABLED: "1", FINANCE_OUTLOOK_SCOPE_VERIFIED: "1", FINANCE_OUTLOOK_TENANT_ID: "00000000-0000-0000-0000-000000000001", FINANCE_OUTLOOK_CLIENT_ID: "00000000-0000-0000-0000-000000000002", FINANCE_OUTLOOK_CLIENT_SECRET: "synthetic-only" };
assert.equal(givingEmailConfiguration({ ...env, VERCEL_ENV: "preview" }), null);
assert.equal(givingEmailConfiguration({ ...env, FINANCE_OUTLOOK_SCOPE_VERIFIED: "0" }), null);
assert.equal(givingEmailConfiguration({ ...env, FINANCE_OUTLOOK_SCAN_ENABLED: "0" }), null);
assert.equal(givingEmailConfiguration({ ...env, FINANCE_OUTLOOK_TENANT_ID: "../../attacker" }), null);
assert.equal(emailScanAvailability(env, new Date("2027-01-01T06:59:59Z")).scanStarted, false);
const originRequest = (url: string, origin: string, host: string, marker = "1") => ({ url, headers: new Headers({ origin, host, "x-finance-email-scan": marker }) });
assert.equal(givingEmailSameOrigin(originRequest("http://localhost:3107/api", "http://127.0.0.1:3107", "127.0.0.1:3107"), {}), true);
assert.equal(givingEmailSameOrigin(originRequest("http://localhost:3107/api", "http://evil.invalid", "127.0.0.1:3107"), {}), false);
assert.equal(givingEmailSameOrigin(originRequest("https://shanahcity.org/api", "https://shanahcity.org", "shanahcity.org"), env), true);
assert.equal(givingEmailSameOrigin(originRequest("https://shanahcity.org/api", "https://www.shanahcity.org", "shanahcity.org"), env), false);
assert.equal(givingEmailSameOrigin(originRequest("https://evil.invalid/api", "https://evil.invalid", "evil.invalid"), env), false);
assert.equal(givingEmailSameOrigin(originRequest("https://shanahcity.org/api", "https://shanahcity.org/extra", "shanahcity.org"), env), false);
assert.equal(givingEmailSameOrigin(originRequest("https://shanahcity.org/api", "https://shanahcity.org", "shanahcity.org", "0"), env), false);
const calls: string[] = [];
let badNext = false, failProvider = false;
const mock: typeof fetch = async (input, init) => {
  const url = new URL(String(input)); calls.push(`${init?.method} ${url.origin}${url.pathname}`);
  assert.equal(init?.redirect, "error"); assert.equal(init?.cache, "no-store");
  if (url.hostname === "login.microsoftonline.com") {
    assert.equal(init?.method, "POST"); assert.equal((init?.body as URLSearchParams).get("scope"), "https://graph.microsoft.com/.default");
    return Response.json({ token_type: "Bearer", access_token: "synthetic-token" });
  }
  assert.equal(url.hostname, "graph.microsoft.com"); assert.equal(init?.method, "GET");
  assert.equal((init?.headers as Record<string, string>).Authorization, "Bearer synthetic-token");
  assert.ok(decodeURIComponent(url.pathname).includes("/users/finance@shanahcity.org/"));
  if (failProvider) return new Response("sensitive diagnostic must not escape", { status: 503 });
  if (url.pathname.endsWith("/mailFolders/inbox/messages")) {
    assert.match(url.searchParams.get("$filter")!, /receivedDateTime ge 2027-01-01T07:00:00.000Z/);
    assert.ok(!url.searchParams.get("$select")!.includes("body"));
    return Response.json({ value: [{ ...z, id: "Z1" }, { ...c, id: "C1" }, { ...c, id: "C2" }, { ...c, id: "C2" }, { ...c, id: "bad", subject: "Password reset" }], ...(badNext ? { "@odata.nextLink": "https://attacker.invalid/steal" } : {}) });
  }
  if (url.pathname.endsWith("/Z1")) return Response.json(z);
  if (/\/C[12]$/.test(url.pathname)) return Response.json(c);
  throw new Error("Unexpected message");
};
async function graphTests() {
  await assert.rejects(scanGivingEmail(month, { env: { ...env, VERCEL_ENV: "preview" }, now, fetcher: mock }), /unavailable/);
  await assert.rejects(scanGivingEmail(month, { env, now: new Date("2027-01-01T06:59:59Z"), fetcher: mock }), /unavailable/);
  await assert.rejects(scanGivingEmail("2026-12", { env, now, fetcher: mock }), /invalid-month/);
  assert.equal(calls.length, 0);
  const scan = await scanGivingEmail(month, { env, now, fetcher: mock });
  assert.equal(scan.candidates.length, 2); assert.equal(scan.duplicates, 1); assert.equal(scan.incomplete, false);
  assert.equal(calls.length, 5);
  assert.ok(!JSON.stringify(scan).includes("synthetic-token")); assert.ok(!JSON.stringify(scan).includes("XXXXX0000"));
  badNext = true;
  await assert.rejects(scanGivingEmail(month, { env, now, fetcher: mock }), /provider/);
  assert.ok(!calls.some(call => call.includes("attacker.invalid")));
  failProvider = true;
  await assert.rejects(scanGivingEmail(month, { env, now, fetcher: mock }), /^Error: provider$/);
}
graphTests().then(() => console.log("finance-email-reconciliation.test.ts OK")).catch(error => { console.error(error); process.exitCode = 1; });

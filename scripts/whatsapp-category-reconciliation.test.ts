import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeProviderCategory, whatsAppCategoryBlockReason } from "../src/lib/communications/template-catalog";
import { approvalPatchFromSync, providerSyncOutcome, syncProviderTemplate } from "../src/lib/communications/whatsapp-content";
import { templateDiagnosticMatches } from "../src/lib/communications/whatsapp-test-diagnostics";

const sid = "HX00000000000000000000000000000001";
const payload = { sid, whatsapp: { status: "approved", category: "marketing" } };
const current = { category: "UTILITY", providerCategory: "UTILITY", status: "approved", providerSid: sid, rejectionReason: null, workflowEnabled: false };
const result = providerSyncOutcome({ httpOk: true, payload, providerSid: sid });
assert.equal(result.status, "approved");
assert.equal(result.providerCategory, "MARKETING");
assert.equal(result.syncError, null);
const patch = approvalPatchFromSync(current, result);
assert.equal(patch.providerCategory, "MARKETING");
assert.equal(patch.providerSid, sid);
assert.equal(patch.workflowEnabled, false);
assert.equal(approvalPatchFromSync({ ...current, workflowEnabled: true }, result).workflowEnabled, false);
assert.equal(approvalPatchFromSync(current, { ...result, providerCategory: "UTILITY" }).workflowEnabled, false);
assert.equal(normalizeProviderCategory(" authentication "), "AUTHENTICATION");
assert.equal(normalizeProviderCategory("unknown"), null);
assert.equal(whatsAppCategoryBlockReason("UTILITY", "UTILITY"), null);
for (const actual of ["MARKETING", "AUTHENTICATION", "unknown", null]) assert.ok(whatsAppCategoryBlockReason("UTILITY", actual));
assert.ok(whatsAppCategoryBlockReason("MARKETING", "UTILITY"));
assert.ok(whatsAppCategoryBlockReason("UTILITY", "UTILITY", "network error"));

for (const invalid of [null, { ...payload, sid: "HX00000000000000000000000000000002" }, { sid, status: "approved", category: "utility" }, { sid, whatsapp: { status: "approved" } }, { sid, whatsapp: { status: "approved", category: "unknown" } }]) {
  const failed = providerSyncOutcome({ httpOk: true, payload: invalid, providerSid: sid });
  assert.ok(failed.syncError);
  const saved = approvalPatchFromSync(current, failed);
  assert.equal(saved.status, "approved");
  assert.equal(saved.providerCategory, "UTILITY");
  assert.equal(saved.providerSid, sid);
  assert.equal(saved.recordSync, false);
  assert.equal(saved.workflowEnabled, false);
}
assert.ok(providerSyncOutcome({ httpOk: false, payload, providerSid: sid }).syncError);
const rejected = providerSyncOutcome({ httpOk: true, payload: { sid, whatsapp: { status: "rejected", category: "utility", rejection_reason: "New reason" } }, providerSid: sid });
assert.equal(rejected.status, "rejected");
assert.equal(approvalPatchFromSync({ ...current, status: "rejected", rejectionReason: "Original evidence" }, rejected).rejectionReason, "Original evidence");
const row = { status: "approved", testStatus: "failed", category: "UTILITY", providerCategory: "MARKETING", providerSid: sid };
assert.ok(templateDiagnosticMatches(row, "category_review"));
assert.ok(templateDiagnosticMatches({ ...row, providerCategory: null }, "category_review"));
assert.ok(templateDiagnosticMatches({ ...row, providerCategory: "UTILITY", syncError: "network" }, "category_review"));
assert.equal(templateDiagnosticMatches({ ...row, providerCategory: "UTILITY" }, "category_review"), false);
assert.equal(templateDiagnosticMatches({ ...row, providerCategory: null, providerSid: null }, "category_review"), false);

async function run() {
  let calls = 0;
  const confirmed = await syncProviderTemplate({ providerSid: sid, accountSid: "test-account", authToken: "test-token", fetchImpl: async (url, init) => {
    calls++;
    assert.equal(url, `https://content.twilio.com/v1/Content/${sid}/ApprovalRequests`);
    assert.equal(init?.method ?? "GET", "GET");
    assert.equal(init?.body, undefined);
    return new Response(JSON.stringify(payload), { status: 200 });
  } });
  assert.equal(calls, 1);
  assert.equal(confirmed.providerCategory, "MARKETING");
  const server = readFileSync("src/lib/communications/whatsapp-content-server.ts", "utf8");
  const sync = server.slice(server.indexOf("export async function syncWhatsAppContentDraft"), server.indexOf("export async function setWhatsAppWorkflow"));
  assert.match(sync, /requireEditor\(userId\)/);
  assert.match(sync, /updatedAt: current.updatedAt/);
  assert.match(sync, /syncProviderTemplate\(/);
  assert.doesNotMatch(sync, /requestProviderTemplate\(|postTwilioMessage\(|workflowEnabled: true|testStatus:/);
  const controlled = readFileSync("src/lib/communications/whatsapp-controlled-test-server.ts", "utf8");
  assert.match(controlled, /const live = await syncProviderTemplate/);
  assert.match(controlled, /liveCategoryBlock \|\| live.status !== "approved"/);
  assert.ok(controlled.indexOf("const live = await syncProviderTemplate") < controlled.indexOf("const reservation = await prisma.\$transaction"));
  console.log("whatsapp-category-reconciliation.test.ts OK");
}
void run().catch(error => { console.error(error); process.exitCode = 1; });

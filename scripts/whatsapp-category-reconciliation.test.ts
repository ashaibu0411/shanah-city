import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canAuthorizePreparedUtilitySubmission, catalogTemplate, normalizeProviderCategory, whatsAppCategoryBlockReason, whatsAppSubmissionIssues, WHATSAPP_TEMPLATE_CATALOG, WORKFLOW_REGISTRY } from "../src/lib/communications/template-catalog";
import { approvalPatchFromSync, providerSyncOutcome, requestProviderTemplate, syncProviderTemplate } from "../src/lib/communications/whatsapp-content";
import { approvedReplacement, preparedUtilityReplacement, templateDiagnosticMatches } from "../src/lib/communications/whatsapp-test-diagnostics";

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

const kids = catalogTemplate("kids_checkin_confirmation_v3");
const leadership = catalogTemplate("leadership_notice_v2");
assert.ok(kids && leadership);
assert.equal(WHATSAPP_TEMPLATE_CATALOG.length, 20);
assert.equal(new Set(WHATSAPP_TEMPLATE_CATALOG.map(t => t.key)).size, 20);
assert.equal(kids.category, "UTILITY");
assert.equal(leadership.category, "UTILITY");
assert.ok(kids.submissionHeld && leadership.submissionHeld);
assert.equal(whatsAppSubmissionIssues(kids), null);
assert.equal(whatsAppSubmissionIssues(leadership), null);
assert.doesNotMatch(kids.body, /https?:|\{\{|pickup code|child name|diagnos|medical/i);
assert.deepEqual(kids.samples, {});
assert.match(leadership.body, /Your requested reminder for leadership notice \{\{1\}\}, dated \{\{2\}\}/);
assert.equal(WORKFLOW_REGISTRY.some(w => [kids.workflow, leadership.workflow].includes(w.key)), false);
assert.ok(catalogTemplate("kids_checkin_confirmation"));
assert.ok(catalogTemplate("kids_checkin_confirmation_v2"));
assert.ok(catalogTemplate("kids_ready_for_pickup"));
assert.ok(catalogTemplate("kids_ready_for_pickup_v2"));
const drafts = [kids, leadership].map(seed => ({ ...seed, status: "draft", providerSid: null }));
assert.equal(preparedUtilityReplacement("kids_checkin_confirmation", drafts), kids.key);
assert.equal(preparedUtilityReplacement("kids_checkin_confirmation_v2", drafts), kids.key);
assert.equal(preparedUtilityReplacement("leadership_notice", drafts), leadership.key);
assert.equal(preparedUtilityReplacement("kids_ready_for_pickup", drafts), null);
assert.equal(preparedUtilityReplacement("leadership_notice", [{ ...drafts[1], providerSid: sid }]), null);
assert.equal(preparedUtilityReplacement("leadership_notice", [{ ...drafts[1], submissionHeld: false }]), null);
assert.equal(approvedReplacement("kids_ready_for_pickup", [{ key: "kids_ready_for_pickup_v2", status: "approved" }]), "kids_ready_for_pickup_v2");

async function run() {
  for (const template of [kids, leadership]) {
    const result = await requestProviderTemplate({ template, accountSid: "test-account", authToken: "test-token", fetchImpl: async () => { throw Error("Held replacement must never contact Twilio"); } });
    assert.equal(result.submitted, false);
    assert.equal(result.status, "draft");
    assert.equal(result.providerSid, null);
  }
  // Explicit authorization is scoped to the two exact reviewed drafts and the Senior Pastor.
  for (const template of [kids, leadership]) {
    assert.equal(canAuthorizePreparedUtilitySubmission(template.key, "senior_pastor", false), false);
    for (const role of ["admin", "leader", "member", "guest"]) assert.equal(canAuthorizePreparedUtilitySubmission(template.key, role, true), false);
    assert.equal(canAuthorizePreparedUtilitySubmission(template.key, "senior_pastor", true), true);
    const calls: string[] = [];
    const approved = await requestProviderTemplate({ template, accountSid: "test-account", authToken: "test-token", authorizePreparedUtilitySubmission: true,
      onContentCreated: async value => { assert.equal(value, sid); calls.push("persist"); },
      fetchImpl: async (url, init) => {
        assert.equal(init?.method, "POST");
        if (url === "https://content.twilio.com/v1/Content") {
          calls.push("create");
          const data = JSON.parse(String(init?.body));
          assert.equal(data.friendly_name, template.key);
          assert.equal(data.types["twilio/text"].body, template.body);
          return new Response(JSON.stringify({ sid }), { status: 201 });
        }
        assert.equal(url, `https://content.twilio.com/v1/Content/${sid}/ApprovalRequests/whatsapp`);
        assert.deepEqual(JSON.parse(String(init?.body)), { name: template.key, category: "UTILITY" });
        calls.push("approval");
        return new Response(JSON.stringify({ sid, whatsapp: { status: "pending" } }), { status: 201 });
      } });
    assert.equal(approved.submitted, true);
    assert.equal(approved.status, "pending");
    assert.equal(approved.providerSid, sid);
    assert.deepEqual(calls, ["create", "persist", "approval"]);
    const changed = await requestProviderTemplate({ template: { ...template, body: "Unreviewed replacement content." }, accountSid: "test-account", authToken: "test-token", authorizePreparedUtilitySubmission: true, fetchImpl: async () => { throw Error("Edited held wording must not contact Twilio"); } });
    assert.equal(changed.submitted, false);
    const tampered = await requestProviderTemplate({ template: { ...template, submissionHeld: false }, accountSid: "test-account", authToken: "test-token", fetchImpl: async () => { throw Error("Removing the hold flag must not contact Twilio"); } });
    assert.equal(tampered.submitted, false);
  }
  const other = catalogTemplate("visitor_service_invitation_v2");
  assert.ok(other?.submissionHeld);
  assert.equal(canAuthorizePreparedUtilitySubmission(other.key, "senior_pastor", true), false);
  const otherResult = await requestProviderTemplate({ template: other, accountSid: "test-account", authToken: "test-token", authorizePreparedUtilitySubmission: true, fetchImpl: async () => { throw Error("Unrelated held draft must not contact Twilio"); } });
  assert.equal(otherResult.submitted, false);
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
  assert.match(controlled, /if \(seed.submissionHeld\) throw new Error/);
  assert.match(server, /if \(seed.submissionHeld\)/);
  assert.match(server, /canAuthorizePreparedUtilitySubmission\(key, access.role, confirmPreparedSubmission\)/);
  assert.match(server, /if \(authorizePreparedUtilitySubmission && current\?\.providerSid\) return syncWhatsAppContentDraft/);
  assert.match(server, /onContentCreated:/);
  const route = readFileSync("src/app/api/admin/communications/route.ts", "utf8");
  assert.match(route, /submitWhatsAppContentDraft\(current.user.id, String\(body.key \?\? ""\), body.confirmPreparedSubmission === true\)/);
  assert.match(server, /if \(enabled && \(!seed \|\| seed.submissionHeld/);
  assert.match(controlled, /const live = await syncProviderTemplate/);
  assert.match(controlled, /liveCategoryBlock \|\| live.status !== "approved"/);
  assert.ok(controlled.indexOf("const live = await syncProviderTemplate") < controlled.indexOf("const reservation = await prisma.\$transaction"));
  console.log("whatsapp-category-reconciliation.test.ts OK");
}
void run().catch(error => { console.error(error); process.exitCode = 1; });

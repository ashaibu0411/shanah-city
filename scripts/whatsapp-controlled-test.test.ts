import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WHATSAPP_TEMPLATE_CATALOG } from "../src/lib/communications/template-catalog";
import {
  controlledTestIdempotencyKey,
  controlledTestPreview,
  controlledTestResultFromDelivery,
  controlledTestSpend,
  maskWhatsAppPhone,
  whatsAppControlledTestGate,
} from "../src/lib/communications/whatsapp-controlled-test";
import { whatsAppTemplateSendGate } from "../src/lib/communications/whatsapp-template-send";

const approvedSid = "HX4c51b1d6d73061620853da90ece26a0f";
const ready = {
  seniorPastor: true,
  templateStatus: "approved",
  providerSid: approvedSid,
  consented: true,
  optedOut: false,
  recipientAuthorized: true,
  confirmSend: true,
  senderConfigured: true,
  samplesValid: true,
  spendAllowed: true,
  duplicate: false,
  confirmResend: false,
};

assert.equal(WHATSAPP_TEMPLATE_CATALOG.length, 18);
assert.equal(new Set(WHATSAPP_TEMPLATE_CATALOG.map((item) => item.key)).size, 18);

assert.equal(maskWhatsAppPhone("+16625550100"), "ending 0100");
assert.equal(controlledTestIdempotencyKey("short"), null);
assert.equal(controlledTestIdempotencyKey("test-key-01"), "test-key-01");
assert.equal(controlledTestResultFromDelivery("delivered"), "passed");
assert.equal(controlledTestResultFromDelivery("read"), "passed");
assert.equal(controlledTestResultFromDelivery("undelivered"), "failed");
assert.equal(controlledTestResultFromDelivery("queued"), "pending");

const finance = WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === "finance_contribution_ack");
assert.ok(finance);
const preview = controlledTestPreview(finance.body, finance.samples);
assert.ok(preview);
assert.match(preview.preview, /\$1\.00/);
assert.equal(controlledTestPreview(finance.body, { "1": "$1.00" }), null);
assert.equal(controlledTestPreview(finance.body, { "1": "pickup code 1234", "2": "https://shanahcity.org/give/receipt?t=example" }), null);

assert.deepEqual(whatsAppControlledTestGate(ready), { ok: true });
assert.equal(whatsAppControlledTestGate({ ...ready, seniorPastor: false }).ok, false);
assert.equal(whatsAppControlledTestGate({ ...ready, templateStatus: "pending" }).ok, false);
assert.equal(whatsAppControlledTestGate({ ...ready, providerSid: null }).ok, false);
assert.equal(whatsAppControlledTestGate({ ...ready, consented: false }).ok, false);
assert.equal(whatsAppControlledTestGate({ ...ready, optedOut: true }).ok, false);
assert.equal(whatsAppControlledTestGate({ ...ready, recipientAuthorized: false }).ok, false);
assert.equal(whatsAppControlledTestGate({ ...ready, confirmSend: false }).ok, false);
assert.equal(whatsAppControlledTestGate({ ...ready, spendAllowed: false }).ok, false);
assert.equal(whatsAppControlledTestGate({ ...ready, duplicate: true }).ok, false);
assert.deepEqual(whatsAppControlledTestGate({ ...ready, duplicate: true, confirmResend: true }), { ok: true });

const blockedSpend = controlledTestSpend({ limitCents: 2500, spentCents: 2500, nextCents: 1 });
assert.equal(blockedSpend.allowed, false);
assert.equal(blockedSpend.reason, "This test would exceed the monthly WhatsApp limit.");
assert.equal(controlledTestSpend({ limitCents: 2500, spentCents: 0, nextCents: 1 }).allowed, true);

const productionGate = whatsAppTemplateSendGate({
  consented: true,
  optedOut: false,
  templateStatus: "approved",
  providerSid: approvedSid,
  workflowEnabled: false,
  testPassed: true,
  senderConfigured: true,
  duplicate: false,
});
assert.equal(productionGate.ok, false);
if (!productionGate.ok) assert.equal(productionGate.reason, "workflow_disabled");

const root = process.cwd();
const route = readFileSync(join(root, "src/app/api/admin/communications/route.ts"), "utf8");
const server = readFileSync(join(root, "src/lib/communications/whatsapp-controlled-test-server.ts"), "utf8");
const ui = readFileSync(join(root, "src/app/admin/communications/template-center.tsx"), "utf8");
const inbox = readFileSync(join(root, "src/lib/communications/whatsapp-inbox.ts"), "utf8");
const css = readFileSync(join(root, "src/app/admin/communications/communications.css"), "utf8");
const workspace = readFileSync(join(root, "src/app/admin/communications/workspace.tsx"), "utf8");

assert.match(route, /sendWhatsAppControlledTest/);
assert.match(route, /prepareWhatsAppControlledTest/);
assert.doesNotMatch(route, /A controlled test needs a separate Senior Pastor authorization/);
assert.match(server, /isSeniorPastorUser/);
assert.match(server, /Only the Senior Pastor can authorize a controlled WhatsApp test/);
assert.match(server, /workflowEnabled: false/);
assert.match(server, /idempotencyKey/);
assert.match(ui, /canRunControlledTest/);
assert.match(ui, /I authorize this one consented recipient/);
assert.match(ui, /Send this one controlled test now/);
assert.match(ui, /Automated workflows stay off/);
assert.match(workspace, /role === "senior_pastor"/);
assert.match(inbox, /recordWhatsAppControlledTestStatus/);
assert.match(css, /\.tmpl-check \{[^}]*min-height: 44px/);
assert.match(css, /\.tmpl-test \.comm-button \{ min-height: 44px; \}/);
assert.doesNotMatch(server, /setWhatsAppWorkflow/);
assert.doesNotMatch(route, /sendPastorTestSms/);

console.log("whatsapp-controlled-test.test.ts OK");

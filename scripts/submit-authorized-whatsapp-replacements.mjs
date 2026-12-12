/**
 * Production-only. Synchronizes existing WhatsApp approvals and submits three
 * authorized replacement templates. It never sends a message, never enables a
 * workflow, and never creates a second Content resource for an existing SID.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Client } = require("pg");

const PRESERVED = {
  kids_checkin_confirmation: "HX4c51b1d6d73061620853da90ece26a0f",
  kids_ready_for_pickup: "HX370224eb46969b3ae944b5dcc07483d0",
  visitor_service_invitation: "HX5806be504a4b4c6772eeee58676bde0c",
};

const REPLACEMENTS = [
  {
    key: "kids_checkin_confirmation_v2",
    ministry: "kids",
    category: "UTILITY",
    title: "Check-in confirmation, version 2",
    body: "Shanah Kids: Your child's check-in is confirmed. View your secure pickup details here: {{1}}. Please keep this information private.",
    samples: { "1": "https://shanahcity.org/kids-pickup/access?t=example" },
  },
  {
    key: "kids_ready_for_pickup_v2",
    ministry: "kids",
    category: "UTILITY",
    title: "Ready for pickup, version 2",
    body: "Shanah Kids: Your child is ready for pickup. View your pickup details here: {{1}}. Please proceed to the Kids Ministry desk.",
    samples: { "1": "https://shanahcity.org/kids-pickup/access?t=example" },
  },
  {
    key: "visitor_service_invitation_v3",
    ministry: "followup",
    category: "MARKETING",
    title: "Optional service invitation, version 3",
    body: "Shanah City invites you to worship with us at our upcoming service. Service details: {{1}}. We look forward to welcoming you!",
    samples: { "1": "https://shanahcity.org/church-site" },
  },
];

function report(payload) {
  console.log(`WHATSAPP_TEMPLATE_REPLACEMENT ${JSON.stringify(payload)}`);
}

function submissionIssue(template) {
  const body = template.body.trim();
  if (/^\{\{\s*\d+\s*\}\}/.test(body) || /\{\{\s*\d+\s*\}\}[^\p{L}\p{N}]*$/u.test(body)) {
    return "variable is at the edge of the message";
  }
  const numbers = [...new Set([...body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((match) => Number(match[1])))].sort((a, b) => a - b);
  if (!numbers.length || numbers[0] !== 1 || numbers.some((value, index) => value !== index + 1)) return "variables are not sequential";
  const words = body.replace(/\{\{\s*\d+\s*\}\}/g, " ").split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  if (words.length < numbers.length * 2 + 1) return "not enough words around the variable";
  for (const token of numbers) {
    const sample = String(template.samples[String(token)] ?? "").trim();
    if (!sample) return "missing sample";
    const url = new URL(sample);
    if (url.protocol !== "https:" || !url.pathname || url.pathname === "/") return "sample is not an https address with a path";
  }
  return null;
}

function interpret(payload) {
  const whatsapp = payload && typeof payload === "object" && payload.whatsapp && typeof payload.whatsapp === "object" ? payload.whatsapp : null;
  const raw = String(whatsapp?.status ?? "").toLowerCase();
  if (!whatsapp || !raw) return { status: null, reason: null };
  if (raw === "approved") return { status: "approved", reason: null };
  if (raw === "rejected") return { status: "rejected", reason: String(whatsapp.rejection_reason || "The provider rejected this template.").slice(0, 500) };
  return { status: "pending", reason: null };
}

const sid = process.env.TWILIO_ACCOUNT_SID ?? "";
const token = process.env.TWILIO_AUTH_TOKEN ?? "";
const databaseUrl = process.env.DATABASE_URL ?? "";
if (process.env.VERCEL_ENV !== "production" || !/^AC[0-9a-f]{32}$/i.test(sid) || token.length < 32 || !databaseUrl) {
  report({ skipped: true, reason: "This submission runs only on the production build." });
  process.exit(0);
}

const auth = `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`;
const client = new Client({ connectionString: databaseUrl, ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false } });

async function twilio(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: { Authorization: auth, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, payload };
}

async function syncRow(row) {
  const read = await twilio(`https://content.twilio.com/v1/Content/${row.providerSid}/ApprovalRequests`, "GET");
  if (!read.ok) {
    await client.query(`UPDATE "WhatsAppContentTemplate" SET "syncError" = $1, "updatedAt" = NOW() WHERE "key" = $2`, ["Twilio did not return an approval status.", row.key]);
    return { key: row.key, action: "sync", syncError: true, providerSid: row.providerSid };
  }
  const interpreted = interpret(read.payload);
  if (!interpreted.status) {
    await client.query(`UPDATE "WhatsAppContentTemplate" SET "syncError" = $1, "updatedAt" = NOW() WHERE "key" = $2`, ["Twilio did not return an approval status.", row.key]);
    return { key: row.key, action: "sync", syncError: true, providerSid: row.providerSid };
  }
  const reason = interpreted.status === "rejected" && row.status === "rejected" && row.rejectionReason ? row.rejectionReason : interpreted.reason;
  const workflowEnabled = interpreted.status === "approved" ? row.workflowEnabled : false;
  await client.query(
    `UPDATE "WhatsAppContentTemplate" SET status = $1, "rejectionReason" = $2, "workflowEnabled" = $3, "syncError" = NULL, "lastSyncedAt" = NOW(), "providerSid" = $4, "updatedAt" = NOW() WHERE "key" = $5`,
    [interpreted.status, reason, workflowEnabled, row.providerSid, row.key],
  );
  return { key: row.key, action: "sync", status: interpreted.status, providerSid: row.providerSid, workflowEnabled };
}

async function submitReplacement(template) {
  const issue = submissionIssue(template);
  if (issue) return { key: template.key, action: "refused", issue };
  const current = await client.query(`SELECT "providerSid", status FROM "WhatsAppContentTemplate" WHERE "key" = $1`, [template.key]);
  const existingSid = current.rows[0]?.providerSid ?? "";
  if (/^HX[0-9a-f]{32}$/i.test(existingSid)) {
    const row = (await client.query(`SELECT "key", "providerSid", status, "rejectionReason", "workflowEnabled" FROM "WhatsAppContentTemplate" WHERE "key" = $1`, [template.key])).rows[0];
    return syncRow(row);
  }
  await client.query(
    `INSERT INTO "WhatsAppContentTemplate" ("key", ministry, category, title, body, samples, status, "workflowEnabled", "testStatus", "updatedBy", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'submitting', false, 'not_tested', 'production-template-replacement', NOW(), NOW())
     ON CONFLICT ("key") DO UPDATE SET status = 'submitting', "updatedAt" = NOW()
     WHERE "WhatsAppContentTemplate"."providerSid" IS NULL`,
    [template.key, template.ministry, template.category, template.title, template.body, JSON.stringify(template.samples)],
  );
  const created = await twilio("https://content.twilio.com/v1/Content", "POST", {
    friendly_name: template.key,
    language: "en",
    variables: template.samples,
    types: { "twilio/text": { body: template.body } },
  });
  const providerSid = created.payload && typeof created.payload.sid === "string" ? created.payload.sid : "";
  if (!created.ok || !/^HX[0-9a-f]{32}$/i.test(providerSid)) {
    const message = String(created.payload?.message ?? "Twilio did not accept this draft.").slice(0, 240);
    await client.query(`UPDATE "WhatsAppContentTemplate" SET status = 'draft', "syncError" = $1, "workflowEnabled" = false, "updatedAt" = NOW() WHERE "key" = $2 AND "providerSid" IS NULL`, [message, template.key]);
    return { key: template.key, action: "create_failed", httpStatus: created.status };
  }
  await client.query(`UPDATE "WhatsAppContentTemplate" SET "providerSid" = $1, "workflowEnabled" = false, "updatedAt" = NOW() WHERE "key" = $2`, [providerSid, template.key]);
  const approval = await twilio(`https://content.twilio.com/v1/Content/${providerSid}/ApprovalRequests/whatsapp`, "POST", {
    name: template.key,
    category: template.category,
  });
  const read = approval.ok ? await twilio(`https://content.twilio.com/v1/Content/${providerSid}/ApprovalRequests`, "GET") : null;
  const interpreted = interpret(read?.payload);
  const status = approval.ok ? interpreted.status ?? "pending" : "draft";
  const reason = status === "rejected" ? interpreted.reason : null;
  await client.query(
    `UPDATE "WhatsAppContentTemplate" SET status = $1, "rejectionReason" = $2, "workflowEnabled" = false, "syncError" = $3, "lastSyncedAt" = NOW(), "testStatus" = 'not_tested', "updatedAt" = NOW() WHERE "key" = $4`,
    [status, reason, approval.ok ? null : "Twilio saved the content but did not accept the approval request.", template.key],
  );
  return { key: template.key, action: "submitted", status, providerSid, category: template.category, httpStatus: approval.status };
}

try {
  await client.connect();
  const existing = await client.query(`SELECT "key", "providerSid", status, "rejectionReason", "workflowEnabled" FROM "WhatsAppContentTemplate" WHERE "providerSid" IS NOT NULL`);
  const synced = [];
  for (const row of existing.rows) {
    if (REPLACEMENTS.some((item) => item.key === row.key)) continue;
    synced.push(await syncRow(row));
  }
  const submitted = [];
  for (const template of REPLACEMENTS) submitted.push(await submitReplacement(template));
  const preserved = await client.query(`SELECT "key", "providerSid", status, "workflowEnabled" FROM "WhatsAppContentTemplate" WHERE "key" = ANY($1::text[])`, [Object.keys(PRESERVED)]);
  const preservedOk = preserved.rows.every((row) => PRESERVED[row.key] === row.providerSid && row.workflowEnabled === false);
  report({
    synced: synced.map((row) => ({ key: row.key, status: row.status ?? null, syncError: Boolean(row.syncError), providerSid: row.providerSid })),
    submitted,
    preservedOriginalSids: preservedOk,
    workflowsEnabled: synced.filter((row) => row.workflowEnabled).length + submitted.filter((row) => row.workflowEnabled).length,
  });
} catch (error) {
  report({ error: error instanceof Error ? error.message : "submission failed" });
} finally {
  await client.end().catch(() => null);
}

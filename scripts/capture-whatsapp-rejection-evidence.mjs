/**
 * Read-only capture of three rejected WhatsApp approval records.
 * It never creates Content, never submits a template, and never updates the original rows.
 */
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";

const require = createRequire(import.meta.url);
const { Client } = require("pg");

const TARGETS = [
  {
    key: "kids_checkin_confirmation",
    providerSid: "HX4c51b1d6d73061620853da90ece26a0f",
  },
  {
    key: "kids_ready_for_pickup",
    providerSid: "HX370224eb46969b3ae944b5dcc07483d0",
  },
  {
    key: "visitor_service_invitation",
    providerSid: "HX5806be504a4b4c6772eeee58676bde0c",
  },
];

function sanitize(value) {
  if (!value || typeof value !== "object") return value;
  const copy = JSON.parse(JSON.stringify(value));
  const hidden = new Set(["account_sid", "auth_token", "password", "secret"]);
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    for (const key of Object.keys(node)) {
      if (hidden.has(key.toLowerCase())) delete node[key];
      else walk(node[key]);
    }
  };
  walk(copy);
  return copy;
}

function finish(report) {
  console.log(`REJECTION_EVIDENCE ${JSON.stringify(report)}`);
}

const sid = process.env.TWILIO_ACCOUNT_SID ?? "";
const token = process.env.TWILIO_AUTH_TOKEN ?? "";
const databaseUrl = process.env.DATABASE_URL ?? "";
if (!/^AC[0-9a-f]{32}$/i.test(sid) || token.length < 32 || !databaseUrl) {
  finish({ skipped: true, reason: "Twilio or database credentials are not available to this command." });
  process.exit(0);
}

const auth = `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`;
const client = new Client({ connectionString: databaseUrl, ssl: databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: false } });

try {
  await client.connect();
  for (const target of TARGETS) {
    const sources = [
      ["approval", `https://content.twilio.com/v1/Content/${target.providerSid}/ApprovalRequests`],
      ["approval-whatsapp", `https://content.twilio.com/v1/Content/${target.providerSid}/ApprovalRequests/whatsapp`],
      ["content", `https://content.twilio.com/v1/Content/${target.providerSid}`],
    ];
    for (const [source, url] of sources) {
      let httpStatus = 0;
      let payload = null;
      try {
        const response = await fetch(url, { headers: { Authorization: auth } });
        httpStatus = response.status;
        payload = sanitize(await response.json().catch(() => null));
      } catch (error) {
        payload = { readError: error instanceof Error ? error.message : "read failed" };
      }
      const existing = await client.query(
        `SELECT "id" FROM "WhatsAppTemplateRejectionEvidence" WHERE "templateKey" = $1 AND "providerSid" = $2 AND "source" = $3 AND "payload" = $4::jsonb LIMIT 1`,
        [target.key, target.providerSid, source, JSON.stringify(payload)],
      );
      if (existing.rowCount === 0) {
        await client.query(
          `INSERT INTO "WhatsAppTemplateRejectionEvidence" ("id", "templateKey", "providerSid", "source", "httpStatus", "payload") VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
          [randomUUID(), target.key, target.providerSid, source, httpStatus, JSON.stringify(payload)],
        );
      }
      const whatsapp = payload && typeof payload === "object" && payload.whatsapp && typeof payload.whatsapp === "object" ? payload.whatsapp : payload;
      finish({
        key: target.key,
        source,
        httpStatus,
        status: whatsapp?.status ?? null,
        rejectionReason: whatsapp?.rejection_reason ?? null,
        category: whatsapp?.category ?? null,
        name: whatsapp?.name ?? null,
        contentType: whatsapp?.content_type ?? null,
        preservedSid: true,
      });
    }
  }
} catch (error) {
  finish({ error: error instanceof Error ? error.message : "capture failed" });
} finally {
  await client.end().catch(() => null);
}

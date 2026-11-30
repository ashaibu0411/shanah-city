/**
 * Production Connect notification verification (no secrets in stdout).
 * Loads CRON_SECRET from .env.production.local when present.
 *
 * Usage:
 *   node scripts/verify-production-guest-connect.mjs
 *   node scripts/verify-production-guest-connect.mjs --retry-guest guest-1796055873699-t4rmw
 */
import { existsSync, readFileSync } from "node:fs";

const PRODUCTION_URL = (
  process.env.PRODUCTION_APP_URL?.trim() || "https://shanah-city.vercel.app"
).replace(/\/$/, "");

function loadEnvFile(path, keys) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (keys && !keys.has(key)) continue;
    process.env[key] = trimmed.slice(eq + 1).trim();
  }
}

loadEnvFile(".env.production.local", new Set(["CRON_SECRET"]));

const retryGuest = process.argv.includes("--retry-guest")
  ? process.argv[process.argv.indexOf("--retry-guest") + 1]?.trim()
  : null;

async function postSyntheticGuest() {
  const stamp = Date.now();
  const body = {
    name: "QA Connect Verification",
    email: `qa-connect-${stamp}@example.invalid`,
    phone: "+1 (555) 555-0199",
    visitDate: new Date().toISOString().slice(0, 10),
    serviceTime: "sunday-1030",
    isFirstVisit: true,
    notes: "Authorized production notification verification (synthetic).",
  };
  const res = await fetch(`${PRODUCTION_URL}/api/guests`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 500) };
  }
  return { status: res.status, ok: res.ok, body: json, syntheticEmail: body.email };
}

async function health() {
  const res = await fetch(`${PRODUCTION_URL}/api/health`);
  const json = await res.json().catch(() => ({}));
  return { status: res.status, push: json.push, ok: json.ok };
}

async function cronRetry(guestId) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return { skipped: true, reason: "CRON_SECRET not loaded (.env.production.local)" };
  }
  const url = `${PRODUCTION_URL}/api/cron/guest-connect-retry?guestId=${encodeURIComponent(guestId)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 500) };
  }
  if (json.deliveries) {
    json.deliveries = json.deliveries.map((d) => ({
      channel: d.channel,
      status: d.status,
      errorMessage: d.errorMessage?.slice(0, 120) ?? null,
    }));
  }
  return { status: res.status, ok: res.ok, body: json };
}

const out = { productionUrl: PRODUCTION_URL, at: new Date().toISOString() };
out.health = await health();
if (retryGuest) {
  out.cronRetry = await cronRetry(retryGuest);
} else {
  out.newSubmission = await postSyntheticGuest();
  const guestId = out.newSubmission.body?.guest?.id ?? out.newSubmission.body?.id;
  if (guestId) {
    await new Promise((r) => setTimeout(r, 2500));
    out.cronRetry = await cronRetry(guestId);
  }
}
console.log(JSON.stringify(out, null, 2));
/**
 * Creates short-lived DB sessions for local Follow Up V2 screenshot capture.
 * Uses production DATABASE_URL from .env.production.local (read-only QA use).
 * Writes data/follow-up-v2-qa-sessions.json (gitignored).
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const LEADER_USER_ID = "user-1786578251521";
const WORKER_USER_ID = "user-1789436904003";

function unquote(value: string) {
  const v = value.trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    return v.slice(1, -1);
  }
  return v;
}

function loadProductionDatabaseUrl() {
  const path = ".env.production.local";
  if (!existsSync(path)) {
    throw new Error(".env.production.local required for DATABASE_URL.");
  }
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (key === "DATABASE_URL") {
      process.env.DATABASE_URL = unquote(trimmed.slice(eq + 1));
      return;
    }
  }
  throw new Error("DATABASE_URL missing in .env.production.local");
}

async function createQaSession(userId: string) {
  const { createSession } = await import("../src/lib/stores/auth-db");
  return createSession(userId);
}

async function main() {
  loadProductionDatabaseUrl();
  const leader = await createQaSession(LEADER_USER_ID);
  const worker = await createQaSession(WORKER_USER_ID);
  const outDir = join(process.cwd(), "data");
  mkdirSync(outDir, { recursive: true });
  const payload = {
    createdAt: new Date().toISOString(),
    leader: { userId: LEADER_USER_ID, token: leader.token },
    worker: { userId: WORKER_USER_ID, token: worker.token },
  };
  writeFileSync(join(outDir, "follow-up-v2-qa-sessions.json"), JSON.stringify(payload, null, 2));
  console.log("Wrote data/follow-up-v2-qa-sessions.json (tokens not printed).");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
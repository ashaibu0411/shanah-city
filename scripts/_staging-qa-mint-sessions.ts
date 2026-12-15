import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import dotenv from "dotenv";
import { createSession } from "../src/lib/auth-server";
import { assertStagingDatabaseUrl } from "./lib/assert-staging-database";

if (existsSync(".env.staging-database.local")) {
  dotenv.config({ path: ".env.staging-database.local", override: true });
}

const MAP = [
  { key: "assignAdmin", userId: "qa-staging-admin", email: "qa-staging-admin@shanah-city-qa.invalid" },
  { key: "followUpLeader", userId: "qa-staging-follow-leader", email: "qa-staging-follow-leader@shanah-city-qa.invalid" },
  { key: "followUpWorker", userId: "qa-staging-follow-worker", email: "qa-staging-follow-worker@shanah-city-qa.invalid" },
  { key: "seniorPastor", userId: "qa-staging-follow-worker", email: "qa-staging-follow-worker@shanah-city-qa.invalid" },
] as const;

async function main() {
  assertStagingDatabaseUrl();
  const sessions = [];
  for (const row of MAP) {
    const session = await createSession(row.userId);
    sessions.push({ key: row.key, email: row.email, cookie: session.token });
  }
  const out = { createdAt: new Date().toISOString(), sessions };
  const dataDir = join(process.cwd(), "data");
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(join(dataDir, "staging-qa-session-cookies.json"), JSON.stringify(out, null, 2));
  writeFileSync(
    join(dataDir, "follow-up-v2-qa-sessions.json"),
    JSON.stringify(
      {
        createdAt: out.createdAt,
        leader: { userId: "qa-staging-follow-leader", token: sessions.find((s) => s.key === "followUpLeader")?.cookie },
        worker: { userId: "qa-staging-follow-worker", token: sessions.find((s) => s.key === "followUpWorker")?.cookie },
      },
      null,
      2,
    ),
  );
  console.log("Wrote staging-qa-session-cookies.json and follow-up-v2-qa-sessions.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
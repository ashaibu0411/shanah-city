/**
 * Provision synthetic QA users on staging DB and mint session cookies (gitignored output).
 * Requires: .env.staging-database.local
 */
import { spawnSync } from "node:child_process";

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run("npx", ["tsx", "scripts/_staging-qa-provision-db.ts"]);
run("npx", ["tsx", "scripts/_staging-qa-mint-sessions.ts"]);
console.log("QA provision complete.");
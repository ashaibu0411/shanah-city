// Isolated QA branch only. Never build or deploy an application from this branch.
const { spawnSync } = require("node:child_process");
const env = process.env;
const expected = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_PROJECT_ID: "prj_az3VbB3GI1BDSQEA1KC1dBwVKRfm",
  VERCEL_PROJECT_NAME: "shanah-city-staging",
  VERCEL_GIT_COMMIT_REF: "codex/vision-ai-staging-verification",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED: "1",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY: "1",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED: "0",
  VISION_MEETING_REQUIRE_STORE_ID: "1",
};
const missing = Object.keys(expected).filter(key => env[key] !== expected[key]);
for (const key of ["ASK_SHEPHERD_AI_API_KEY", "VISION_MEETING_BLOB_READ_WRITE_TOKEN", "VISION_MEETING_BLOB_STORE_ID"]) {
  if (!env[key]?.trim()) missing.push(key);
}
if (missing.length) {
  console.error("QA_GUARD_BLOCKED " + missing.join(" "));
  process.exit(1);
}
console.log("QA_GUARD_PASSED");
const childEnv = { ...expected, NODE_ENV: "production", PATH: env.PATH, HOME: env.HOME };
for (const key of ["ASK_SHEPHERD_AI_API_KEY", "VISION_MEETING_BLOB_READ_WRITE_TOKEN", "VISION_MEETING_BLOB_STORE_ID"]) {
  childEnv[key] = env[key];
}
const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/vision-meeting-staging-only-qa.ts"], {
  env: childEnv, encoding: "utf8", timeout: 600000, maxBuffer: 1048576,
});
const accepted = /^QA_(?:CONFIG_OK|STORAGE_SHORT_OK|STORAGE_30MIN_OK|STORAGE_60MIN_OK|TRANSCRIPT_OK|DRAFT_OK|COMPLETE|FAILED (?:config|storage_short|storage_30min|storage_60min|transcript|draft)(?: HTTP_[1-5][0-9]{2})?)$/;
const lines = (result.stdout || "").split(/\r?\n/).filter(line => accepted.test(line));
for (const line of lines) console.log(line);
if (result.status === 0 && ["QA_CONFIG_OK","QA_STORAGE_SHORT_OK","QA_STORAGE_30MIN_OK","QA_STORAGE_60MIN_OK","QA_TRANSCRIPT_OK","QA_DRAFT_OK","QA_COMPLETE"].every(line => lines.includes(line))) {
  console.log("QA_PASS_NO_DEPLOY");
} else {
  console.error("QA_FAIL_NO_DEPLOY");
}
// Intentional failure, even if QA passed: no Next build, migration, cron or alias.
process.exit(1);

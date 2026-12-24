// Manual isolated preview build verification. Always exits 1 to prevent an app deployment.
const { spawnSync } = require("node:child_process");
const env = process.env;
const expected = {
  VERCEL: "1", VERCEL_ENV: "preview",
  VERCEL_PROJECT_ID: "prj_az3VbB3GI1BDSQEA1KC1dBwVKRfm",
  VERCEL_PROJECT_NAME: "shanah-city-staging",
  VERCEL_GIT_COMMIT_REF: "codex/vision-meeting-bounded-audio",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED: "1",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY: "1",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED: "0",
  VISION_MEETING_REQUIRE_STORE_ID: "1",
};
const secrets = ["ASK_SHEPHERD_AI_API_KEY", "VISION_MEETING_BLOB_READ_WRITE_TOKEN", "VISION_MEETING_BLOB_STORE_ID"];
const missing = Object.keys(expected).filter(key => env[key] !== expected[key]);
for (const key of secrets) if (!env[key]?.trim()) missing.push(key);
if (missing.length) {
  console.error("QA_LONG_GUARD_BLOCKED " + missing.join(" "));
  process.exit(1);
}
const childEnv = {
  ...expected, NODE_ENV: "production", PATH: env.PATH, HOME: env.HOME,
  ASK_SHEPHERD_AI_TRANSCRIBE_MODEL: "gpt-transcribe", ASK_SHEPHERD_AI_TIMEOUT_MS: "120000",
};
for (const key of secrets) childEnv[key] = env[key];
const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/vision-meeting-long-staging-qa.ts"], {
  env: childEnv, encoding: "utf8", timeout: 25 * 60 * 1000, maxBuffer: 1048576,
});
const allowed = /^QA_LONG_(?:GUARD_OK|(?:STORAGE|TRANSCRIPT|DRAFT)_(?:30|60|120)_OK|COMPLETE|FAILED (?:guard|(?:storage|transcript|draft)_(?:30|60|120))(?: HTTP_[1-5][0-9]{2})?)$/;
const lines = (result.stdout || "").split(/\r?\n/).filter(line => allowed.test(line));
for (const line of lines) console.log(line);
const required = ["QA_LONG_GUARD_OK", "QA_LONG_COMPLETE"];
for (const minutes of [30, 60, 120]) for (const phase of ["STORAGE", "TRANSCRIPT", "DRAFT"]) required.push(`QA_LONG_${phase}_${minutes}_OK`);
if (result.status === 0 && required.every(line => lines.includes(line))) console.log("QA_LONG_PASS_NO_DEPLOY");
else console.error("QA_LONG_FAIL_NO_DEPLOY");
process.exit(1);

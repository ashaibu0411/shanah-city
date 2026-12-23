// NEVER MERGE THIS QA-ONLY COMMIT. Never deploy an application from it.
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const env = process.env;
const expected = {
  VERCEL: "1", VERCEL_ENV: "preview",
  VERCEL_PROJECT_ID: "prj_az3VbB3GI1BDSQEA1KC1dBwVKRfm",
  VERCEL_PROJECT_NAME: "shanah-city-staging",
  VERCEL_GIT_COMMIT_REF: "codex/vision-ai-long-staging-verification",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED: "1",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY: "1",
  ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED: "0",
  VISION_MEETING_REQUIRE_STORE_ID: "1",
};
const required = ["ASK_SHEPHERD_AI_API_KEY", "VISION_MEETING_BLOB_READ_WRITE_TOKEN", "VISION_MEETING_BLOB_STORE_ID"];
const missing = Object.keys(expected).filter(key => env[key] !== expected[key]);
for (const key of required) if (!env[key]?.trim()) missing.push(key);
if (missing.length) { console.error("QA_GUARD_BLOCKED " + missing.join(" ")); process.exit(1); }
console.log("QA_GUARD_PASSED");
const childEnv = { ...expected, NODE_ENV: "production", PATH: env.PATH, HOME: env.HOME };
for (const key of required) childEnv[key] = env[key];
const child = spawn(process.execPath, ["--import", "tsx", "scripts/vision-long-staging-only-qa.ts"], { env: childEnv, stdio: ["ignore", "pipe", "ignore"] });
const seen = new Set();
const accepted = /^QA_(?:CONFIG_OK|COMPLETE|(?:INPUT|DIRECT_UPLOAD|STORAGE|TRANSCRIPT|DRAFT|CLEANUP)_(?:30|60|120)MIN_OK|PART_(?:30|60|120)MIN_[0-9]{2}_OK|FAILED (?:config|input|storage|transcript|draft|cleanup)_(?:0|30|60|120)(?: HTTP_[1-5][0-9]{2})?)$/;
createInterface({ input: child.stdout }).on("line", line => {
  if (accepted.test(line)) { seen.add(line); console.log(line); }
});
const timer = setTimeout(() => child.kill("SIGKILL"), 35 * 60_000);
child.once("error", () => { console.error("QA_FAIL_NO_DEPLOY"); process.exit(1); });
child.once("close", code => {
  clearTimeout(timer);
  const requiredMarkers = ["QA_CONFIG_OK", "QA_COMPLETE",
    ...[30, 60, 120].flatMap(duration => ["INPUT", "DIRECT_UPLOAD", "STORAGE", "TRANSCRIPT", "DRAFT", "CLEANUP"].map(stage => `QA_${stage}_${duration}MIN_OK`)),
  ];
  console.log(code === 0 && requiredMarkers.every(marker => seen.has(marker)) ? "QA_PASS_NO_DEPLOY" : "QA_FAIL_NO_DEPLOY");
  // Intentional failure even after all tests pass: no application build, migration, cron, or alias.
  process.exit(1);
});

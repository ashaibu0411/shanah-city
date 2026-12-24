const { existsSync } = require("node:fs");
const DATABASE = "postgresql://vision_qa:isolated-fixture-only@127.0.0.1:5432/vision_qa";
function assertLocalVisionQA() {
  if (process.env.VISION_MEETING_LOCAL_QA !== "1" || process.env.GITHUB_ACTIONS !== "true" ||
      process.env.VERCEL || process.env.VERCEL_ENV ||
      ["DATABASE_URL", "DIRECT_URL", "DIRECT_DATABASE_URL"].some(key => process.env[key] !== DATABASE) ||
      [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local", ".env.test", ".env.test.local"].some(file => existsSync(file))) {
    throw new Error("Vision meeting browser QA requires a disposable loopback GitHub Actions database and no environment files.");
  }
}
module.exports = { assertLocalVisionQA, DATABASE };
if (require.main === module) {
  assertLocalVisionQA();
  console.log("Isolated Vision QA guard passed.");
}

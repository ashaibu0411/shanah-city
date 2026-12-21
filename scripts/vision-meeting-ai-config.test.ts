import assert from "node:assert/strict";
import {
  isVisionMeetingAIConfigured,
  isVisionMeetingAISyntheticVerificationConfigured,
  visionMeetingAIConfigHint,
} from "../src/lib/vision-meeting-ai";

function resetEnv(snapshot: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

const keys = [
  "ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED",
  "ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED",
  "ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY",
  "ASK_SHEPHERD_AI_API_KEY",
  "OPENAI_API_KEY",
  "VERCEL_ENV",
] as const;
const snapshot = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED = "1";
process.env.ASK_SHEPHERD_AI_API_KEY = "test-key";
process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED = "0";
process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY = "1";
process.env.VERCEL_ENV = "preview";

assert.equal(isVisionMeetingAIConfigured(), false, "runtime gate must remain off before verified flag");
assert.equal(isVisionMeetingAISyntheticVerificationConfigured(), true, "synthetic verification should be allowed in non-production mode");
assert.match(
  visionMeetingAIConfigHint(),
  /Run synthetic verification/,
  "runtime hint should still require explicit verification gate",
);

process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED = "1";
assert.equal(isVisionMeetingAIConfigured(), true, "runtime gate should open after verification flag");

process.env.VERCEL_ENV = "production";
assert.equal(
  isVisionMeetingAISyntheticVerificationConfigured(),
  false,
  "synthetic verification mode must be blocked in production environments",
);

resetEnv(snapshot);
console.log("vision-meeting-ai-config.test.ts OK");

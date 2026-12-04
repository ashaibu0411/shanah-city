/** Submit one shared assessment so the comparison layout can be inspected locally. */
import { readFileSync } from "node:fs";
import path from "node:path";

const manifest = JSON.parse(
  readFileSync(path.join(process.cwd(), ".tmp-marriage-v6", "manifest.json"), "utf8"),
);
for (const [key, value] of Object.entries(manifest.env)) {
  process.env[key] = String(value);
}
process.env.MARRIAGE_E2E_ISOLATED = "1";
delete process.env.DATABASE_URL;
delete process.env.DIRECT_URL;
delete process.env.DIRECT_DATABASE_URL;

async function main() {
  const { MARRIAGE_COUNSELING_CONTENT_VERSION } = await import("../src/lib/marriage-counseling-curriculum");
  const store = await import("../src/lib/stores/marriage-counseling-json");
  const { submitAssessment } = await import("../src/lib/marriage-counseling-server");
  const answers = {
    "faith-prayer": "agree",
    "faith-church": "Weekly worship together",
    "faith-growth": "devotion",
    "faith-giving": "agree",
    "faith-lead": "Prayer and shared leadership in Christ",
  };
  const now = new Date().toISOString();
  for (const key of ["partnerA", "partnerB"] as const) {
    const person = manifest.users[key];
    await store.saveResponse({
      id: `resp-${key}`,
      journeyId: manifest.journeyId,
      moduleId: manifest.moduleId,
      contentVersion: MARRIAGE_COUNSELING_CONTENT_VERSION,
      userId: person.id,
      status: "draft",
      answers,
      lastSavedAt: now,
      submittedAt: undefined,
      revisionGeneration: 0,
    });
    await submitAssessment({ id: person.id, name: person.name, email: `${key}@marriage-v6.local` }, manifest.moduleId);
  }
  console.log("submitted both partners");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

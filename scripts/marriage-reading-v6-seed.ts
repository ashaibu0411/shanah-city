/**
 * Synthetic Marriage Counseling accounts for local layout verification.
 * Isolated JSON files only. Does not read or write production data.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const dir = path.join(root, ".tmp-marriage-v6");
mkdirSync(dir, { recursive: true });
mkdirSync(path.join(dir, "auth"), { recursive: true });

process.env.MARRIAGE_E2E_ISOLATED = "1";
process.env.USE_DATABASE = "0";
delete process.env.DATABASE_URL;
delete process.env.DIRECT_URL;
delete process.env.DIRECT_DATABASE_URL;
process.env.AUTH_DATA_DIR = path.join(dir, "auth");
process.env.MARRIAGE_COUNSELING_DATA_FILE = path.join(dir, "marriage-counseling.json");
process.env.MARRIAGE_PREP_NOTIFICATIONS_FILE = path.join(dir, "notifications.json");
process.env.MARRIAGE_CURRICULUM_DATA_FILE = path.join(dir, "marriage-curriculum.json");
process.env.PASTORAL_ROLES_FILE = path.join(dir, "pastoral-roles.json");

async function main() {
const auth = await import("../src/lib/stores/auth-json");
const { MARRIAGE_CONSENT_VERSION, MARRIAGE_COUNSELING_CONTENT_VERSION } = await import(
  "../src/lib/marriage-counseling-curriculum"
);
const store = await import("../src/lib/stores/marriage-counseling-json");

const password = "marriage-v6-preview";
const people = {
  pastor: { name: "Senior Pastor Preview", email: "pastor.preview@marriage-v6.local" },
  counselor: { name: "Assigned Counselor Preview", email: "counselor.preview@marriage-v6.local" },
  coordinator: { name: "Administrative Coordinator Preview", email: "coordinator.preview@marriage-v6.local" },
  partnerA: { name: "Alex Preview", email: "alex.preview@marriage-v6.local" },
  partnerB: { name: "Blair Preview", email: "blair.preview@marriage-v6.local" },
};

const users: Record<string, { id: string; token: string; name: string }> = {};
for (const [key, person] of Object.entries(people)) {
  const user = await auth.createUser({
    name: person.name,
    email: person.email,
    password,
    campusId: "shanah",
  });
  const session = await auth.createSession(user.id);
  users[key] = { id: user.id, token: session.token, name: person.name };
}

writeFileSync(
  process.env.PASTORAL_ROLES_FILE,
  JSON.stringify({
    seniorPastorUserId: users.pastor.id,
    associatePastorUserId: null,
    updatedAt: new Date().toISOString(),
    updatedBy: users.pastor.id,
    updatedByName: users.pastor.name,
  }),
);

const journey = await store.createJourney({
  coupleLinkId: "",
  programType: "premarital",
  status: "active",
  currentModuleId: "mod-06-faith",
  counselorUserId: users.counselor.id,
  createdBy: users.partnerA.id,
  pairingMode: "journey_invite",
  participantAId: users.partnerA.id,
  participantBId: users.partnerB.id,
  curriculumVersion: MARRIAGE_COUNSELING_CONTENT_VERSION,
});

for (const key of ["partnerA", "partnerB"] as const) {
  await store.upsertConsent({
    journeyId: journey.id,
    userId: users[key].id,
    consentVersion: MARRIAGE_CONSENT_VERSION,
    consentedAt: new Date().toISOString(),
  });
}

const manifest = {
  dir,
  journeyId: journey.id,
  moduleId: "mod-06-faith",
  sessionKey: "session-1-foundations",
  users: Object.fromEntries(
    Object.entries(users).map(([key, user]) => [key, { id: user.id, token: user.token, name: user.name }]),
  ),
  env: {
    MARRIAGE_E2E_ISOLATED: "1",
    USE_DATABASE: "0",
    MARRIAGE_READING_PREVIEW: "1",
    AUTH_DATA_DIR: process.env.AUTH_DATA_DIR,
    MARRIAGE_COUNSELING_DATA_FILE: process.env.MARRIAGE_COUNSELING_DATA_FILE,
    MARRIAGE_PREP_NOTIFICATIONS_FILE: process.env.MARRIAGE_PREP_NOTIFICATIONS_FILE,
    MARRIAGE_CURRICULUM_DATA_FILE: process.env.MARRIAGE_CURRICULUM_DATA_FILE,
    PASTORAL_ROLES_FILE: process.env.PASTORAL_ROLES_FILE,
    MARRIAGE_COUNSELOR_USER_IDS: users.counselor.id,
    MARRIAGE_COUNSELOR_ASSIGNMENT_ADMIN_USER_IDS: users.coordinator.id,
    MARRIAGE_CURRICULUM_ADMIN_USER_IDS: users.pastor.id,
  },
};

writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`seeded journey ${journey.id}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

/**
 * Isolated synthetic couples for Marriage Counseling V7 checks.
 * Writes only under .tmp-marriage-v7. Does not touch production data.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const dir = path.join(root, ".tmp-marriage-v7");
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
process.env.MARRIAGE_SELF_PACED_DATA_FILE = path.join(dir, "marriage-self-paced.json");
process.env.MARRIAGE_SESSION_HOMEWORK_DATA_FILE = path.join(dir, "marriage-homework.json");
process.env.MARRIAGE_CERTIFICATE_DATA_FILE = path.join(dir, "marriage-certificates.json");
process.env.PASTORAL_ROLES_FILE = path.join(dir, "pastoral-roles.json");

async function main() {
  const auth = await import("../src/lib/stores/auth-json");
  const { MARRIAGE_CONSENT_VERSION, MARRIAGE_COUNSELING_CONTENT_VERSION } = await import(
    "../src/lib/marriage-counseling-curriculum"
  );
  const { marriageStore } = await import("../src/lib/stores/marriage-counseling-store");
  const store = marriageStore();
  const { counselorAssignSelfPacedSession, syncSelfPacedReviewsAfterModuleSubmit } = await import(
    "../src/lib/marriage-self-paced-server"
  );
  const password = "marriage-v7-preview";
  const people = {
    pastor: { name: "Senior Pastor Preview", email: "pastor.preview@marriage-v7.local" },
    counselor: { name: "Assigned Counselor Preview", email: "counselor.preview@marriage-v7.local" },
    coordinator: { name: "Administrative Coordinator Preview", email: "coordinator.preview@marriage-v7.local" },
    outsider: { name: "Outside Member Preview", email: "outsider.preview@marriage-v7.local" },
    alex: { name: "Alex Preview", email: "alex.preview@marriage-v7.local" },
    blair: { name: "Blair Preview", email: "blair.preview@marriage-v7.local" },
    casey: { name: "Casey Preview", email: "casey.preview@marriage-v7.local" },
    drew: { name: "Drew Preview", email: "drew.preview@marriage-v7.local" },
    jordan: { name: "Jordan Preview", email: "jordan.preview@marriage-v7.local" },
    riley: { name: "Riley Preview", email: "riley.preview@marriage-v7.local" },
  };

  const users: Record<string, { id: string; token: string; name: string; email: string }> = {};
  for (const [key, person] of Object.entries(people)) {
    const user = await auth.createUser({
      name: person.name,
      email: person.email,
      password,
      campusId: "shanah",
    });
    const session = await auth.createSession(user.id);
    users[key] = { id: user.id, token: session.token, name: person.name, email: person.email };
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

  process.env.MARRIAGE_COUNSELOR_USER_IDS = users.counselor.id;
  process.env.MARRIAGE_COUNSELOR_ASSIGNMENT_ADMIN_USER_IDS = users.coordinator.id;

  const counselor = {
    id: users.counselor.id,
    name: users.counselor.name,
    email: users.counselor.email,
    role: "member" as const,
  };

  async function couple(input: {
    a: keyof typeof users;
    b: keyof typeof users;
    status: "active" | "completed";
  }) {
    const journey = await store.createJourney({
      coupleLinkId: "",
      programType: "premarital",
      status: input.status,
      currentModuleId: "mod-06-faith",
      counselorUserId: users.counselor.id,
      createdBy: users[input.a].id,
      pairingMode: "journey_invite",
      participantAId: users[input.a].id,
      participantBId: users[input.b].id,
      curriculumVersion: MARRIAGE_COUNSELING_CONTENT_VERSION,
    });
    await store.updateJourney(journey.id, { counselingDeliveryMode: "SELF_PACED" });
    for (const key of [input.a, input.b]) {
      await store.upsertConsent({
        journeyId: journey.id,
        userId: users[key].id,
        consentVersion: MARRIAGE_CONSENT_VERSION,
        consentedAt: new Date().toISOString(),
      });
    }
    return journey;
  }

  const ready = await couple({ a: "alex", b: "blair", status: "active" });
  const waiting = await couple({ a: "casey", b: "drew", status: "active" });
  const completed = await couple({ a: "jordan", b: "riley", status: "completed" });

  const sessionKey = "session-1-foundations";
  const moduleId = "mod-06-faith";
  const privateAnswer = "Weekly worship together";
  await counselorAssignSelfPacedSession(counselor, ready.id, sessionKey, [moduleId]);
  await counselorAssignSelfPacedSession(counselor, waiting.id, sessionKey, [moduleId]);

  const now = new Date().toISOString();
  async function submit(journeyId: string, userId: string, id: string) {
    await store.saveResponse({
      id,
      journeyId,
      moduleId,
      contentVersion: MARRIAGE_COUNSELING_CONTENT_VERSION,
      userId,
      status: "submitted",
      answers: { "faith-church": privateAnswer },
      lastSavedAt: now,
      submittedAt: now,
      revisionGeneration: 1,
    });
    await syncSelfPacedReviewsAfterModuleSubmit(journeyId, moduleId);
  }

  await submit(ready.id, users.alex.id, "resp-alex");
  await submit(ready.id, users.blair.id, "resp-blair");
  await submit(waiting.id, users.casey.id, "resp-casey");

  const readyReview = await store.getSelfPacedSessionReview(ready.id, sessionKey);
  if (readyReview?.workflowStatus !== "ready_for_review") {
    throw new Error(`expected ready_for_review, got ${readyReview?.workflowStatus}`);
  }

  const env = {
    MARRIAGE_E2E_ISOLATED: "1",
    USE_DATABASE: "0",
    AUTH_DATA_DIR: process.env.AUTH_DATA_DIR,
    MARRIAGE_COUNSELING_DATA_FILE: process.env.MARRIAGE_COUNSELING_DATA_FILE,
    MARRIAGE_PREP_NOTIFICATIONS_FILE: process.env.MARRIAGE_PREP_NOTIFICATIONS_FILE,
    MARRIAGE_CURRICULUM_DATA_FILE: process.env.MARRIAGE_CURRICULUM_DATA_FILE,
    MARRIAGE_SELF_PACED_DATA_FILE: process.env.MARRIAGE_SELF_PACED_DATA_FILE,
    MARRIAGE_SESSION_HOMEWORK_DATA_FILE: process.env.MARRIAGE_SESSION_HOMEWORK_DATA_FILE,
    MARRIAGE_CERTIFICATE_DATA_FILE: process.env.MARRIAGE_CERTIFICATE_DATA_FILE,
    PASTORAL_ROLES_FILE: process.env.PASTORAL_ROLES_FILE,
    MARRIAGE_COUNSELOR_USER_IDS: users.counselor.id,
    MARRIAGE_COUNSELOR_ASSIGNMENT_ADMIN_USER_IDS: users.coordinator.id,
  };

  writeFileSync(
    path.join(dir, "manifest.json"),
    JSON.stringify(
      {
        dir,
        readyJourneyId: ready.id,
        waitingJourneyId: waiting.id,
        completedJourneyId: completed.id,
        sessionKey,
        moduleId,
        privateAnswer,
        users,
        env,
      },
      null,
      2,
    ),
  );
  console.log(`seeded ready journey ${ready.id}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

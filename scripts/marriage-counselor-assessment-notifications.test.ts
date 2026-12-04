/**
 * Counselor assessment alerts: individual submit, joint review, push retry,
 * bell and hub unread counts, deep links, duplicate suppression, and access denial.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emptyPushDeliveryResult } from "../src/lib/push-delivery-utils";

const dir = mkdtempSync(join(tmpdir(), "marriage-counselor-alerts-"));
process.env.MARRIAGE_E2E_ISOLATED = "1";
process.env.USE_DATABASE = "0";
process.env.MARRIAGE_PREP_PUSH_TEST = "1";
delete process.env.DATABASE_URL;
delete process.env.DIRECT_URL;
delete process.env.DIRECT_DATABASE_URL;
process.env.MARRIAGE_COUNSELING_DATA_FILE = join(dir, "marriage-counseling.json");
process.env.MARRIAGE_PREP_NOTIFICATIONS_FILE = join(dir, "notifications.json");
process.env.MARRIAGE_CURRICULUM_DATA_FILE = join(dir, "marriage-curriculum.json");
process.env.PASTORAL_ROLES_FILE = join(dir, "pastoral-roles.json");
process.env.NEXT_PUBLIC_MARRIAGE_STAGE2 = "0";
process.env.MARRIAGE_HUB_STAGE2_ENABLED = "0";

const counselorId = "counselor-assigned";
const otherCounselorId = "counselor-other";
const pastorId = "pastor-oversight";
const coordinatorId = "coordinator-oversight";
const partnerA = { id: "partner-a", name: "Alex", email: "alex@test.local" };
const partnerB = { id: "partner-b", name: "Blair", email: "blair@test.local" };
process.env.MARRIAGE_COUNSELOR_USER_IDS = `${counselorId},${otherCounselorId}`;

writeFileSync(
  process.env.PASTORAL_ROLES_FILE,
  JSON.stringify({
    seniorPastorUserId: pastorId,
    associatePastorUserId: null,
    updatedAt: new Date().toISOString(),
    updatedBy: "test",
    updatedByName: "Test",
  }),
);

const PRIVATE_ANSWER = "Weekly worship together";
const MODULE_ID = "mod-06-faith";
const ANSWERS: Record<string, string> = {
  "faith-prayer": "agree",
  "faith-church": PRIVATE_ANSWER,
  "faith-growth": "devotion",
  "faith-giving": "agree",
  "faith-lead": "Prayer and shared leadership in Christ",
};

function deliveries() {
  const raw = JSON.parse(readFileSync(process.env.MARRIAGE_COUNSELING_DATA_FILE!, "utf8")) as {
    premaritalReminderDeliveries?: Array<{ kind: string; referenceKey: string }>;
  };
  return raw.premaritalReminderDeliveries ?? [];
}

async function main() {
  const { MARRIAGE_CONSENT_VERSION, MARRIAGE_COUNSELING_CONTENT_VERSION } = await import(
    "../src/lib/marriage-counseling-curriculum"
  );
  const store = (await import("../src/lib/stores/marriage-counseling-store")).marriageStore();
  const notifyStore = await import("../src/lib/stores/marriage-prep-notifications-json");
  const { submitAssessment } = await import("../src/lib/marriage-counseling-server");
  const {
    marriageAssessmentReviewPath,
    notifyCounselorAssessmentSubmitted,
  } = await import("../src/lib/marriage-prep-notification-triggers");
  const {
    setMarriagePrepPushSenderForTests,
    listMarriagePrepNotificationsForViewer,
    assertViewerCanAccessPrepNotification,
    markMarriagePrepNotificationReadForViewer,
    markAllMarriagePrepNotificationsReadForViewer,
  } = await import("../src/lib/marriage-prep-notifications-server");
  const { getMarriagePrepBellItems } = await import("../src/lib/marriage-prep-notification-bell");
  const { getAppNotifications } = await import("../src/lib/notification-server");
  const { buildCounselorSessionReviewWorkspace } = await import(
    "../src/lib/marriage-session-review-workspace"
  );
  const { getCounselorJourneyDetail } = await import("../src/lib/marriage-counseling-counselor-server");

  const counselor = { id: counselorId, name: "Counselor", email: "counselor@test.local" };
  const other = { id: otherCounselorId, name: "Other", email: "other@test.local" };
  const stranger = { id: "stranger", name: "Stranger", email: "stranger@test.local" };
  const pastor = { id: pastorId, name: "Pastor", email: "pastor@test.local" };

  let pushCalls = 0;
  setMarriagePrepPushSenderForTests(async () => {
    pushCalls += 1;
    if (pushCalls === 1) return { ...emptyPushDeliveryResult(true), failedUsers: 1 };
    return { ...emptyPushDeliveryResult(true), sent: 1, deliveredUsers: 1 };
  });

  const journey = await store.createJourney({
    coupleLinkId: "",
    programType: "premarital",
    status: "active",
    currentModuleId: MODULE_ID,
    counselorUserId: counselorId,
    createdBy: partnerA.id,
    pairingMode: "journey_invite",
    participantAId: partnerA.id,
    participantBId: partnerB.id,
    curriculumVersion: MARRIAGE_COUNSELING_CONTENT_VERSION,
  });

  for (const person of [partnerA, partnerB]) {
    await store.upsertConsent({
      journeyId: journey.id,
      userId: person.id,
      consentVersion: MARRIAGE_CONSENT_VERSION,
      consentedAt: new Date().toISOString(),
    });
  }

  const now = new Date().toISOString();
  await store.saveResponse({
    id: "resp-a",
    journeyId: journey.id,
    moduleId: MODULE_ID,
    contentVersion: MARRIAGE_COUNSELING_CONTENT_VERSION,
    userId: partnerA.id,
    status: "draft",
    answers: ANSWERS,
    lastSavedAt: now,
    submittedAt: undefined,
    revisionGeneration: 0,
  });

  await submitAssessment(partnerA, MODULE_ID);
  const afterOne = await notifyStore.listMarriagePrepNotificationsForUser(counselorId, 20);
  const individual = afterOne.filter((item) => item.kind === "counselor_assessment_submitted");
  assert.equal(individual.length, 1, "one in-app alert after the first partner submits");
  assert.equal(
    afterOne.filter((item) => item.kind === "counselor_assessment_both_submitted").length,
    0,
    "joint review waits for both partners",
  );
  assert.equal(individual[0]?.title, "New Assessment Submitted");
  assert.equal(
    individual[0]?.body,
    "A participant in one of your assigned counseling cases has submitted an assessment for review.",
  );
  assert.equal(individual[0]?.actionPath, marriageAssessmentReviewPath(journey.id, MODULE_ID));
  assert.match(individual[0]?.actionPath ?? "", /session-1-foundations#assessment-mod-06-faith/);
  assert.doesNotMatch(`${individual[0]?.title} ${individual[0]?.body}`, new RegExp(PRIVATE_ANSWER));
  assert.equal(pushCalls, 1, "push attempted for the assigned counselor");
  assert.equal(
    deliveries().filter((row) => row.kind === "push_attempt_counselor_assessment_submitted").length,
    1,
    "temporary push failure is recorded",
  );
  assert.equal(
    deliveries().some((row) => row.kind === "push_counselor_assessment_submitted"),
    false,
    "temporary failure does not count as delivered",
  );

  await assert.rejects(() => submitAssessment(partnerA, MODULE_ID), /Already submitted/);
  const afterRetry = await notifyStore.listMarriagePrepNotificationsForUser(counselorId, 20);
  assert.equal(
    afterRetry.filter((item) => item.kind === "counselor_assessment_submitted").length,
    1,
    "submission retry does not duplicate the in-app alert",
  );
  assert.equal(pushCalls, 2, "temporary push failure is retried");
  assert.equal(
    deliveries().filter((row) => row.kind === "push_counselor_assessment_submitted").length,
    1,
    "successful retry records one delivery",
  );

  await store.saveResponse({
    id: "resp-b",
    journeyId: journey.id,
    moduleId: MODULE_ID,
    contentVersion: MARRIAGE_COUNSELING_CONTENT_VERSION,
    userId: partnerB.id,
    status: "draft",
    answers: ANSWERS,
    lastSavedAt: now,
    submittedAt: undefined,
    revisionGeneration: 0,
  });
  await submitAssessment(partnerB, MODULE_ID);

  const afterBoth = await notifyStore.listMarriagePrepNotificationsForUser(counselorId, 20);
  const joint = afterBoth.filter((item) => item.kind === "counselor_assessment_both_submitted");
  assert.equal(joint.length, 1, "both partners produce one joint-review alert");
  assert.equal(joint[0]?.title, "Assessment Ready for Review");
  assert.equal(
    joint[0]?.body,
    "Both partners have completed their assessment. You can now review their responses in the Marriage Counseling Hub.",
  );
  assert.equal(joint[0]?.actionPath, marriageAssessmentReviewPath(journey.id, MODULE_ID));
  assert.doesNotMatch(JSON.stringify(afterBoth), new RegExp(PRIVATE_ANSWER));
  assert.equal(
    afterBoth.filter((item) => item.kind === "counselor_assessment_submitted").length,
    2,
    "each partner still has a separate submission alert",
  );

  const hub = await listMarriagePrepNotificationsForViewer(counselor, 20);
  assert.equal(hub.unreadCount, afterBoth.length, "counseling hub unread count matches the inbox");
  const bell = await getMarriagePrepBellItems(counselorId);
  assert.equal(bell.length, hub.unreadCount, "main bell includes the same unread counseling alerts");
  assert.ok(bell.every((item) => item.type === "marriage" && item.href.includes("#assessment-")));
  const summary = await getAppNotifications(counselorId);
  assert.ok(
    summary.items.some((item) => item.type === "marriage" && item.title === "Assessment Ready for Review"),
    "app notification summary includes the joint review alert",
  );
  assert.ok(summary.total >= bell.length);

  await assert.rejects(
    () => buildCounselorSessionReviewWorkspace(other, journey.id, "session-1-foundations"),
    /Access denied|Counselor access/,
    "another counselor cannot open the assigned review",
  );
  await assert.rejects(
    () => getCounselorJourneyDetail(stranger, journey.id),
    /Access denied|Counselor access/,
    "an unauthorized member cannot open the case",
  );
  await assert.rejects(
    () => assertViewerCanAccessPrepNotification(other, individual[0]!, journey),
    /Notification not found/,
  );
  await assert.doesNotReject(
    () => buildCounselorSessionReviewWorkspace(counselor, journey.id, "session-1-foundations"),
  );

  const beforeMark = await listMarriagePrepNotificationsForViewer(counselor, 20);
  await markMarriagePrepNotificationReadForViewer(counselor, joint[0]!.id);
  const afterMark = await listMarriagePrepNotificationsForViewer(counselor, 20);
  assert.equal(afterMark.unreadCount, beforeMark.unreadCount - 1, "Mark Read clears one alert");
  await assert.rejects(
    () => markMarriagePrepNotificationReadForViewer(stranger, joint[0]!.id),
    /Notification not found/,
    "another member cannot mark the counselor alert read",
  );
  await markAllMarriagePrepNotificationsReadForViewer(counselor);
  const afterAll = await listMarriagePrepNotificationsForViewer(counselor, 20);
  assert.equal(afterAll.unreadCount, 0, "Mark All Read clears the counseling hub badge");
  assert.equal((await getMarriagePrepBellItems(counselorId)).length, 0, "main bell matches the cleared hub");

  let noDeviceCalls = 0;
  setMarriagePrepPushSenderForTests(async () => {
    noDeviceCalls += 1;
    if (noDeviceCalls === 1) {
      return { ...emptyPushDeliveryResult(true), skippedNoDeviceUsers: 1, skipped: 1 };
    }
    return { ...emptyPushDeliveryResult(true), sent: 1, deliveredUsers: 1 };
  });
  await notifyCounselorAssessmentSubmitted(journey, "mod-01-knowing-yourself", partnerA.id);
  const noDeviceKey = `${counselorId}:mod-01-knowing-yourself:${partnerA.id}`;
  assert.equal(
    deliveries().some(
      (row) => row.kind === "push_counselor_assessment_submitted" && row.referenceKey === noDeviceKey,
    ),
    false,
    "no registered device is not provider acceptance",
  );
  assert.ok(
    deliveries().some(
      (row) =>
        row.kind === "push_outcome_counselor_assessment_submitted" &&
        row.referenceKey.includes(`${noDeviceKey}:no_device:`),
    ),
    "no-device outcome is recorded",
  );
  await notifyCounselorAssessmentSubmitted(journey, "mod-01-knowing-yourself", partnerA.id);
  assert.equal(noDeviceCalls, 2, "a later retry still asks the provider after a no-device skip");
  assert.equal(
    deliveries().filter(
      (row) => row.kind === "push_counselor_assessment_submitted" && row.referenceKey === noDeviceKey,
    ).length,
    1,
    "provider acceptance is recorded once",
  );
  assert.equal(
    (await notifyStore.listMarriagePrepNotificationsForUser(counselorId, 20)).filter(
      (item) => item.referenceKey === `mod-01-knowing-yourself:${partnerA.id}`,
    ).length,
    1,
    "the retry does not duplicate the inbox alert",
  );

  const unassigned = await store.createJourney({
    coupleLinkId: "",
    programType: "premarital",
    status: "active",
    currentModuleId: MODULE_ID,
    counselorUserId: null,
    createdBy: partnerA.id,
    pairingMode: "journey_invite",
    participantAId: partnerA.id,
    participantBId: partnerB.id,
    curriculumVersion: MARRIAGE_COUNSELING_CONTENT_VERSION,
  });
  await store.setJourneyAdministrativeCoordinator({
    journeyId: unassigned.id,
    coordinatorUserId: coordinatorId,
    assignedByUserId: pastorId,
    assignedAt: now,
  });
  await notifyCounselorAssessmentSubmitted(unassigned, MODULE_ID, partnerA.id);
  const pastorNotes = await notifyStore.listMarriagePrepNotificationsForUser(pastorId, 10);
  const coordinatorNotes = await notifyStore.listMarriagePrepNotificationsForUser(coordinatorId, 10);
  assert.equal(pastorNotes.filter((item) => item.kind === "sp_assessment_unassigned").length, 1);
  assert.equal(coordinatorNotes.filter((item) => item.kind === "admin_assessment_unassigned").length, 1);
  assert.doesNotMatch(`${JSON.stringify(pastorNotes)}${JSON.stringify(coordinatorNotes)}`, new RegExp(PRIVATE_ANSWER));
  const oversight = await getCounselorJourneyDetail(pastor, unassigned.id);
  assert.equal(oversight.access, "administrative");
  assert.equal("authorizedAnswers" in oversight, false);

  await notifyCounselorAssessmentSubmitted(unassigned, MODULE_ID, partnerA.id);
  const pastorRetry = await notifyStore.listMarriagePrepNotificationsForUser(pastorId, 10);
  assert.equal(pastorRetry.filter((item) => item.kind === "sp_assessment_unassigned").length, 1);

  console.log("marriage-counselor-assessment-notifications.test.ts: OK");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    rmSync(dir, { recursive: true, force: true });
  });

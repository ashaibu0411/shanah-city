/**
 * Staging-only: provision Shanah Worship QA users + synthetic ministry data.
 * HARD GUARD: refuses any DATABASE_URL that is not Neon soft-flower (shanah-city-staging).
 *
 * Run from shanah-city or worktree with:
 *   npx tsx scripts/_staging-worship-qa-provision.ts
 * Loads .env.staging-database.local when present.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { prisma } from "../src/lib/db";
import { SHANAH_WORSHIP_GROUP_ID } from "../src/lib/choir-group-constants";

const STAGING_MARKERS = ["soft-flower"];
const PASS =
  process.env.STAGING_QA_ACCEPTANCE_PASSWORD?.trim() ||
  process.env.STAGING_QA_ROUND1_PASSWORD?.trim() ||
  "StagingQaAcceptance2026!";

const USERS = [
  {
    key: "worshipMember",
    id: "qa-staging-worship-member",
    email: "qa-staging-worship-member@shanah-city-qa.invalid",
    name: "QA Worship Member",
  },
  {
    key: "worshipInstrumentalist",
    id: "qa-staging-worship-instrumentalist",
    email: "qa-staging-worship-instrumentalist@shanah-city-qa.invalid",
    name: "QA Worship Instrumentalist",
  },
  {
    key: "worshipLeader",
    id: "qa-staging-worship-leader",
    email: "qa-staging-worship-leader@shanah-city-qa.invalid",
    name: "QA Worship Leader",
  },
  {
    key: "worshipPastor",
    id: "qa-staging-worship-pastor",
    email: "qa-staging-worship-pastor@shanah-city-qa.invalid",
    name: "QA Worship Senior Pastor",
  },
  {
    key: "worshipOutsider",
    id: "qa-staging-worship-outsider",
    email: "qa-staging-worship-outsider@shanah-city-qa.invalid",
    name: "QA Worship Non-Member",
  },
] as const;

function assertStagingDatabase() {
  const url = process.env.DATABASE_URL ?? "";
  if (!STAGING_MARKERS.some((m) => url.includes(m))) {
    throw new Error(
      "Refusing to run: DATABASE_URL is not shanah-city-staging (soft-flower). Production writes are forbidden.",
    );
  }
}

function parseIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(String).filter(Boolean);
}

function loadEnv() {
  const stagingEnv = join(process.cwd(), ".env.staging-database.local");
  const cityStaging = "C:\\Users\\zaqno\\Projects\\shanah-city\\.env.staging-database.local";
  if (existsSync(stagingEnv)) dotenv.config({ path: stagingEnv, override: true });
  else if (existsSync(cityStaging)) dotenv.config({ path: cityStaging, override: true });
}

async function main() {
  loadEnv();
  assertStagingDatabase();

  const hash = await bcrypt.hash(PASS, 10);
  const now = new Date();

  for (const u of USERS) {
    await prisma.user.upsert({
      where: { email: u.email },
      create: {
        id: u.id,
        name: u.name,
        email: u.email,
        campusId: "colorado",
        role: "member",
        participationType: "member",
        passwordHash: hash,
        createdAt: now,
        updatedAt: now,
      },
      update: { passwordHash: hash, updatedAt: now, name: u.name },
    });
  }

  const choir = await prisma.group.findUnique({ where: { id: SHANAH_WORSHIP_GROUP_ID } });
  if (!choir) throw new Error("group-choir missing on staging");

  const memberIds = new Set(parseIds(choir.memberIds));
  const adminIds = new Set(parseIds(choir.adminIds));
  const assistantIds = new Set(parseIds(choir.assistantAdminIds));

  // Roster (do not remove existing church members)
  for (const id of [
    "qa-staging-worship-member",
    "qa-staging-worship-instrumentalist",
    "qa-staging-worship-leader",
    "qa-staging-worship-pastor",
  ]) {
    memberIds.add(id);
  }
  adminIds.add("qa-staging-worship-leader");
  // Outsider intentionally omitted
  memberIds.delete("qa-staging-worship-outsider");
  adminIds.delete("qa-staging-worship-outsider");
  assistantIds.delete("qa-staging-worship-outsider");

  await prisma.group.update({
    where: { id: SHANAH_WORSHIP_GROUP_ID },
    data: {
      memberIds: [...memberIds],
      adminIds: [...adminIds],
      assistantAdminIds: [...assistantIds],
      updatedAt: now,
    },
  });

  // Senior Pastor pastoral slot (staging QA only)
  await prisma.pastoralRoleSlot.upsert({
    where: { role: "senior_pastor" },
    create: {
      role: "senior_pastor",
      userId: "qa-staging-worship-pastor",
      updatedAt: now,
      updatedBy: "qa-staging-worship-qa",
      updatedByName: "Worship QA provision",
    },
    update: {
      userId: "qa-staging-worship-pastor",
      updatedAt: now,
      updatedBy: "qa-staging-worship-qa",
      updatedByName: "Worship QA provision",
    },
  });

  // Also allow pastor into admin group for pastoral chrome if needed
  const adminGroup = await prisma.group.findUnique({ where: { id: "group-admin" } });
  if (adminGroup) {
    const aMembers = new Set(parseIds(adminGroup.memberIds));
    const aAdmins = new Set(parseIds(adminGroup.adminIds));
    aMembers.add("qa-staging-worship-pastor");
    aAdmins.add("qa-staging-worship-pastor");
    await prisma.group.update({
      where: { id: "group-admin" },
      data: { memberIds: [...aMembers], adminIds: [...aAdmins], updatedAt: now },
    });
  }

  // Ministry readiness: mark choir members as leader_added (not training_required)
  for (const userId of [
    "qa-staging-worship-member",
    "qa-staging-worship-instrumentalist",
    "qa-staging-worship-leader",
    "qa-staging-worship-pastor",
  ]) {
    await prisma.ministryReadinessCompletion.upsert({
      where: { userId_readinessKey: { userId, readinessKey: "choir" } },
      create: {
        id: `qa-readiness-choir-${userId}`,
        userId,
        readinessKey: "choir",
        groupId: SHANAH_WORSHIP_GROUP_ID,
        groupName: "Shanah Worship (Choir)",
        score: 1,
        totalQuestions: 1,
        answers: {},
        agreedAt: now,
        source: "leader_added",
        createdAt: now,
      },
      update: {
        source: "leader_added",
        agreedAt: now,
        groupId: SHANAH_WORSHIP_GROUP_ID,
      },
    });
  }

  const serviceDate = "2026-12-19";
  const serviceTime = "19:00";
  const rehearsalDate = "2026-12-18";
  const rehearsalTime = "18:30";
  const planId = `qa-worship-plan-${serviceDate}-${serviceTime.replace(":", "")}`;
  const sundayDate = "2026-12-21";
  const sundayTime = "10:00";
  const sundayId = `qa-worship-plan-${sundayDate}-${sundayTime.replace(":", "")}`;

  const songs = [
    {
      id: "qa-song-1",
      title: "Open the Eyes of My Heart",
      artist: "Paul Baloche",
      key: "E",
      order: 1,
      preparedBy: [],
      parts: [{ role: "alto", notes: "Enter on chorus" }],
    },
    {
      id: "qa-song-2",
      title: "Way Maker",
      artist: "Sinach",
      key: "A",
      order: 2,
      preparedBy: ["qa-staging-worship-member"],
      parts: [{ role: "alto", notes: "Blend with lead" }],
    },
    {
      id: "qa-song-3",
      title: "Goodness of God",
      artist: "Bethel Music",
      key: "Bb",
      order: 3,
      preparedBy: [],
      parts: [{ role: "keys", notes: "Pad under verse" }],
    },
    {
      id: "qa-song-4",
      title: "Great Are You Lord",
      artist: "All Sons & Daughters",
      key: "A",
      order: 4,
      preparedBy: [],
      parts: [],
    },
  ];

  const team = [
    {
      userId: "qa-staging-worship-leader",
      name: "QA Worship Leader",
      role: "worship-leader",
      ready: true,
    },
    {
      userId: "qa-staging-worship-member",
      name: "QA Worship Member",
      role: "singer",
      partRole: "alto",
      ready: false,
    },
    {
      userId: "qa-staging-worship-instrumentalist",
      name: "QA Worship Instrumentalist",
      role: "musician",
      partRole: "keys",
      ready: true,
    },
    {
      userId: "qa-staging-worship-pastor",
      name: "QA Worship Senior Pastor",
      role: "other",
      ready: true,
    },
  ];

  await prisma.worshipServicePlan.upsert({
    where: { serviceDate_serviceTime: { serviceDate, serviceTime } },
    create: {
      id: planId,
      serviceDate,
      serviceTime,
      serviceType: "special",
      title: "Saturday Prayer & Worship",
      status: "published",
      songs,
      team,
      rehearsalNotes: "[QA] Staging synthetic rehearsal — review Way Maker alto stem.",
      rehearsalDate,
      rehearsalTime,
      memberSuggestions: [],
      publishedAt: now,
      createdBy: "qa-staging-worship-leader",
      createdByName: "QA Worship Leader",
      createdAt: now,
      updatedAt: now,
    },
    update: {
      title: "Saturday Prayer & Worship",
      status: "published",
      songs,
      team,
      rehearsalNotes: "[QA] Staging synthetic rehearsal — review Way Maker alto stem.",
      rehearsalDate,
      rehearsalTime,
      publishedAt: now,
      updatedAt: now,
    },
  });

  await prisma.worshipServicePlan.upsert({
    where: { serviceDate_serviceTime: { serviceDate: sundayDate, serviceTime: sundayTime } },
    create: {
      id: sundayId,
      serviceDate: sundayDate,
      serviceTime: sundayTime,
      serviceType: "sunday",
      title: "Sunday Morning Worship",
      status: "published",
      songs: songs.slice(0, 2),
      team,
      rehearsalNotes: null,
      rehearsalDate: null,
      rehearsalTime: null,
      memberSuggestions: [],
      publishedAt: now,
      createdBy: "qa-staging-worship-leader",
      createdByName: "QA Worship Leader",
      createdAt: now,
      updatedAt: now,
    },
    update: {
      title: "Sunday Morning Worship",
      status: "published",
      songs: songs.slice(0, 2),
      team,
      publishedAt: now,
      updatedAt: now,
    },
  });

  const planKey = `${serviceDate}|${serviceTime}`;
  await prisma.choirPreparationChecklist.upsert({
    where: {
      userId_planKey: { userId: "qa-staging-worship-member", planKey },
    },
    create: {
      userId: "qa-staging-worship-member",
      planKey,
      checked: ["listen-full"],
      updatedAt: now,
    },
    update: {
      checked: ["listen-full"],
      updatedAt: now,
    },
  });

  // Library recording metadata (silent public-domain sample for list UI)
  const recordingId = "qa-worship-recording-waymaker-alto";
  await prisma.choirRehearsalLibraryRecording.upsert({
    where: { id: recordingId },
    create: {
      id: recordingId,
      groupId: SHANAH_WORSHIP_GROUP_ID,
      title: "[QA] Way Maker — Alto stem",
      description: "Staging synthetic recording for audit only.",
      category: "vocal_practice",
      mediaType: "audio",
      audioUrl: "https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg",
      fileName: "qa-waymaker-alto.ogg",
      fileSizeBytes: 1024,
      durationSeconds: 12,
      visibility: "choir_shared",
      uploadStatus: "ready",
      recordedBy: "qa-staging-worship-leader",
      recordedByName: "QA Worship Leader",
      serviceDate,
      serviceTime,
      songId: "qa-song-2",
      vocalPart: "alto",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    update: {
      title: "[QA] Way Maker — Alto stem",
      description: "Staging synthetic recording for audit only.",
      visibility: "team",
      uploadStatus: "ready",
      deletedAt: null,
      updatedAt: now,
    },
  });

  await prisma.choirRehearsalLibraryRecording.upsert({
    where: { id: "qa-worship-recording-waymaker-full" },
    create: {
      id: "qa-worship-recording-waymaker-full",
      groupId: SHANAH_WORSHIP_GROUP_ID,
      title: "[QA] Way Maker — Full mix",
      description: "Staging synthetic full mix for audit only.",
      category: "song_practice",
      mediaType: "audio",
      audioUrl: "https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg",
      fileName: "qa-waymaker-full.ogg",
      durationSeconds: 12,
      visibility: "choir_shared",
      uploadStatus: "ready",
      recordedBy: "qa-staging-worship-leader",
      recordedByName: "QA Worship Leader",
      serviceDate,
      serviceTime,
      songId: "qa-song-2",
      createdAt: now,
      updatedAt: now,
    },
    update: {
      title: "[QA] Way Maker — Full mix",
      visibility: "team",
      deletedAt: null,
      updatedAt: now,
    },
  });

  // Mint sessions directly in staging DB (avoid JSON auth store when env loads late)
  const sessions = [];
  const expiresAt = new Date(Date.now() + 40 * 24 * 60 * 60 * 1000);
  for (const u of USERS) {
    await prisma.session.deleteMany({ where: { userId: u.id } });
    const token = randomBytes(32).toString("hex");
    await prisma.session.create({ data: { token, userId: u.id, expiresAt } });
    sessions.push({ key: u.key, email: u.email, userId: u.id, cookie: token });
  }

  // Merge into existing staging-qa-session-cookies.json if present
  const dataDir = join(process.cwd(), "data");
  mkdirSync(dataDir, { recursive: true });
  const cookiePath = join(dataDir, "staging-qa-session-cookies.json");
  let existing: { createdAt?: string; sessions?: Array<{ key: string; email: string; cookie: string }> } = {
    sessions: [],
  };
  if (existsSync(cookiePath)) {
    try {
      existing = JSON.parse(require("node:fs").readFileSync(cookiePath, "utf8"));
    } catch {
      existing = { sessions: [] };
    }
  }
  const byKey = new Map((existing.sessions ?? []).map((s) => [s.key, s]));
  for (const s of sessions) byKey.set(s.key, { key: s.key, email: s.email, cookie: s.cookie });
  // Keep seniorPastor alias pointing at worship pastor for worship audits
  byKey.set("seniorPastor", {
    key: "seniorPastor",
    email: "qa-staging-worship-pastor@shanah-city-qa.invalid",
    cookie: sessions.find((s) => s.key === "worshipPastor")!.cookie,
  });

  const out = {
    createdAt: now.toISOString(),
    sessions: [...byKey.values()],
  };
  writeFileSync(cookiePath, JSON.stringify(out, null, 2));
  writeFileSync(
    join(dataDir, "staging-worship-qa-sessions.json"),
    JSON.stringify({ createdAt: out.createdAt, sessions }, null, 2),
  );

  console.log(
    JSON.stringify(
      {
        ok: true,
        staging: true,
        users: USERS.map((u) => u.key),
        plan: { serviceDate, serviceTime, title: "Saturday Prayer & Worship" },
        sessionFile: "data/staging-worship-qa-sessions.json",
      },
      null,
      2,
    ),
  );

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});

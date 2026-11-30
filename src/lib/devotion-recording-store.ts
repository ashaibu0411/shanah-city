import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DevotionRecording, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";
import { devotionNarrationSections, devotionSsml } from "@/lib/devotion-narration";
import type { Devotion } from "@/lib/types";

const localFile = path.join(process.cwd(), "data", "devotion-recordings-v2.json");
let localQueue: Promise<unknown> = Promise.resolve();

export function narrationContentHash(devotion: Devotion) {
  return createHash("sha256").update(devotionSsml(devotionNarrationSections(devotion))).digest("hex");
}

export function recordingKey(parts: unknown[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

async function readLocal(): Promise<DevotionRecording[]> {
  try {
    const rows = JSON.parse(await readFile(localFile, "utf8")) as DevotionRecording[];
    return rows.map((row) => ({ ...row, createdAt: new Date(row.createdAt), attemptedAt: row.attemptedAt ? new Date(row.attemptedAt) : null }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

function updateLocal<T>(update: (rows: DevotionRecording[]) => T) {
  const pending = localQueue.then(async () => {
    if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") throw new Error("The recording database is unavailable.");
    const rows = await readLocal();
    const result = update(rows);
    await mkdir(path.dirname(localFile), { recursive: true });
    await writeFile(`${localFile}.new`, JSON.stringify(rows), { mode: 0o600 });
    await rename(`${localFile}.new`, localFile);
    return result;
  });
  localQueue = pending.catch(() => undefined);
  return pending;
}

function localRow(data: { id: string; devotionId?: string | null; contentHash: string; source: string; status: string } & Partial<DevotionRecording>): DevotionRecording {
  return {
    devotionId: null, voice: null, speed: null, assetKey: null, contentType: null, fileName: null, chapters: null,
    attempts: 0, attemptedAt: null, createdAt: new Date(), ...data,
  };
}

export async function getRecording(id: string) {
  if (useDatabase()) return prisma.devotionRecording.findUnique({ where: { id } });
  return (await readLocal()).find((row) => row.id === id) ?? null;
}

export async function getDevotionRecordings(devotionId: string) {
  if (useDatabase()) return prisma.devotionRecording.findMany({ where: { devotionId }, orderBy: { createdAt: "desc" }, take: 30 });
  return (await readLocal()).filter((row) => row.devotionId === devotionId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 30);
}

export async function saveRecording(data: {
  id: string; devotionId: string; contentHash: string; source: string;
  assetKey: string; contentType: string; fileName: string;
}) {
  const row = { ...data, status: "ready" };
  if (useDatabase()) return prisma.devotionRecording.upsert({ where: { id: row.id }, create: row, update: {} });
  return updateLocal((rows) => {
    const existing = rows.find((item) => item.id === row.id);
    if (existing) return existing;
    const record = localRow(row);
    rows.push(record);
    return record;
  });
}

const leaseMs = 2 * 60_000;

export async function reserveGeneration(data: { id: string; devotionId: string | null; contentHash: string; source: string; voice: string; speed: number }) {
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const dailyLimit = Math.min(30, Math.max(1, Number(process.env.DEVOTION_NARRATION_DAILY_LIMIT) || 4));
  const monthlyLimit = Math.min(310, Math.max(1, Number(process.env.DEVOTION_NARRATION_MONTHLY_LIMIT) || 40));

  function check(existing: DevotionRecording | null, day: number, month: number) {
    if (existing?.status === "ready") return "ready";
    if (existing?.status === "generating" && now.getTime() - (existing.attemptedAt?.getTime() ?? 0) < leaseMs) return "generating";
    if ((existing?.attempts ?? 0) >= 3 || day >= dailyLimit || month >= monthlyLimit) return "limited";
    return "reserved";
  }

  if (useDatabase()) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(11840166)::text`;
      const existing = await tx.devotionRecording.findUnique({ where: { id: data.id } });
      if (existing?.status === "ready") return { state: "ready", record: existing };
      const day = await tx.devotionRecording.aggregate({ where: { attemptedAt: { gte: dayStart } }, _sum: { attempts: true } });
      const month = await tx.devotionRecording.aggregate({ where: { attemptedAt: { gte: monthStart } }, _sum: { attempts: true } });
      const state = check(existing, day._sum.attempts ?? 0, month._sum.attempts ?? 0);
      if (state !== "reserved") return { state, record: existing };
      const record = await tx.devotionRecording.upsert({
        where: { id: data.id }, create: { ...data, status: "generating", attempts: 1, attemptedAt: now },
        update: { status: "generating", attempts: { increment: 1 }, attemptedAt: now },
      });
      return { state, record };
    });
  }
  return updateLocal((rows) => {
    const index = rows.findIndex((row) => row.id === data.id);
    const existing = rows[index] ?? null;
    const count = (since: Date) => rows.reduce((total, row) => total + (row.attemptedAt && row.attemptedAt >= since ? row.attempts : 0), 0);
    const state = check(existing, count(dayStart), count(monthStart));
    if (state !== "reserved") return { state, record: existing };
    const record = localRow({ ...data, status: "generating", attempts: (existing?.attempts ?? 0) + 1, attemptedAt: now });
    if (index >= 0) rows[index] = record;
    else rows.push(record);
    return { state, record };
  });
}

export async function completeGeneration(id: string, attempt: number, update: {
  status: "ready" | "failed";
  assetKey?: string; contentType?: string; fileName?: string;
  chapters?: { label: string; seconds: number }[];
}) {
  if (useDatabase()) return prisma.devotionRecording.updateMany({ where: { id, attempts: attempt, status: "generating" }, data: update satisfies Prisma.DevotionRecordingUpdateManyMutationInput });
  return updateLocal((rows) => {
    const record = rows.find((row) => row.id === id && row.attempts === attempt && row.status === "generating");
    if (record) Object.assign(record, update);
  });
}

import { promises as fs } from "fs";
import path from "path";
import type { PublicMember } from "@/lib/auth-types";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";

const FILE = path.join(process.cwd(), "data", "couple-shared-portraits.json");
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 1_500_000;

export type CoupleSharedPortrait = {
  coupleLinkId: string;
  contentType: string;
  dataBase64: string;
  focalX: number;
  focalY: number;
  updatedBy: string;
  updatedAt: string;
};

function clampFocal(value: unknown, fallback: number) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(100, Math.max(0, Math.round(number)));
}

async function readJson(): Promise<CoupleSharedPortrait[]> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf-8")) as CoupleSharedPortrait[];
  } catch {
    return [];
  }
}

async function writeJson(rows: CoupleSharedPortrait[]) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(rows));
}

type PortraitDelegate = {
  findUnique: (args: unknown) => Promise<CoupleSharedPortrait | null>;
  upsert: (args: unknown) => Promise<CoupleSharedPortrait>;
  deleteMany: (args: unknown) => Promise<unknown>;
};

function db() {
  return (prisma as unknown as { coupleSharedPortrait: PortraitDelegate }).coupleSharedPortrait;
}

export async function getCoupleSharedPortrait(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  if (useDatabase()) {
    const row = await db().findUnique({ where: { coupleLinkId: link.id } });
    return row;
  }
  const rows = await readJson();
  return rows.find((row) => row.coupleLinkId === link.id) ?? null;
}

export async function saveCoupleSharedPortrait(
  user: PublicMember,
  file: File,
  focalX?: unknown,
  focalY?: unknown,
) {
  const link = await assertActiveCoupleWorkspace(user);
  if (!ALLOWED.has(file.type)) throw new Error("Use a JPEG, PNG, or WebP image.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.byteLength === 0) throw new Error("Choose an image to upload.");
  if (bytes.byteLength > MAX_BYTES) throw new Error("Image must be under 1.5 MB.");
  const record: CoupleSharedPortrait = {
    coupleLinkId: link.id,
    contentType: file.type,
    dataBase64: bytes.toString("base64"),
    focalX: clampFocal(focalX, 50),
    focalY: clampFocal(focalY, 40),
    updatedBy: user.id,
    updatedAt: new Date().toISOString(),
  };
  if (useDatabase()) {
    const data = { ...record, updatedAt: new Date(record.updatedAt) };
    await db().upsert({
      where: { coupleLinkId: link.id },
      create: data,
      update: data,
    });
    return record;
  }
  const rows = (await readJson()).filter((row) => row.coupleLinkId !== link.id);
  rows.push(record);
  await writeJson(rows);
  return record;
}

export async function focusCoupleSharedPortrait(user: PublicMember, focalX: unknown, focalY: unknown) {
  const current = await getCoupleSharedPortrait(user);
  if (!current) throw new Error("Upload a photograph before repositioning it.");
  const next = {
    ...current,
    focalX: clampFocal(focalX, current.focalX),
    focalY: clampFocal(focalY, current.focalY),
    updatedBy: user.id,
    updatedAt: new Date().toISOString(),
  };
  if (useDatabase()) {
    const data = { ...next, updatedAt: new Date(next.updatedAt) };
    await db().upsert({
      where: { coupleLinkId: current.coupleLinkId },
      create: data,
      update: data,
    });
    return next;
  }
  const rows = (await readJson()).filter((row) => row.coupleLinkId !== current.coupleLinkId);
  rows.push(next);
  await writeJson(rows);
  return next;
}

export async function deleteCoupleSharedPortrait(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  if (useDatabase()) {
    await db().deleteMany({ where: { coupleLinkId: link.id } });
    return;
  }
  await writeJson((await readJson()).filter((row) => row.coupleLinkId !== link.id));
}

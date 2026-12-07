import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isAtChurch } from "@/lib/member-server";
import { site } from "@/lib/site";
import { useDatabase } from "@/lib/use-database";
import {
  serviceAttendanceDiagnosticId,
  serviceAttendanceRecordId,
  serviceAttendanceWindow,
  type ServiceAttendanceReason,
} from "@/lib/service-attendance";

export function logServiceAttendance(details: {
  userId: string | null;
  reason: string;
  serviceKey: string | null;
  serviceDateKey: string | null;
}) {
  console.info(
    "[service-attendance]",
    JSON.stringify({
      userId: details.userId ?? "none",
      reason: details.reason,
      serviceKey: details.serviceKey ?? "none",
      serviceDateKey: details.serviceDateKey ?? "none",
    }),
  );
}

export async function rememberServiceAttendanceDiagnostic(input: {
  userId: string | null;
  serviceDateKey: string;
  serviceKey: string | null;
  reason: ServiceAttendanceReason;
  distanceMeters?: number | null;
}) {
  logServiceAttendance({
    userId: input.userId,
    reason: input.reason,
    serviceKey: input.serviceKey,
    serviceDateKey: input.serviceDateKey,
  });
  if (!input.userId || !useDatabase()) return;

  const id = serviceAttendanceDiagnosticId(input.userId, input.serviceDateKey, input.reason);
  const distanceMeters =
    typeof input.distanceMeters === "number" && Number.isFinite(input.distanceMeters)
      ? Math.round(input.distanceMeters)
      : null;
  try {
    await prisma.serviceAttendanceDiagnostic.upsert({
      where: { id },
      create: {
        id,
        userId: input.userId,
        serviceDateKey: input.serviceDateKey,
        serviceKey: input.serviceKey,
        reason: input.reason,
        distanceMeters,
      },
      update: {
        serviceKey: input.serviceKey,
        distanceMeters,
        updatedAt: new Date(),
      },
    });
  } catch (error) {
    console.info(
      "[service-attendance]",
      JSON.stringify({ userId: input.userId, reason: "diagnostic_write_failed" }),
    );
    console.error(error instanceof Error ? error.name : "diagnostic_write_failed");
  }
}

export async function findServiceAttendance(
  userId: string,
  now = new Date(),
  window: { key: string; dateKey: string } | null = serviceAttendanceWindow(now),
) {
  if (!window || !useDatabase()) return null;
  return prisma.serviceAttendance.findUnique({
    where: { id: serviceAttendanceRecordId(userId, window.dateKey, window.key) },
  });
}

export async function recordServiceAttendance(input: {
  userId: string;
  lat: number;
  lng: number;
  now?: Date;
  window?: { key: string; dateKey: string } | null;
}): Promise<
  | { ok: true; status: "recorded" | "already_checked_in"; checkedInAt: string }
  | { ok: false; status: ServiceAttendanceReason; statusCode: number }
> {
  const now = input.now ?? new Date();
  const window = input.window === undefined ? serviceAttendanceWindow(now) : input.window;
  if (!window) {
    return { ok: false, status: "window_closed", statusCode: 409 };
  }
  if (!useDatabase()) {
    await rememberServiceAttendanceDiagnostic({
      userId: input.userId,
      serviceDateKey: window.dateKey,
      serviceKey: window.key,
      reason: "temporary_error",
    });
    return { ok: false, status: "temporary_error", statusCode: 503 };
  }

  if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) {
    await rememberServiceAttendanceDiagnostic({
      userId: input.userId,
      serviceDateKey: window.dateKey,
      serviceKey: window.key,
      reason: "location_unavailable",
    });
    return { ok: false, status: "location_unavailable", statusCode: 400 };
  }

  const location = isAtChurch(
    input.lat,
    input.lng,
    site.coordinates.lat,
    site.coordinates.lng,
    site.coordinates.radiusMeters,
  );
  if (!location.atChurch) {
    await rememberServiceAttendanceDiagnostic({
      userId: input.userId,
      serviceDateKey: window.dateKey,
      serviceKey: window.key,
      reason: "outside_premises",
      distanceMeters: location.distanceMeters,
    });
    return { ok: false, status: "outside_premises", statusCode: 403 };
  }

  const id = serviceAttendanceRecordId(input.userId, window.dateKey, window.key);
  const existing = await prisma.serviceAttendance.findUnique({ where: { id } });
  if (existing) {
    await rememberServiceAttendanceDiagnostic({
      userId: input.userId,
      serviceDateKey: window.dateKey,
      serviceKey: window.key,
      reason: "already_checked_in",
    });
    return {
      ok: true,
      status: "already_checked_in",
      checkedInAt: existing.checkedInAt.toISOString(),
    };
  }

  try {
    const created = await prisma.serviceAttendance.create({
      data: {
        id,
        userId: input.userId,
        serviceKey: window.key,
        serviceDateKey: window.dateKey,
        checkedInAt: now,
        distanceMeters: location.distanceMeters,
      },
    });
    logServiceAttendance({
      userId: input.userId,
      reason: "recorded",
      serviceKey: window.key,
      serviceDateKey: window.dateKey,
    });
    return { ok: true, status: "recorded", checkedInAt: created.checkedInAt.toISOString() };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const raced = await prisma.serviceAttendance.findUnique({ where: { id } });
      await rememberServiceAttendanceDiagnostic({
        userId: input.userId,
        serviceDateKey: window.dateKey,
        serviceKey: window.key,
        reason: "duplicate_blocked",
      });
      return {
        ok: true,
        status: "already_checked_in",
        checkedInAt: raced?.checkedInAt.toISOString() ?? now.toISOString(),
      };
    }
    await rememberServiceAttendanceDiagnostic({
      userId: input.userId,
      serviceDateKey: window.dateKey,
      serviceKey: window.key,
      reason: "temporary_error",
    });
    return { ok: false, status: "temporary_error", statusCode: 503 };
  }
}

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { getZonedDateParts } from "@/lib/denver-time";
import { serviceAttendanceReasonLabel } from "@/lib/service-attendance";
import { useDatabase } from "@/lib/use-database";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const user = await getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (!(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  if (!useDatabase()) {
    return NextResponse.json({ error: "Attendance records are unavailable." }, { status: 503 });
  }

  const url = new URL(request.url);
  const dateParam = url.searchParams.get("date")?.trim();
  const dateKey =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : getZonedDateParts().dateKey;

  const [attendance, diagnostics] = await Promise.all([
    prisma.serviceAttendance.findMany({
      where: { serviceDateKey: dateKey },
      orderBy: { checkedInAt: "asc" },
    }),
    prisma.serviceAttendanceDiagnostic.findMany({
      where: { serviceDateKey: dateKey },
      orderBy: { updatedAt: "desc" },
      take: 80,
    }),
  ]);

  const ids = Array.from(
    new Set(
      [...attendance.map((row) => row.userId), ...diagnostics.map((row) => row.userId)].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  );
  const people = ids.length
    ? await prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      })
    : [];
  const names = new Map(people.map((person) => [person.id, person.name]));

  return NextResponse.json({
    dateKey,
    attendance: attendance.map((row) => ({
      id: row.id,
      userId: row.userId,
      name: names.get(row.userId) ?? "Member",
      serviceKey: row.serviceKey,
      checkedInAt: row.checkedInAt.toISOString(),
    })),
    diagnostics: diagnostics.map((row) => ({
      id: row.id,
      userId: row.userId,
      name: row.userId ? names.get(row.userId) ?? "Member" : "Unknown",
      reason: row.reason,
      label: serviceAttendanceReasonLabel(row.reason),
      distanceMeters: row.distanceMeters,
      updatedAt: row.updatedAt.toISOString(),
    })),
  });
}

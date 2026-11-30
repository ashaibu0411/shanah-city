import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canAccessFollowUp, canManageFollowUp } from "@/lib/follow-up-access-server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { canManageGuestSubmissions } from "@/lib/frontliners-access-server";
import { listGuestSubmissions } from "@/lib/guest-submission-server";

type Params = { params: Promise<{ guestId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const guestId = (await params).guestId?.trim();
  if (!guestId || guestId.length > 120) {
    return NextResponse.json({ error: "Invalid guest." }, { status: 400 });
  }

  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (
    !user ||
    (!(await canManageGuestSubmissions(user)) && !(await canAccessFollowUp(user)))
  ) {
    return NextResponse.json({ error: "Guest follow-up access required." }, { status: 403 });
  }

  const guests = await listGuestSubmissions();
  const guest = guests.find((g) => g.id === guestId);
  if (!guest) {
    return NextResponse.json({ error: "Guest not found." }, { status: 404 });
  }

  const leader = (await canManageAsAdmin(user)) || (await canManageFollowUp(user));
  const adminGuest = await canManageGuestSubmissions(user);

  if (leader || adminGuest) {
    return NextResponse.json({ guest, access: "full" });
  }

  const assignment = await prisma.guestFollowUpAssignment.findUnique({
    where: { guestId },
    select: { workerId: true },
  });

  if (!assignment || assignment.workerId !== user.id) {
    return NextResponse.json(
      {
        error: "not_assigned",
        message: "This guest is not assigned to you. Open My tasks or ask a leader for assignment.",
      },
      { status: 403 },
    );
  }

  const { notes: _notes, ...safeGuest } = guest;
  return NextResponse.json({ guest: { ...safeGuest, notes: null }, access: "assigned" });
}
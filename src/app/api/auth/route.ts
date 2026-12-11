import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createSession,
  createUser,
  getActivity,
  getUserFromSession,
  renewSession,
  SESSION_COOKIE,
  SESSION_DAYS,
  toPublicMember,
  verifyCredentials,
} from "@/lib/auth-server";
import {
  enforceRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit-server";
import { processSignupGroupSelections } from "@/lib/group-join-server";
import { linkGivingRecordsToUser } from "@/lib/giving-server";
import { afterAuthVerifiedStripeMemberSync } from "@/lib/giving-stripe-member-sync-after";
import { getPublicDisplayName } from "@/lib/member-display-name";
import { saveOwnBirthday } from "@/lib/birthday-server";
import { validBirthday } from "@/lib/birthday-center";
import { parseMemberParticipationType } from "@/lib/member-participation";
import { getSessionPermissions } from "@/lib/session-permissions";

async function checkAuthRateLimit(request: Request, action: string) {
  const ip = getClientIp(request);
  const result = await enforceRateLimit(`auth:${action}:${ip}`, {
    limit: action === "forgot" ? 5 : 15,
    windowSeconds: action === "forgot" ? 60 * 60 : 15 * 60,
  });
  if (!result.allowed) {
    return rateLimitResponse(result.retryAfterSeconds);
  }
  return null;
}

async function authServerError(error: unknown) {
  console.error("[api/auth]", error);
  return NextResponse.json(
    { error: "Sign-in is temporarily unavailable. Please try again in a moment." },
    { status: 500 },
  );
}

function sessionCookieOptions(maxAge = SESSION_DAYS * 24 * 60 * 60) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge,
    path: "/",
  };
}

const unauthenticatedPermissions = {
  canUploadGallery: false,
  canManageLiveStream: false,
  canWriteDevotions: false,
  canManageAdmin: false,
  canAccessFinance: false,
  canAccessFinanceTeam: false,
  canAccessWorshipPlanner: false,
  canManageWorshipPlan: false,
  canAccessFrontLiners: false,
  canManageFrontLiners: false,
  canAccessFollowUp: false,
  canManageFollowUp: false,
  canManageGuestSubmissions: false,
  canAccessKidsMinistry: false,
  canManageKidsMinistry: false,
  canSubmitMinistryReports: false,
  canShowLeaderReportHomeBanner: false,
  canReviewMinistryReports: false,
  canSeeGuestHomeBanner: false,
  canAccessCouplesHub: false,
  canAccessMarriageCounselorAssignments: false,
  canAccessTemperamentShepherdingHub: false,
  canAccessAskShepherd: false,
  canModerateMiracleWall: false,
  canManageAttendance: false,
  canManageCertificates: false,
  canManageBirthdays: false,
};

function unauthenticatedAuthResponse(clearSessionCookie: boolean) {
  const response = NextResponse.json({
    user: null,
    permissions: unauthenticatedPermissions,
  });
  if (clearSessionCookie) {
    response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  }
  return response;
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value?.trim() || "";
    const user = await getUserFromSession(token || undefined);
    if (!user) {
      return unauthenticatedAuthResponse(Boolean(token));
    }
    const [activity, permissions] = await Promise.all([
      getActivity(user.id),
      getSessionPermissions(user),
    ]);
    const response = NextResponse.json({ user, activity, permissions });
    if (token && (await renewSession(token))) {
      response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    }
    return response;
  } catch (error) {
    return authServerError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body.action ?? "signin";
    const rateLimited = await checkAuthRateLimit(
      request,
      action === "signup" ? "signup" : "signin",
    );
    if (rateLimited) return rateLimited;

    if (action === "signup") {
      try {
        const birthMonth = Number(body.birthMonth);
        const birthDay = Number(body.birthDay);
        if (!validBirthday(birthMonth, birthDay)) {
          return NextResponse.json({ error: "Birth month and day are required." }, { status: 400 });
        }
        const user = await createUser({
          name: body.name,
          displayName: body.displayName,
          email: body.email,
          password: body.password,
          phone: body.phone,
          campusId: body.campusId ?? "colorado",
          participationType: parseMemberParticipationType(body.participationType),
        });
        await saveOwnBirthday(user.id, {
          month: birthMonth,
          day: birthDay,
          shareInCommunity: Boolean(body.shareInCommunity),
          notifyInApp: Boolean(body.notifyInApp),
          isMinor: Boolean(body.isMinor),
        });
        const groupIds = Array.isArray(body.groupIds)
          ? body.groupIds.map(String)
          : [];
        const ministryResults = await processSignupGroupSelections(
          { id: user.id, name: getPublicDisplayName(user), email: user.email },
          groupIds,
        );
        const linkedGifts = await linkGivingRecordsToUser(user.email, user.id);
        const publicUser = toPublicMember(user);
        afterAuthVerifiedStripeMemberSync(publicUser);
        const session = await createSession(user.id);
        const permissions = await getSessionPermissions(publicUser);
        const response = NextResponse.json(
          {
            user: publicUser,
            permissions,
            ministryResults,
            linkedGifts,
            givingStripeSyncAfter: true,
          },
          { status: 201 },
        );
        response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions());
        return response;
      } catch (error) {
        return NextResponse.json(
          { error: error instanceof Error ? error.message : "Sign up failed." },
          { status: 400 },
        );
      }
    }

    const user = await verifyCredentials(body.email, body.password);
    if (!user) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const linkedGifts = await linkGivingRecordsToUser(user.email, user.id);
    const publicUser = toPublicMember(user);
    afterAuthVerifiedStripeMemberSync(publicUser);
    const session = await createSession(user.id);
    const permissions = await getSessionPermissions(publicUser);
    const response = NextResponse.json({
      user: publicUser,
      permissions,
      linkedGifts,
      givingStripeSyncAfter: true,
    });
    response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions());
    return response;
  } catch (error) {
    return authServerError(error);
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { maxAge: 0, path: "/" });
  if (token) {
    const { deleteSession } = await import("@/lib/auth-server");
    await deleteSession(token);
  }
  return response;
}

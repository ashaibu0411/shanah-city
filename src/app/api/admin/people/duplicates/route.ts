import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  dismissDuplicatePair,
  getPersonDuplicateClusters,
  listUserMergeAudits,
} from "@/lib/person-duplicate-audit-server";
import { describeMergeFailure, mergeMemberAccounts } from "@/lib/person-merge-server";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (!(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin Group access required." }, { status: 403 });
  }

  const [clusters, audits] = await Promise.all([
    getPersonDuplicateClusters(),
    listUserMergeAudits(25),
  ]);

  return NextResponse.json({ clusters, audits });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (!(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin Group access required." }, { status: 403 });
  }

  const body = await request.json();
  const action = String(body.action ?? "");

  if (action === "dismiss") {
    const userIdA = String(body.userIdA ?? "");
    const userIdB = String(body.userIdB ?? "");
    if (!userIdA || !userIdB) {
      return NextResponse.json({ error: "Both member ids are required." }, { status: 400 });
    }
    await dismissDuplicatePair(userIdA, userIdB, user.id);
    const clusters = await getPersonDuplicateClusters();
    return NextResponse.json({ ok: true, clusters });
  }

  if (action === "merge" || action === "merge_preview") {
    const survivorUserId = String(body.survivorUserId ?? "");
    const absorbUserId = String(body.absorbUserId ?? "");
    if (!survivorUserId || !absorbUserId) {
      return NextResponse.json({ error: "Survivor and duplicate ids are required." }, { status: 400 });
    }

    try {
      const result = await mergeMemberAccounts({
        survivorUserId,
        absorbUserId,
        actorUserId: user.id,
        sessionToken: token,
        dryRun: action === "merge_preview",
      });
      if (result.blockedReason) {
        return NextResponse.json({ error: result.blockedReason, preview: result }, { status: 409 });
      }
      const clusters = action === "merge" ? await getPersonDuplicateClusters() : undefined;
      return NextResponse.json({ result, clusters });
    } catch (error) {
      return NextResponse.json(
        { error: describeMergeFailure(error) },
        { status: 400 },
      );
    }
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
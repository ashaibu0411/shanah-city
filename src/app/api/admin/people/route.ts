import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { canManageGivingRecords } from "@/lib/giving-access-server";
import { getAdminPeopleDirectory } from "@/lib/admin-people-server";
import { createAdminMember, getAdminPerson, updateAdminPerson } from "@/lib/admin-people-update-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");

  if (userId) {
    if (!(await canManageAsAdmin(user))) {
      return NextResponse.json({ error: "Admin Group access required." }, { status: 403 });
    }
    const person = await getAdminPerson(user.id, userId);
    if (!person) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }
    return NextResponse.json({ person });
  }

  const [isAdmin, canViewGiving] = await Promise.all([
    canManageAsAdmin(user),
    canManageGivingRecords(user),
  ]);
  if (!isAdmin && !canViewGiving) {
    return NextResponse.json({ error: "Admin Group access required." }, { status: 403 });
  }

  const people = await getAdminPeopleDirectory(user.id);
  return NextResponse.json({ people, canViewGiving });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin Group access required." }, { status: 403 });
  }
  const body = await request.json();
  if (body.action !== "create_member") {
    return NextResponse.json({ error: "Choose an action." }, { status: 400 });
  }
  try {
    const person = await createAdminMember(user.id, body);
    return NextResponse.json({ person }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not add this person." },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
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
  const userId = String(body.userId ?? "");

  if (!userId) {
    return NextResponse.json({ error: "Member id is required." }, { status: 400 });
  }

  try {
    const person = await updateAdminPerson(user.id, userId, body);
    return NextResponse.json({ person });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update member." },
      { status: 400 },
    );
  }
}

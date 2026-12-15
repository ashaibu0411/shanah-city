import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getMarriageDashboard, saveDashboardLayout } from "@/lib/couple-dashboard-server";

async function actor() {
  const cookieStore = await cookies();
  return getUserFromSession(cookieStore.get(SESSION_COOKIE)?.value);
}

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET() {
  const user = await actor();
  if (!user) return privateJson({ error: "Sign in required." }, 401);
  try {
    return privateJson(await getMarriageDashboard(user));
  } catch (error) {
    return privateJson({ error: error instanceof Error ? error.message : "Could not open Our Marriage." }, 403);
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return privateJson({ error: "Sign in required." }, 401);
  const body = (await request.json()) as Record<string, unknown>;
  try {
    const layout = await saveDashboardLayout(user, {
      order: body.order,
      hidden: body.hidden,
      restore: body.restore === true,
    });
    return privateJson({ layout });
  } catch (error) {
    return privateJson({ error: error instanceof Error ? error.message : "Could not save this layout." }, 400);
  }
}

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  try {
    const link = await assertActiveCoupleWorkspace(user);
    if (!useDatabase()) {
      return NextResponse.json({
        items: [],
        note: "Provider acceptance means the push service accepted the message. It does not confirm the phone displayed it.",
      });
    }
    const rows = await prisma.coupleNotifyDiagnostic.findMany({
      where: { coupleLinkId: link.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        kind: true,
        pushEnabled: true,
        hasWebSubscription: true,
        hasNativeToken: true,
        attempted: true,
        providerStatus: true,
        href: true,
        createdAt: true,
      },
    });
    return NextResponse.json({
      items: rows,
      note: "Provider acceptance means the push service accepted the message. It does not confirm the phone displayed it.",
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load diagnostics." },
      { status: 403 },
    );
  }
}

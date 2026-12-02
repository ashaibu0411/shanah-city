import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { isMiracleWallEnabled } from "@/lib/miracle-wall-feature";
import {
  listAnsweredTestimonies,
  listPublicMiracleWallRequests,
  submitMiracleWallRequest,
} from "@/lib/miracle-wall-server";
import { parseMiracleWallVisibility } from "@/lib/miracle-wall-types";

export async function GET(request: Request) {
  if (!isMiracleWallEnabled()) {
    return NextResponse.json({ error: "Miracle Wall is not enabled." }, { status: 404 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  const params = new URL(request.url).searchParams;
  if (params.get("view") === "testimonies") {
    const testimonies = await listAnsweredTestimonies();
    return NextResponse.json({ testimonies });
  }

  const requests = await listPublicMiracleWallRequests(user?.id);
  return NextResponse.json({ requests });
}

export async function POST(request: Request) {
  if (!isMiracleWallEnabled()) {
    return NextResponse.json({ error: "Miracle Wall is not enabled." }, { status: 404 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  if (String(body.company ?? "").trim()) {
    return NextResponse.json({ request: { received: true } });
  }
  const visibility = parseMiracleWallVisibility(body.visibility);
  if (!visibility) {
    return NextResponse.json({ error: "Choose how this request is shared." }, { status: 400 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  const formName = String(body.name ?? "").trim();
  const submitterName = formName || user?.displayName?.trim() || user?.name?.trim() || null;
  const formEmail = String(body.email ?? "").trim();
  const submitterEmail = formEmail || user?.email?.trim() || null;

  if (!submitterName) {
    return NextResponse.json({ error: "Add your first name." }, { status: 400 });
  }

  if ((visibility === "public" || visibility === "anonymous") && body.publicConsent !== true) {
    return NextResponse.json(
      { error: "Public or anonymous wall sharing requires explicit consent. Confidential requests do not." },
      { status: 400 },
    );
  }

  if (!user && visibility === "public" && !submitterName) {
    return NextResponse.json({ error: "Add your name or choose anonymous sharing." }, { status: 400 });
  }

  const kind = body.kind === "testimony" ? "testimony" : "prayer";
  if (kind === "testimony" && visibility === "confidential") {
    return NextResponse.json(
      { error: "A testimony for the wall must be public or anonymous." },
      { status: 400 },
    );
  }

  try {
    const record = await submitMiracleWallRequest({
      body: String(body.body ?? ""),
      visibility,
      submitterUserId: user?.id ?? null,
      submitterName,
      submitterEmail,
      kind,
    });
    return NextResponse.json({ request: record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not submit request.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  listWebsiteInquiries,
  replyToWebsiteInquiry,
  retryWebsiteInquiryEmails,
  updateWebsiteInquiry,
} from "@/lib/website-inquiry-server";
import { parseWebsiteInquiryStatus } from "@/lib/website-inquiry-types";

async function requireAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user || !(await canManageAsAdmin(user))) {
    return null;
  }
  return user;
}

export async function GET(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const search = params.get("q")?.trim();
  const status = parseWebsiteInquiryStatus(params.get("status"));
  const data = await listWebsiteInquiries({ search, status: status ?? undefined });
  return NextResponse.json(data);
}

export async function PATCH(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Inquiry id required." }, { status: 400 });
  }

  const status = body.status !== undefined ? parseWebsiteInquiryStatus(body.status) : undefined;
  if (body.status !== undefined && !status) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }

  const inquiry = await updateWebsiteInquiry(id, {
    status: status ?? undefined,
    adminNotes: body.adminNotes !== undefined ? String(body.adminNotes) : undefined,
    markRead: body.markRead === true,
  });

  if (!inquiry) {
    return NextResponse.json({ error: "Inquiry not found." }, { status: 404 });
  }

  return NextResponse.json({ inquiry });
}

export async function POST(request: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = (await request.json()) as Record<string, unknown>;
  if (body.action === "retry-emails") {
    const id = String(body.id ?? "").trim();
    if (!id) {
      return NextResponse.json({ error: "Inquiry id required." }, { status: 400 });
    }
    const result = await retryWebsiteInquiryEmails(id);
    if (!result) {
      return NextResponse.json({ error: "Inquiry not found." }, { status: 404 });
    }
    return NextResponse.json(result);
  }

  if (body.action !== "reply") {
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  }

  const id = String(body.id ?? "").trim();
  const replyBody = String(body.body ?? "").trim();
  if (!id || replyBody.length < 2) {
    return NextResponse.json({ error: "Inquiry id and reply message required." }, { status: 400 });
  }

  try {
    const result = await replyToWebsiteInquiry({
      id,
      body: replyBody,
      actor: { id: user.id, name: user.name },
    });
    if (!result) {
      return NextResponse.json({ error: "Inquiry not found." }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reply failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
import { NextResponse } from "next/server";
import {
  enforceRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit-server";
import { parseWebsiteInquiryCategory } from "@/lib/website-inquiry-types";
import { submitWebsiteInquiry } from "@/lib/website-inquiry-server";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rateLimit = await enforceRateLimit(`website-inquiry:${ip}`, {
    limit: 8,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse(rateLimit.retryAfterSeconds);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.website) {
    return NextResponse.json({ ok: true, message: "Thanks for contacting us." });
  }

  const fullName = String(body.fullName ?? "").trim().slice(0, 120);
  const organization = String(body.organization ?? "").trim().slice(0, 160);
  const email = String(body.email ?? "").trim().slice(0, 200);
  const phone = String(body.phone ?? "").trim().slice(0, 40);
  const subject = String(body.subject ?? "").trim().slice(0, 200);
  const message = String(body.message ?? "").trim().slice(0, 8000);
  const category = parseWebsiteInquiryCategory(body.category);

  if (fullName.length < 2) {
    return NextResponse.json({ error: "Please enter your full name." }, { status: 400 });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (subject.length < 2) {
    return NextResponse.json({ error: "Please enter a subject." }, { status: 400 });
  }
  if (message.length < 10) {
    return NextResponse.json({ error: "Please enter a message (at least 10 characters)." }, { status: 400 });
  }
  if (!category) {
    return NextResponse.json({ error: "Please choose an inquiry category." }, { status: 400 });
  }

  try {
    const inquiry = await submitWebsiteInquiry({
      fullName,
      organization: organization || undefined,
      email,
      phone: phone || undefined,
      subject,
      category,
      message,
      sourceIp: ip,
      userAgent: request.headers.get("user-agent")?.slice(0, 500),
    });

    return NextResponse.json({
      ok: true,
      message: "Thank you. We received your message and will respond soon.",
      id: inquiry.id,
    });
  } catch (error) {
    console.error("Website inquiry submit failed:", error);
    return NextResponse.json(
      { error: "We could not save your message right now. Please email us directly or try again shortly." },
      { status: 500 },
    );
  }
}
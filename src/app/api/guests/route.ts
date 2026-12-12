import { prisma } from "@/lib/db";
import { recordSmsConsent, normalizeUsPhone } from "@/lib/sms-server";
import { SMS_CONSENT_DISCLOSURE_VERSION } from "@/lib/sms-consent-copy";
import { canAccessFollowUp, canManageFollowUp } from "@/lib/follow-up-access-server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageGuestSubmissions } from "@/lib/frontliners-access-server";
import type { GuestSubmissionStatus } from "@/lib/frontliners-types";
import {
  deliverGuestSubmissionNotifications,
  retryGuestSubmissionNotifications,
} from "@/lib/guest-submission-notify-server";
import {
  addGuestSubmission,
  listGuestSubmissions,
  updateGuestSubmission,
} from "@/lib/guest-submission-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  enforceRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit-server";

function parseStatus(value: unknown): GuestSubmissionStatus | null {
  if (value === "new" || value === "contacted" || value === "archived") return value;
  return null;
}

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user || (!(await canManageGuestSubmissions(user)) && !(await canAccessFollowUp(user)))) {
    return NextResponse.json({ error: "Guest follow-up access required." }, { status: 403 });
  }

  const guests = await listGuestSubmissions();
  if (await canManageAsAdmin(user) || await canManageFollowUp(user)) return NextResponse.json({ guests });
  if (!(await canAccessFollowUp(user))) return NextResponse.json({ guests: [] });
  const assigned = await prisma.guestFollowUpAssignment.findMany({ where: { workerId: user.id }, select: { guestId: true } });
  const allowedIds = new Set(assigned.map(item => item.guestId));
  return NextResponse.json({ guests: guests.filter(guest => allowedIds.has(guest.id)).map(guest => ({ ...guest, notes: null })) });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rateLimit = await enforceRateLimit(`guest:submit:${ip}`, {
    limit: 5,
    windowSeconds: 60 * 60,
  });
  if (!rateLimit.allowed) {
    return rateLimitResponse(rateLimit.retryAfterSeconds);
  }

  const body = await request.json();

  if (body.website) {
    return NextResponse.json({ ok: true });
  }

  const name = String(body.name ?? "").trim();
  if (name.length < 2) {
    return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim();
  if (!email) {
    return NextResponse.json({ error: "Please enter your email." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const phone = String(body.phone ?? "").trim();
  if (!phone) {
    return NextResponse.json({ error: "Please enter your phone number." }, { status: 400 });
  }
  const phoneDigits = phone.replace(/\D/g, "");
  if (phoneDigits.length < 10) {
    return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  }

  if ((body.smsConsent === true || body.whatsAppConsent === true) && !normalizeUsPhone(phone)) {
    return NextResponse.json({ error: "A valid US phone number is required for SMS consent." }, { status: 400 });
  }

  const guest = await addGuestSubmission({
    name,
    email,
    phone,
    visitDate: body.visitDate ? String(body.visitDate).trim() : undefined,
    serviceTime: body.serviceTime ? String(body.serviceTime).trim() : undefined,
    isFirstVisit: body.isFirstVisit !== false,
    notes: body.notes ? String(body.notes).trim() : undefined,
  });

  if (guest?.id) {
    const preferences = ["any","none","email","phone","text","whatsapp"];
    const ministries = ["Men of Legacy","Transformed Women","Young Adults","Shanah Worship","Shanah Kids","Prayer Ministry"];
    await prisma.guestCareProfile.create({data:{
      guestId:guest.id,
      emailConsent:body.emailConsent===true,
      smsConsent:body.smsConsent===true,
      smsConsentAt:body.smsConsent===true?new Date():null,
      smsConsentSource:body.smsConsent===true?"guest-web-form":null,
      smsConsentDisclosureVersion:body.smsConsent===true?SMS_CONSENT_DISCLOSURE_VERSION:null,
      contactPreference:preferences.includes(body.contactPreference)?body.contactPreference:"any",
      wantsPrayer:body.wantsPrayer===true,
      wantsPastoralContact:body.wantsPastoralContact===true,
      ministryInterest:ministries.includes(body.ministryInterest)?body.ministryInterest:null,
    }});
  }
  if (guest?.id && body.smsConsent === true) {
    await recordSmsConsent(phone, "guest-web-form", SMS_CONSENT_DISCLOSURE_VERSION, name);
  }
  if (guest?.id && body.whatsAppConsent === true) {
    const normalized = normalizeUsPhone(phone);
    if (normalized) {
      await prisma.whatsAppContactState.upsert({
        where: { phone: normalized },
        create: { phone: normalized, optedIn: true, consentSource: "guest-web-form", consentAt: new Date() },
        update: {}, // Never clear a prior WhatsApp STOP through a public form.
      });
    }
  }
  const rating = Number(body.feedbackRating);
  const feedbackComment = typeof body.feedbackComment === "string" ? body.feedbackComment.trim().slice(0,500) : "";
  if (guest?.id && Number.isInteger(rating) && rating >= 1 && rating <= 5) {
    await prisma.guestFeedback.create({data:{guestId:guest.id,rating,comment:feedbackComment||null}});
  }

  let responseGuest = guest;
  if (guest?.id) {
    try {
      const delivery = await deliverGuestSubmissionNotifications(guest.id);
      if (delivery) {
        responseGuest = {
          ...guest,
          adminEmailStatus: delivery.adminEmailStatus,
          ackEmailStatus: delivery.ackEmailStatus,
        };
      }
    } catch (error) {
      console.error("Guest connect notification delivery failed:", error);
    }
  }

  return NextResponse.json({ guest: responseGuest, message: "Thanks for connecting with us!" });
}

export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user || !(await canManageGuestSubmissions(user))) {
    return NextResponse.json({ error: "Guest follow-up access required." }, { status: 403 });
  }

  const body = await request.json();
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Guest id is required." }, { status: 400 });
  }

  if (body.action === "retry-notifications") {
    if (!(await canManageAsAdmin(user)) && !(await canManageFollowUp(user))) {
      return NextResponse.json({ error: "Only administrators or follow-up leaders can retry notifications." }, { status: 403 });
    }
    const result = await retryGuestSubmissionNotifications(id, {
      forceAdmin: body.forceAdmin === true,
      forceAck: body.forceAck === true,
    });
    if (!result) {
      return NextResponse.json({ error: "Guest submission not found or missing email." }, { status: 404 });
    }
    const guests = await listGuestSubmissions();
    const guest = guests.find((entry) => entry.id === id);
    return NextResponse.json({ guest, delivery: result });
  }

  const status = parseStatus(body.status);
  if (!status) {
    return NextResponse.json({ error: "Guest status is required." }, { status: 400 });
  }

  if (!(await canManageAsAdmin(user)) && !(await canManageFollowUp(user))) {
    return NextResponse.json({ error: "Only Follow-Up Ministry leaders can change guest status. Record a contact outcome instead." }, { status: 403 });
  }
  const guest = await updateGuestSubmission(id, {
    status,
    reviewedBy: user.id,
    reviewedByName: user.name,
  });

  if (!guest) {
    return NextResponse.json({ error: "Guest submission not found." }, { status: 404 });
  }

  return NextResponse.json({ guest });
}

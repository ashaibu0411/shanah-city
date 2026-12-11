import { prisma } from "@/lib/db";
import { normalizeUsPhone } from "@/lib/sms-server";
import { NextResponse } from "next/server";
import { messagingIdentityMatches } from "@/lib/sms-policy";
import { recordSmsKeyword, verifyTwilioWebhook } from "@/lib/sms-server";
import { whatsAppKeyword } from "@/lib/communications/whatsapp-policy";

function emptyTwiml(result: string, status = 200) {
  return new Response("<Response></Response>", {
    status,
    headers: { "Content-Type": "text/xml", "Cache-Control": "no-store", "X-SMS-Keyword-Result": result },
  });
}

export async function POST(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/x-www-form-urlencoded")) return NextResponse.json({ error: "Unsupported request" }, { status: 415 });
  const body = await request.text();
  if (body.length > 8192) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  const params = Object.fromEntries(new URLSearchParams(body));
  const publicOrigin = process.env.TWILIO_WEBHOOK_BASE_URL;
  if (!publicOrigin) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  const url = publicOrigin.replace(/\/$/, "") + new URL(request.url).pathname;
  if (!verifyTwilioWebhook(url, params, request.headers.get("x-twilio-signature") ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  // WhatsApp opt-outs must never mutate SMS consent.
  if ((params.From ?? "").startsWith("whatsapp:")) {
    const phone = normalizeUsPhone(params.From.slice("whatsapp:".length));
    const keyword = whatsAppKeyword(params.Body ?? "");
    if (phone && keyword === "stop") {
      await prisma.whatsAppContactState.upsert({
        where: { phone },
        create: { phone, optedIn: false, optedOutAt: new Date(), consentSource: "carrier_stop" },
        update: { optedIn: false, optedOutAt: new Date(), consentSource: "carrier_stop" },
      });
    } else if (phone && (keyword === "start" || keyword === "help")) {
      const existing = await prisma.whatsAppContactState.findUnique({ where: { phone }, select: { phone: true } });
      if (!existing) {
        await prisma.whatsAppContactState.create({
          data: { phone, optedIn: false, consentSource: keyword === "start" ? "carrier_start" : "carrier_help", consentAt: new Date() },
        });
      }
    }
    if (phone) {
      const { recordInboundWhatsApp } = await import("@/lib/communications/whatsapp-inbox");
      await recordInboundWhatsApp({
        phone,
        body: params.Body ?? "",
        messageSid: (params.MessageSid ?? "").slice(0, 40) || null,
        profileName: params.ProfileName,
      }).catch(() => null);
    }
    return new Response("<Response></Response>", { headers: { "Content-Type": "text/xml", "Cache-Control": "no-store" } });
  }
  const identity = messagingIdentityMatches(
    { accountSid: params.AccountSid, messagingServiceSid: params.MessagingServiceSid },
    {
      accountSid: process.env.TWILIO_ACCOUNT_SID ?? "",
      messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID ?? "",
    },
  );
  if (!identity) return emptyTwiml("rejected", 403);
  const result = await recordSmsKeyword(params.From ?? "", params.Body ?? "", {
    messageSid: params.MessageSid,
    optOutType: params.OptOutType,
  });
  // Advanced Opt-out already replies to STOP, START and HELP. Do not send another reply.
  return emptyTwiml(result);
}

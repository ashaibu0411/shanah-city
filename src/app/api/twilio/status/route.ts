import { NextResponse } from "next/server";
import { recordSmsDeliveryStatus, verifyTwilioWebhook } from "@/lib/sms-server";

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
  // WhatsApp delivery receipts stay on the WhatsApp channel and do not create SMS history.
  if ((params.From ?? "").startsWith("whatsapp:") || (params.To ?? "").startsWith("whatsapp:")) {
    const { recordWhatsAppStatus } = await import("@/lib/communications/whatsapp-inbox");
    await recordWhatsAppStatus({
      messageSid: params.MessageSid ?? "",
      status: params.MessageStatus ?? "",
      errorCode: params.ErrorCode,
    }).catch(() => null);
    return new Response(null, { status: 204 });
  }
  const result = await recordSmsDeliveryStatus({
    messageSid: params.MessageSid ?? "",
    messageStatus: params.MessageStatus ?? "",
    errorCode: params.ErrorCode,
    accountSid: params.AccountSid,
    messagingServiceSid: params.MessagingServiceSid,
    price: params.Price,
  });
  if (result === "rejected") return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  return new Response(null, { status: 200 });
}

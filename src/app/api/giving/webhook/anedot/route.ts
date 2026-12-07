import { NextResponse } from "next/server";
import { anedotWebhookAccepting, anedotWebhookMaxBytes, anedotWebhookSecret } from "@/lib/anedot-env";
import { processAnedotWebhook } from "@/lib/anedot-webhook-server";

export const runtime = "nodejs";

function logAnedotWebhook(details: Record<string, string | number | boolean>) {
  console.info("[anedot-webhook]", JSON.stringify(details));
}

export async function POST(request: Request) {
  if (!anedotWebhookAccepting()) {
    logAnedotWebhook({ outcome: "not_configured", status: 503 });
    return NextResponse.json({ error: "Anedot webhook is not configured." }, { status: 503 });
  }

  const secret = anedotWebhookSecret();
  if (!secret) {
    return NextResponse.json({ error: "Anedot webhook is not configured." }, { status: 503 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  const maxBytes = anedotWebhookMaxBytes();
  if (contentLength > maxBytes) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > maxBytes) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }

  const signature = request.headers.get("x-request-signature");
  const requestId = request.headers.get("x-request-id");
  const eventName = request.headers.get("x-integration-event") || "missing";

  const result = await processAnedotWebhook({
    rawBody,
    signature,
    requestId,
    secret,
  });

  logAnedotWebhook({
    outcome: result.outcome,
    status: result.status,
    event: eventName,
    request: requestId?.trim() === "test-request-id" ? "test" : requestId?.trim() ? "live" : "missing",
    signaturePresent: Boolean(signature?.trim()),
    bytes: Buffer.byteLength(rawBody, "utf8"),
    hookshot: (request.headers.get("user-agent") || "").startsWith("Anedot-Hookshot/"),
  });

  return NextResponse.json(
    { ok: result.status < 400, outcome: result.outcome },
    { status: result.status },
  );
}

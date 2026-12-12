import { catalogTemplate, interpretProviderApproval, previewTemplate, templateBodyError, TWILIO_CONTENT_CONSOLE, type CatalogTemplate } from "@/lib/communications/template-catalog";

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function renderDraft(template: Pick<CatalogTemplate, "body" | "samples">, samples?: Record<string, string>) {
  return previewTemplate(template.body, samples ?? template.samples);
}

/** A saved Twilio SID is reused. A second Content resource is not created for the same text. */
export function templateResubmitAction(
  current: { providerSid: string | null; body: string; status: string } | null,
  body: string,
): "create" | "sync" | "in_progress" {
  if (current?.status === "submitting" && !current.providerSid) return "in_progress";
  if (current?.providerSid && /^HX[0-9a-f]{32}$/i.test(current.providerSid) && current.body === body) return "sync";
  return "create";
}

export async function requestProviderTemplate(input: {
  template: CatalogTemplate;
  accountSid: string;
  authToken: string;
  existingSid?: string | null;
  fetchImpl?: FetchLike;
}) {
  const error = templateBodyError(input.template.body);
  if (error) return { submitted: false, status: "draft" as const, providerSid: null, message: error, consoleUrl: TWILIO_CONTENT_CONSOLE };
  if (!input.accountSid || !input.authToken) {
    return {
      submitted: false,
      status: "draft" as const,
      providerSid: null,
      message: "Submit this draft in the Twilio Content Template Builder. This screen will not mark it approved.",
      consoleUrl: TWILIO_CONTENT_CONSOLE,
    };
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const auth = `Basic ${Buffer.from(`${input.accountSid}:${input.authToken}`).toString("base64")}`;
  const existingSid = input.existingSid && /^HX[0-9a-f]{32}$/i.test(input.existingSid) ? input.existingSid : "";
  if (existingSid) {
    const synced = await syncProviderTemplate({ providerSid: existingSid, accountSid: input.accountSid, authToken: input.authToken, fetchImpl });
    const status = synced.status === "approved" || synced.status === "rejected" || synced.status === "pending" ? synced.status : "pending" as const;
    return {
      submitted: false,
      status,
      providerSid: existingSid,
      message: "This template was already submitted. Its approval status was synchronized, and a second copy was not created.",
      consoleUrl: TWILIO_CONTENT_CONSOLE,
      reason: synced.reason,
    };
  }
  const variables = Object.keys(input.template.samples).length ? input.template.samples : undefined;
  const created = await fetchImpl("https://content.twilio.com/v1/Content", {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({
      friendly_name: input.template.key,
      language: "en",
      ...(variables ? { variables } : {}),
      types: { "twilio/text": { body: input.template.body } },
    }),
  });
  const createdPayload = await created.json().catch(() => null);
  const sid = createdPayload && typeof createdPayload === "object" && typeof (createdPayload as { sid?: string }).sid === "string"
    ? (createdPayload as { sid: string }).sid
    : "";
  if (!created.ok || !/^HX[0-9a-f]{32}$/i.test(sid)) {
    return {
      submitted: false,
      status: "draft" as const,
      providerSid: null,
      message: "Twilio did not accept this draft. Use the Content Template Builder and paste the approval result back with Sync.",
      consoleUrl: TWILIO_CONTENT_CONSOLE,
    };
  }
  const approval = await fetchImpl(`https://content.twilio.com/v1/Content/${sid}/ApprovalRequests/whatsapp`, {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ name: input.template.key, category: input.template.category }),
  });
  const approvalPayload = await approval.json().catch(() => null);
  if (!approval.ok) {
    return {
      submitted: false,
      status: "draft" as const,
      providerSid: sid,
      message: "Twilio saved the content but did not accept the WhatsApp approval request. Finish it in the Content Template Builder.",
      consoleUrl: TWILIO_CONTENT_CONSOLE,
    };
  }
  const interpreted = interpretProviderApproval(approvalPayload);
  return {
    submitted: true,
    status: interpreted.status === "approved" ? "approved" as const : interpreted.status === "rejected" ? "rejected" as const : "pending" as const,
    providerSid: sid,
    message: interpreted.status === "rejected" ? interpreted.reason ?? "The provider rejected this template." : "Submitted to Twilio. Approval is pending until Twilio confirms it.",
    consoleUrl: TWILIO_CONTENT_CONSOLE,
    reason: interpreted.reason,
  };
}

export async function syncProviderTemplate(input: { providerSid: string; accountSid: string; authToken: string; fetchImpl?: FetchLike }) {
  if (!/^HX[0-9a-f]{32}$/i.test(input.providerSid) || !input.accountSid || !input.authToken) {
    return { status: "draft" as const, reason: "Sync needs a Twilio content SID. Nothing was marked approved.", consoleUrl: TWILIO_CONTENT_CONSOLE };
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const auth = `Basic ${Buffer.from(`${input.accountSid}:${input.authToken}`).toString("base64")}`;
  const response = await fetchImpl(`https://content.twilio.com/v1/Content/${input.providerSid}/ApprovalRequests`, {
    headers: { Authorization: auth },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) return { status: "pending" as const, reason: "Twilio did not return an approval status.", consoleUrl: TWILIO_CONTENT_CONSOLE };
  const interpreted = interpretProviderApproval({ ...(payload && typeof payload === "object" ? payload : {}), sid: input.providerSid });
  return { status: interpreted.status, reason: interpreted.reason, consoleUrl: TWILIO_CONTENT_CONSOLE };
}

export function draftFromCatalog(key: string, body?: string) {
  const seed = catalogTemplate(key);
  if (!seed) return null;
  return { ...seed, body: body?.trim() || seed.body };
}

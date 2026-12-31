import { catalogTemplate, isPreparedUtilityReplacement, normalizeProviderCategory, whatsAppCategoryBlockReason, interpretProviderApproval, previewTemplate, templateBodyError, TWILIO_CONTENT_CONSOLE, whatsAppSubmissionIssues, type CatalogTemplate } from "@/lib/communications/template-catalog";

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
  authorizePreparedUtilitySubmission?: boolean;
  onContentCreated?: (sid: string) => Promise<void>;
}) {
  const canonical = catalogTemplate(input.template.key);
  const authorizedHeld = input.authorizePreparedUtilitySubmission === true && isPreparedUtilityReplacement(input.template.key)
    && canonical?.submissionHeld === true && canonical.category === "UTILITY"
    && input.template.category === canonical.category && input.template.body === canonical.body
    && JSON.stringify(input.template.samples) === JSON.stringify(canonical.samples);
  if ((input.template.submissionHeld || canonical?.submissionHeld) && !authorizedHeld) return { submitted: false, status: "draft" as const, providerSid: null, message: "This replacement is held for review. Nothing was submitted or sent.", consoleUrl: TWILIO_CONTENT_CONSOLE };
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
    if (synced.syncError) {
      return {
        submitted: false,
        status: "draft" as const,
        syncError: synced.syncError,
        providerSid: existingSid,
        message: "Twilio could not be reached. The existing Content SID and approval status were left unchanged.",
        consoleUrl: TWILIO_CONTENT_CONSOLE,
      };
    }
    return {
      submitted: false,
      status: synced.status,
      syncError: null,
      providerSid: existingSid,
      message: "This template was already submitted. Its approval status was synchronized, and a second copy was not created.",
      consoleUrl: TWILIO_CONTENT_CONSOLE,
      reason: synced.reason,
    };
  }
  const submissionIssue = whatsAppSubmissionIssues(input.template);
  if (submissionIssue) {
    return {
      submitted: false,
      status: "draft" as const,
      providerSid: null,
      message: `${submissionIssue} A new Content resource was not created.`,
      consoleUrl: TWILIO_CONTENT_CONSOLE,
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
    if (authorizedHeld && (created.ok || created.status >= 500)) throw new Error("Uncertain provider content creation.");
    return {
      submitted: false,
      status: "draft" as const,
      providerSid: null,
      message: "Twilio did not accept this draft. Use the Content Template Builder and paste the approval result back with Sync.",
      consoleUrl: TWILIO_CONTENT_CONSOLE,
    };
  }
  // For the held replacements persist the Content SID before the approval request.
  // If the request is interrupted, never create a second Content resource.
  if (authorizedHeld && input.onContentCreated) await input.onContentCreated(sid);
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

export const PROVIDER_SYNC_UNAVAILABLE = "Twilio did not return an approval status.";
export const PROVIDER_CATEGORY_UNAVAILABLE = "Twilio did not return a recognized WhatsApp category.";

/** A failed provider read is not an approval status. Pending is only a status Twilio actually returned. */
export function providerSyncOutcome(input: { httpOk: boolean; payload: unknown; providerSid: string }) {
  const failure = (syncError: string) => ({ status: "draft" as const, reason: null, providerCategory: null, syncError });
  if (!input.httpOk || !input.payload || typeof input.payload !== "object") return failure(PROVIDER_SYNC_UNAVAILABLE);
  const payload = input.payload as Record<string, unknown>;
  if (typeof payload.sid !== "string" || payload.sid !== input.providerSid) return failure(PROVIDER_SYNC_UNAVAILABLE);
  const whatsapp = payload.whatsapp && typeof payload.whatsapp === "object" ? payload.whatsapp as Record<string, unknown> : null;
  const interpreted = interpretProviderApproval(payload);
  if (interpreted.status !== "approved" && interpreted.status !== "pending" && interpreted.status !== "rejected") return failure(PROVIDER_SYNC_UNAVAILABLE);
  const providerCategory = normalizeProviderCategory(whatsapp?.category);
  if (!providerCategory) return failure(PROVIDER_CATEGORY_UNAVAILABLE);
  return { status: interpreted.status, reason: interpreted.reason, providerCategory, syncError: null };
}

/** Preserve previously recorded evidence on a failed provider read; never enable a workflow. */
export function approvalPatchFromSync(
  current: { status: string; providerSid: string | null; rejectionReason: string | null; workflowEnabled: boolean; category?: string; providerCategory?: string | null },
  result: { status: string; reason: string | null; syncError: string | null; providerCategory?: string | null },
) {
  if (result.syncError) {
    return {
      status: current.status,
      providerSid: current.providerSid,
      providerCategory: current.providerCategory ?? null,
      rejectionReason: current.rejectionReason,
      workflowEnabled: current.workflowEnabled,
      syncError: result.syncError,
      recordSync: false,
    };
  }
  const keepOriginalRejection = result.status === "rejected" && current.status === "rejected" && Boolean(current.rejectionReason);
  return {
    status: result.status,
    providerSid: current.providerSid,
    providerCategory: result.providerCategory ?? null,
    rejectionReason: keepOriginalRejection ? current.rejectionReason : result.status === "rejected" ? result.reason || "The provider rejected this template." : null,
    workflowEnabled: result.status === "approved" && !whatsAppCategoryBlockReason(current.category ?? "", result.providerCategory) ? current.workflowEnabled : false,
    syncError: null,
    recordSync: true,
  };
}

export async function syncProviderTemplate(input: { providerSid: string; accountSid: string; authToken: string; fetchImpl?: FetchLike }) {
  if (!/^HX[0-9a-f]{32}$/i.test(input.providerSid) || !input.accountSid || !input.authToken) {
    return { status: "draft" as const, reason: null, providerCategory: null, syncError: "Sync needs a Twilio content SID. Nothing was marked approved.", consoleUrl: TWILIO_CONTENT_CONSOLE };
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const auth = `Basic ${Buffer.from(`${input.accountSid}:${input.authToken}`).toString("base64")}`;
  let response: Response;
  try {
    response = await fetchImpl(`https://content.twilio.com/v1/Content/${input.providerSid}/ApprovalRequests`, {
      headers: { Authorization: auth },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { status: "draft" as const, reason: null, providerCategory: null, syncError: PROVIDER_SYNC_UNAVAILABLE, consoleUrl: TWILIO_CONTENT_CONSOLE };
  }
  const payload = await response.json().catch(() => null);
  const outcome = providerSyncOutcome({ httpOk: response.ok, payload, providerSid: input.providerSid });
  return { ...outcome, consoleUrl: TWILIO_CONTENT_CONSOLE };
}

export function draftFromCatalog(key: string, body?: string) {
  const seed = catalogTemplate(key);
  if (!seed) return null;
  return { ...seed, body: body?.trim() || seed.body };
}

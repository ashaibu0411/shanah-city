import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { composeOutboundSms } from "@/lib/communications/sms-compose";
import {
  approveCommunicationCampaign,
  cancelCommunicationCampaign,
  pauseCommunicationCampaign,
  resumeCommunicationCampaign,
  reviewOutboundSms,
  transmitCommunicationCampaign,
  setCommunicationControl,
  cancelPendingCampaigns,
  communicationScheduleHistory,
  communicationWhatsAppInbox,
  communicationHistory,
  communicationTemplates,
  communicationsOverview,
  consentDirectory,
  communicationUsage,
  loadCommunicationsAccess,
  saveCommunicationCampaign,
  saveCommunicationSettings,
  saveCommunicationTemplate,
  searchCommunicationMembers,
  summarizeAudience,
} from "@/lib/communications/server";
import { enforceRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit-server";

async function actor() {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return null;
  const loaded = await loadCommunicationsAccess(user.id);
  if (!loaded.access.allowed) return null;
  return { user, ...loaded };
}

export async function GET(request: Request) {
  const current = await actor();
  if (!current) return NextResponse.json({ error: "Communications access required." }, { status: 403 });
  const url = new URL(request.url);
  const view = url.searchParams.get("view") ?? "overview";
  try {
    if (view === "overview") return NextResponse.json(await communicationsOverview(current.user.id));
    if (view === "templates") return NextResponse.json({ templates: await communicationTemplates(current.user.id) });
    if (view === "history") return NextResponse.json(await communicationHistory(current.user.id));
    if (view === "consent") return NextResponse.json({ records: await consentDirectory(current.user.id, url.searchParams.get("q") ?? "") });
    if (view === "usage") return NextResponse.json(await communicationUsage(current.user.id));
    if (view === "audience") {
      const summary = await summarizeAudience(current.access, current.groups, url.searchParams.get("audience") ?? "members", url.searchParams.get("memberId") ?? "");
      return NextResponse.json({ summary, audiences: (await communicationsOverview(current.user.id)).audiences });
    }
    if (view === "search") return NextResponse.json({ members: await searchCommunicationMembers(current.user.id, url.searchParams.get("q") ?? "") });
    if (view === "schedule-history") return NextResponse.json({ runs: await communicationScheduleHistory(current.user.id) });
    if (view === "whatsapp") return NextResponse.json(await communicationWhatsAppInbox(current.user.id, url.searchParams.get("q") ?? "", url.searchParams.get("phone") ?? ""));
    if (view === "whatsapp-templates" || view === "workflows") {
      const { listWhatsAppContentTemplates } = await import("@/lib/communications/whatsapp-content-server");
      return NextResponse.json(await listWhatsAppContentTemplates(current.user.id));
    }
    if (view === "whatsapp-test-history" || view === "whatsapp-test-provider") {
      if (current.access.role !== "senior_pastor") return NextResponse.json({ error: "Senior Pastor access required." }, { status: 403 });
      const tests = await import("@/lib/communications/whatsapp-controlled-test-server");
      const response = view === "whatsapp-test-history"
        ? { tests: await tests.listWhatsAppControlledTests(current.user.id) }
        : { provider: await tests.lookupWhatsAppControlledTest(current.user.id, url.searchParams.get("id") ?? "") };
      return NextResponse.json(response, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (view === "whatsapp-controlled-test") {
      const { prepareWhatsAppControlledTest } = await import("@/lib/communications/whatsapp-controlled-test-server");
      return NextResponse.json(await prepareWhatsAppControlledTest(current.user.id, url.searchParams.get("key") ?? ""));
    }
    if (view === "preferences") {
      const { preferenceSummary } = await import("@/lib/communications/whatsapp-content-server");
      return NextResponse.json(await preferenceSummary(current.user.id));
    }
    return NextResponse.json({ error: "Unknown view." }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load communications." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  const current = await actor();
  if (!current) return NextResponse.json({ error: "Communications access required." }, { status: 403 });
  const limit = await enforceRateLimit(`communications:${current.user.id}:${getClientIp(request)}`, { limit: 30, windowSeconds: 15 * 60 });
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  const body = await request.json().catch(() => null);
  if (!body || typeof body.action !== "string") return NextResponse.json({ error: "Choose an action." }, { status: 400 });
  try {
    if (body.action === "preview") {
      const preview = composeOutboundSms(String(body.body ?? ""));
      return NextResponse.json({ ...preview, subject: String(body.subject ?? ""), willSend: false });
    }
    if (body.action === "save") {
      const saved = await saveCommunicationCampaign(current.user.id, {
        idempotencyKey: String(body.idempotencyKey ?? ""),
        title: String(body.title ?? ""),
        subject: String(body.subject ?? ""),
        body: String(body.body ?? ""),
        audienceKey: String(body.audienceKey ?? ""),
        memberId: String(body.memberId ?? ""),
        channels: Array.isArray(body.channels) ? body.channels.map(String) : [],
        requestedStatus: String(body.requestedStatus ?? "draft"),
        scheduledFor: String(body.scheduledFor ?? ""),
        recurrence: String(body.recurrence ?? ""),
        recurrenceWeekday: Number(body.recurrenceWeekday),
        recurrenceTime: String(body.recurrenceTime ?? ""),
      });
      return NextResponse.json(saved);
    }
    if (body.action === "review") {
      const review = await reviewOutboundSms(current.user.id, {
        body: String(body.body ?? ""),
        audienceKey: String(body.audienceKey ?? ""),
        memberId: String(body.memberId ?? ""),
        campaignKey: String(body.campaignKey ?? "preview"),
      });
      return NextResponse.json({ ...review, willSend: false });
    }
    if (body.action === "whatsapp-reply" || body.action === "whatsapp-update") {
      const inbox = await import("@/lib/communications/whatsapp-inbox");
      if (body.action === "whatsapp-update") {
        return NextResponse.json(await inbox.updateWhatsAppConversation(current.user.id, current.access, {
          phone: String(body.phone ?? ""),
          status: String(body.status ?? ""),
          assign: body.assign === "me" || body.assign === "clear" ? body.assign : undefined,
          notes: typeof body.notes === "string" ? body.notes : undefined,
        }));
      }
      return NextResponse.json(await inbox.replyToWhatsApp(current.access, {
        phone: String(body.phone ?? ""),
        body: String(body.body ?? ""),
        templateSid: String(body.templateSid ?? ""),
      }));
    }
    if (body.action === "transmit") {
      const result = await transmitCommunicationCampaign(current.user.id, { id: String(body.id ?? ""), confirm: body.confirm === true, confirmBulk: body.confirmBulk === true });
      return NextResponse.json(result);
    }
    if (body.action === "control") {
      const setting = await setCommunicationControl(current.user.id, String(body.key ?? ""), body.enabled === true);
      return NextResponse.json({ setting, willSend: false });
    }
    if (body.action === "cancel-pending") return NextResponse.json({ ...(await cancelPendingCampaigns(current.user.id)), willSend: false });
    if (body.action === "cancel") return NextResponse.json({ campaign: await cancelCommunicationCampaign(current.user.id, String(body.id ?? "")) });
    if (body.action === "approve") return NextResponse.json({ campaign: await approveCommunicationCampaign(current.user.id, String(body.id ?? "")), willSend: false });
    if (body.action === "pause") return NextResponse.json({ campaign: await pauseCommunicationCampaign(current.user.id, String(body.id ?? "")), willSend: false });
    if (body.action === "resume") return NextResponse.json({ campaign: await resumeCommunicationCampaign(current.user.id, String(body.id ?? "")), willSend: false });
    if (body.action === "template") return NextResponse.json({ template: await saveCommunicationTemplate(current.user.id, { key: String(body.key ?? ""), title: String(body.title ?? ""), subject: String(body.subject ?? ""), body: String(body.body ?? "") }) });
    if (body.action === "whatsapp-template-save" || body.action === "whatsapp-template-submit" || body.action === "whatsapp-template-sync" || body.action === "whatsapp-template-sync-all" || body.action === "whatsapp-template-workflow" || body.action === "whatsapp-template-test") {
      const content = await import("@/lib/communications/whatsapp-content-server");
      if (body.action === "whatsapp-template-save") {
        return NextResponse.json({ template: await content.saveWhatsAppContentDraft(current.user.id, { key: String(body.key ?? ""), title: String(body.title ?? ""), body: String(body.body ?? "") }), willSend: false });
      }
      if (body.action === "whatsapp-template-submit") return NextResponse.json(await content.submitWhatsAppContentDraft(current.user.id, String(body.key ?? ""), body.confirmPreparedSubmission === true));
      if (body.action === "whatsapp-template-sync") return NextResponse.json(await content.syncWhatsAppContentDraft(current.user.id, String(body.key ?? "")));
      if (body.action === "whatsapp-template-sync-all") return NextResponse.json(await content.syncAllWhatsAppContent(current.user.id));
      if (body.action === "whatsapp-template-workflow") return NextResponse.json(await content.setWhatsAppWorkflow(current.user.id, String(body.key ?? ""), body.enabled === true));
      const { sendWhatsAppControlledTest } = await import("@/lib/communications/whatsapp-controlled-test-server");
      return NextResponse.json(await sendWhatsAppControlledTest(current.user.id, {
        key: String(body.key ?? ""),
        phone: String(body.phone ?? ""),
        idempotencyKey: String(body.idempotencyKey ?? ""),
        confirmRecipient: body.confirmRecipient === true,
        confirmSend: body.confirmSend === true,
        confirmResend: body.confirmResend === true,
      }));
    }
    if (body.action === "settings") return NextResponse.json({ setting: await saveCommunicationSettings(current.user.id, Number(body.spendLimitCents)) });
    return NextResponse.json({ error: "That action is not available." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save." }, { status: 400 });
  }
}

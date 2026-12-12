import { prisma } from "@/lib/db";
import { loadCommunicationsAccess } from "@/lib/communications/server";
import { WORKFLOW_REGISTRY, catalogTemplate, previewTemplate, templateBodyError, WHATSAPP_TEMPLATE_CATALOG } from "@/lib/communications/template-catalog";
import { draftFromCatalog, requestProviderTemplate, syncProviderTemplate } from "@/lib/communications/whatsapp-content";

function missingTable(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2021";
}

export async function listWhatsAppContentTemplates(userId: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.allowed) throw new Error("Communications access required.");
  let saved: {
    key: string;
    title: string;
    body: string;
    status: string;
    providerSid: string | null;
    rejectionReason: string | null;
    workflowEnabled: boolean;
    category: string;
    lastSyncedAt: Date | null;
    testStatus: string;
  }[] = [];
  try {
    saved = await prisma.whatsAppContentTemplate.findMany();
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
  const byKey = new Map(saved.map((row) => [row.key, row]));
  const templates = WHATSAPP_TEMPLATE_CATALOG.map((seed) => {
    const row = byKey.get(seed.key);
    const status = row?.status === "approved" && row.providerSid ? "approved" : row?.status === "approved" ? "pending" : row?.status ?? "draft";
    return {
      ...seed,
      title: row?.title || seed.title,
      body: row?.body || seed.body,
      category: row?.category || seed.category,
      status,
      providerSid: row?.providerSid ?? null,
      rejectionReason: row?.rejectionReason ?? null,
      workflowEnabled: Boolean(row?.workflowEnabled && status === "approved"),
      lastSyncedAt: row?.lastSyncedAt?.toISOString() ?? null,
      testStatus: row?.testStatus || "not_tested",
      preview: previewTemplate(row?.body || seed.body, seed.samples),
    };
  });
  const workflows = WORKFLOW_REGISTRY.map((item) => {
    const template = templates.find((row) => row.workflow === item.key);
    return {
      ...item,
      templateStatus: template?.status ?? "draft",
      workflowEnabled: Boolean(template?.workflowEnabled),
      sending: false,
    };
  });
  return { templates, workflows, canEdit: access.canManageTemplates };
}

async function requireEditor(userId: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canManageTemplates) throw new Error("Template editing is limited to church administrators.");
  return access;
}

export async function saveWhatsAppContentDraft(userId: string, input: { key: string; title: string; body: string }) {
  await requireEditor(userId);
  const seed = catalogTemplate(input.key);
  if (!seed) throw new Error("Choose one of the church templates.");
  const body = input.body.trim();
  const error = templateBodyError(body);
  if (error) throw new Error(error);
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key: seed.key } });
  const changed = current && current.body !== body;
  return prisma.whatsAppContentTemplate.upsert({
    where: { key: seed.key },
    create: {
      key: seed.key,
      ministry: seed.ministry,
      category: seed.category,
      title: input.title.trim().slice(0, 120) || seed.title,
      body,
      samples: seed.samples,
      status: "draft",
      updatedBy: userId,
    },
    update: {
      title: input.title.trim().slice(0, 120) || seed.title,
      body,
      category: seed.category,
      status: changed ? "draft" : current?.status ?? "draft",
      providerSid: changed ? null : current?.providerSid,
      rejectionReason: changed ? null : current?.rejectionReason,
      workflowEnabled: changed ? false : current?.workflowEnabled,
      updatedBy: userId,
    },
  });
}

export async function submitWhatsAppContentDraft(userId: string, key: string) {
  await requireEditor(userId);
  const seed = catalogTemplate(key);
  if (!seed) throw new Error("Choose one of the church templates.");
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key } });
  const template = draftFromCatalog(key, current?.body);
  if (!template) throw new Error("Choose one of the church templates.");
  const result = await requestProviderTemplate({
    template,
    accountSid: process.env.TWILIO_ACCOUNT_SID?.trim() ?? "",
    authToken: process.env.TWILIO_AUTH_TOKEN?.trim() ?? "",
  });
  await prisma.whatsAppContentTemplate.upsert({
    where: { key },
    create: {
      key,
      ministry: seed.ministry,
      category: seed.category,
      title: seed.title,
      body: template.body,
      samples: seed.samples,
      status: result.status,
      providerSid: result.providerSid,
      rejectionReason: result.status === "rejected" ? result.message : null,
      workflowEnabled: false,
      lastSyncedAt: new Date(),
      testStatus: "not_tested",
      updatedBy: userId,
    },
    update: {
      status: result.status === "approved" ? "approved" : result.status,
      providerSid: result.providerSid ?? current?.providerSid,
      rejectionReason: result.status === "rejected" ? result.message : null,
      workflowEnabled: false,
      lastSyncedAt: new Date(),
      testStatus: "not_tested",
      updatedBy: userId,
    },
  });
  return { ...result, willSend: false };
}

export async function syncWhatsAppContentDraft(userId: string, key: string) {
  await requireEditor(userId);
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key } });
  if (!current?.providerSid) {
    return { status: current?.status ?? "draft", willSend: false, message: "This draft has no Twilio content SID yet. Submit it or create it in the Twilio Console, then sync." };
  }
  const result = await syncProviderTemplate({
    providerSid: current.providerSid,
    accountSid: process.env.TWILIO_ACCOUNT_SID?.trim() ?? "",
    authToken: process.env.TWILIO_AUTH_TOKEN?.trim() ?? "",
  });
  await prisma.whatsAppContentTemplate.update({
    where: { key },
    data: {
      status: result.status,
      rejectionReason: result.reason,
      workflowEnabled: result.status === "approved" ? current.workflowEnabled : false,
      lastSyncedAt: new Date(),
      updatedBy: userId,
    },
  });
  return { ...result, willSend: false };
}

export async function setWhatsAppWorkflow(userId: string, key: string, enabled: boolean) {
  await requireEditor(userId);
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key } });
  if (enabled && (current?.status !== "approved" || !current.providerSid)) {
    throw new Error("A workflow can be marked ready only after Twilio reports the template approved.");
  }
  await prisma.whatsAppContentTemplate.update({
    where: { key },
    data: { workflowEnabled: enabled, updatedBy: userId },
  });
  return { workflowEnabled: enabled, sending: false, willSend: false, message: enabled ? "Marked ready. Sending stays off until a controlled test is authorized." : "Workflow paused. Nothing was sent." };
}

export async function preferenceSummary(userId: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.allowed) throw new Error("Communications access required.");
  try {
    const rows = await prisma.communicationPreference.findMany({ select: { purpose: true, channel: true, enabled: true, withdrawnAt: true } });
    const active = rows.filter((row) => row.enabled && !row.withdrawnAt).length;
    return { saved: rows.length, active, withdrawn: rows.filter((row) => row.withdrawnAt).length, autoOptIn: false };
  } catch (error) {
    if (!missingTable(error)) throw error;
    return { saved: 0, active: 0, withdrawn: 0, autoOptIn: false };
  }
}

import { prisma } from "@/lib/db";
import { loadCommunicationsAccess } from "@/lib/communications/server";
import { WORKFLOW_REGISTRY, catalogTemplate, canAuthorizePreparedUtilitySubmission, isPreparedUtilityReplacement, normalizeProviderCategory, whatsAppCategoryBlockReason, previewTemplate, summarizeRejectionEvidence, templateBodyError, WHATSAPP_TEMPLATE_CATALOG } from "@/lib/communications/template-catalog";
import { approvalPatchFromSync, draftFromCatalog, PROVIDER_SYNC_UNAVAILABLE, requestProviderTemplate, syncProviderTemplate, templateResubmitAction } from "@/lib/communications/whatsapp-content";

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
    providerCategory: string | null;
    lastSyncedAt: Date | null;
    syncError: string | null;
    testStatus: string;
  }[] = [];
  try {
    saved = await prisma.whatsAppContentTemplate.findMany();
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
  let evidence: { templateKey: string; source: string; payload: unknown; capturedAt: Date }[] = [];
  try {
    evidence = await prisma.whatsAppTemplateRejectionEvidence.findMany({
      orderBy: { capturedAt: "desc" },
      select: { templateKey: true, source: true, payload: true, capturedAt: true },
    });
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
  const evidenceByKey = new Map<string, { source: string; payload: unknown }>();
  for (const row of evidence) {
    if (!evidenceByKey.has(row.templateKey) && row.source === "approval") evidenceByKey.set(row.templateKey, row);
  }
  const byKey = new Map(saved.map((row) => [row.key, row]));
  const templates = WHATSAPP_TEMPLATE_CATALOG.map((seed) => {
    const row = byKey.get(seed.key);
    const status = row?.status === "approved" && row.providerSid ? "approved" : row?.status === "approved" ? "pending" : row?.status ?? "draft";
    return {
      ...seed,
      title: row?.title || seed.title,
      body: row?.body || seed.body,
      category: seed.category,
      providerCategory: normalizeProviderCategory(row?.providerCategory),
      categoryBlockReason: whatsAppCategoryBlockReason(seed.category, row?.providerCategory, row?.syncError),
      status,
      providerSid: row?.providerSid ?? null,
      rejectionReason: row?.rejectionReason ?? null,
      workflowEnabled: Boolean(row?.workflowEnabled && status === "approved"),
      lastSyncedAt: row?.lastSyncedAt?.toISOString() ?? null,
      syncError: row?.syncError ?? null,
      testStatus: row?.testStatus || "not_tested",
      providerEvidence: summarizeRejectionEvidence(evidenceByKey.get(seed.key)?.payload ?? null),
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
  return { templates, workflows, canEdit: access.canManageTemplates, canRunControlledTest: access.role === "senior_pastor" };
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
  if (isPreparedUtilityReplacement(seed.key)) throw new Error("The reviewed Utility replacement is read-only. Its original approved wording and Content SID are preserved.");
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
      providerCategory: changed ? null : current?.providerCategory,
      lastSyncedAt: changed ? null : current?.lastSyncedAt,
      syncError: changed ? null : current?.syncError,
      testStatus: changed ? "not_tested" : current?.testStatus,
      rejectionReason: changed ? null : current?.rejectionReason,
      workflowEnabled: changed ? false : current?.workflowEnabled,
      updatedBy: userId,
    },
  });
}

export async function submitWhatsAppContentDraft(userId: string, key: string, confirmPreparedSubmission = false) {
  const access = await requireEditor(userId);
  const seed = catalogTemplate(key);
  if (!seed) throw new Error("Choose one of the church templates.");
  const authorizePreparedUtilitySubmission = canAuthorizePreparedUtilitySubmission(key, access.role, confirmPreparedSubmission);
  if (seed.submissionHeld) {
    if (!authorizePreparedUtilitySubmission) return { submitted: false, status: "draft" as const, providerSid: null, willSend: false, message: "This replacement is held until the Senior Pastor explicitly authorizes approval submission. Nothing was sent." };
  }
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key } });
  if (authorizePreparedUtilitySubmission && current?.providerSid) return syncWhatsAppContentDraft(userId, key);
  if (authorizePreparedUtilitySubmission && current && (current.body !== seed.body || current.title !== seed.title)) {
    return { submitted: false, status: "draft" as const, providerSid: null, willSend: false, message: "The saved draft differs from the reviewed wording. No submission was made." };
  }
  const template = draftFromCatalog(key, current?.body);
  if (!template) throw new Error("Choose one of the church templates.");
  const action = templateResubmitAction(current, template.body);
  if (action === "sync") return syncWhatsAppContentDraft(userId, key);
  if (action === "in_progress") {
    return { submitted: false, status: "draft" as const, providerSid: null, willSend: false, message: "A submission is already in progress. A second copy was not created." };
  }
  if (action === "create" && !current) {
    try {
      await prisma.whatsAppContentTemplate.create({
        data: {
          key,
          ministry: seed.ministry,
          category: seed.category,
          title: seed.title,
          body: template.body,
          samples: seed.samples,
          status: "submitting",
          workflowEnabled: false,
          testStatus: "not_tested",
          updatedBy: userId,
        },
      });
    } catch {
      return { submitted: false, status: "draft" as const, providerSid: null, willSend: false, message: "A submission is already in progress. A second copy was not created." };
    }
  }
  if (action === "create" && current) {
    const claim = await prisma.whatsAppContentTemplate.updateMany({
      where: { key, providerSid: null, status: { in: ["draft", "rejected"] } },
      data: { status: "submitting", updatedBy: userId },
    });
    if (claim.count === 0) {
      const again = await prisma.whatsAppContentTemplate.findUnique({ where: { key } });
      if (again?.providerSid) {
        return syncWhatsAppContentDraft(userId, key);
      }
      return { submitted: false, status: "draft" as const, providerSid: null, willSend: false, message: "A submission is already in progress. A second copy was not created." };
    }
  }
  let result: Awaited<ReturnType<typeof requestProviderTemplate>>;
  try {
    result = await requestProviderTemplate({
      template,
      accountSid: process.env.TWILIO_ACCOUNT_SID?.trim() ?? "",
      authToken: process.env.TWILIO_AUTH_TOKEN?.trim() ?? "",
      existingSid: null,
      authorizePreparedUtilitySubmission,
      ...(authorizePreparedUtilitySubmission ? { onContentCreated: async (sid: string) => {
        await prisma.whatsAppContentTemplate.update({ where: { key }, data: { providerSid: sid, workflowEnabled: false, updatedBy: userId } });
      } } : {}),
    });
  } catch (error) {
    if (authorizePreparedUtilitySubmission) {
      // The provider may have created content or received the approval request.
      // Preserve the claim and any recorded SID until reconciled; never retry a create blindly.
      return { submitted: false, status: "submitting" as const, providerSid: null, willSend: false, message: "The provider result is uncertain. Check the existing Content record in Twilio before any retry. Nothing was sent." };
    }
    if (current?.providerSid) {
      await prisma.whatsAppContentTemplate.update({ where: { key }, data: { syncError: PROVIDER_SYNC_UNAVAILABLE, updatedBy: userId } }).catch(() => null);
    } else {
      await prisma.whatsAppContentTemplate.update({ where: { key }, data: { status: "draft", updatedBy: userId } }).catch(() => null);
    }
    throw error;
  }
  if ("syncError" in result && result.syncError) {
    if (current) {
      await prisma.whatsAppContentTemplate.update({
        where: { key },
        data: { syncError: result.syncError, updatedBy: userId },
      });
    }
    return { ...result, willSend: false };
  }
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
      providerCategory: null,
      providerSid: result.providerSid ?? current?.providerSid,
      rejectionReason: result.status === "rejected" ? result.message : null,
      workflowEnabled: false,
      lastSyncedAt: new Date(),
      syncError: null,
      testStatus: "not_tested",
      updatedBy: userId,
    },
  });
  return { ...result, willSend: false };
}

export async function syncWhatsAppContentDraft(userId: string, key: string) {
  await requireEditor(userId);
  const seed = catalogTemplate(key);
  if (!seed) throw new Error("Choose one of the church templates.");
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key } });
  if (!current?.providerSid) {
    return { key, status: current?.status ?? "draft", providerCategory: null, syncError: null, reconciled: false, mismatch: false, willSend: false, message: "This draft has no Twilio content SID yet. Nothing was sent." };
  }
  const result = await syncProviderTemplate({
    providerSid: current.providerSid,
    accountSid: process.env.TWILIO_ACCOUNT_SID?.trim() ?? "",
    authToken: process.env.TWILIO_AUTH_TOKEN?.trim() ?? "",
  });
  const patch = approvalPatchFromSync({ ...current, category: seed.category }, result);
  // Never apply a provider response to a different or concurrently edited Content SID.
  const saved = await prisma.whatsAppContentTemplate.updateMany({
    where: { key, providerSid: current.providerSid, updatedAt: current.updatedAt },
    data: {
      status: patch.status,
      providerCategory: patch.providerCategory,
      rejectionReason: patch.rejectionReason,
      workflowEnabled: patch.workflowEnabled,
      syncError: patch.syncError,
      ...(patch.recordSync ? { lastSyncedAt: new Date() } : {}),
      updatedBy: userId,
    },
  });
  if (!saved.count) return { key, status: current.status, providerCategory: null, syncError: "Template changed during synchronization. Try again.", reconciled: false, mismatch: false, willSend: false, message: "Template changed during synchronization. Nothing was sent." };
  const reconciled = !patch.syncError && Boolean(patch.providerCategory);
  const mismatch = reconciled && patch.providerCategory !== seed.category;
  return {
    key,
    status: patch.status,
    providerCategory: patch.providerCategory,
    syncError: patch.syncError,
    reconciled,
    mismatch,
    willSend: false,
    message: patch.syncError
      ? "Twilio did not confirm both approval and category. The last recorded status, category and Content SID were left unchanged."
      : mismatch
        ? `Provider category is ${patch.providerCategory}; catalog intended ${seed.category}. Review this mismatch. Nothing was sent.`
        : "Approval and provider category synchronized. Nothing was sent.",
  };
}

export async function syncAllWhatsAppContent(userId: string) {
  await requireEditor(userId);
  const rows = await prisma.whatsAppContentTemplate.findMany({ where: { key: { in: WHATSAPP_TEMPLATE_CATALOG.map((seed) => seed.key) }, providerSid: { not: null } }, select: { key: true } });
  const results: Awaited<ReturnType<typeof syncWhatsAppContentDraft>>[] = [];
  // Bounded concurrent reads of the linked approval records; never submit or send.
  for (let index = 0; index < rows.length; index += 5) {
    const batch = await Promise.all(rows.slice(index, index + 5).map(async ({ key }) => {
      try { return await syncWhatsAppContentDraft(userId, key); }
      catch { return { key, status: "unknown", providerCategory: null, syncError: "Unable to reconcile this template.", reconciled: false, mismatch: false, willSend: false, message: "Nothing was sent." }; }
    }));
    results.push(...batch);
  }
  const synced = results.filter((row) => row.reconciled).length;
  const failed = results.length - synced;
  const mismatches = results.filter((row) => row.mismatch).length;
  const unsubmitted = WHATSAPP_TEMPLATE_CATALOG.length - rows.length;
  const message = `${synced} linked templates reconciled; ${mismatches} category mismatches; ${failed} need another provider check; ${unsubmitted} unsubmitted. Nothing was sent.`;
  return { synced, failed, mismatches, unsubmitted, results, willSend: false, message };
}

export async function setWhatsAppWorkflow(userId: string, key: string, enabled: boolean) {
  await requireEditor(userId);
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key } });
  const seed = catalogTemplate(key);
  if (enabled && (!seed || seed.submissionHeld || current?.status !== "approved" || !current.providerSid || current.testStatus !== "passed" || whatsAppCategoryBlockReason(seed.category, current.providerCategory, current.syncError))) {
    throw new Error("A workflow stays off until Twilio confirms Utility classification and approval, and a controlled test is completed.");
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

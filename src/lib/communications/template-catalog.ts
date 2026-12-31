import { KIDS_WHATSAPP_TEMPLATE_COPY } from "@/lib/communications/kids-parent-notice";

export type TemplateCategory = "UTILITY" | "MARKETING";
export type ProviderTemplateCategory = TemplateCategory | "AUTHENTICATION";

export function normalizeProviderCategory(value: unknown): ProviderTemplateCategory | null {
  const category = typeof value === "string" ? value.trim().toUpperCase() : "";
  return category === "UTILITY" || category === "MARKETING" || category === "AUTHENTICATION" ? category : null;
}

/** Current U.S.-only controlled tests must be genuinely Utility, confirmed by the provider. */
export function whatsAppCategoryBlockReason(intended: string, provider: unknown, syncError?: string | null) {
  const actual = normalizeProviderCategory(provider);
  if (syncError || !actual) return "Synchronize the provider category before authorizing a test.";
  if (actual === "MARKETING" || intended === "MARKETING") return "Marketing templates cannot be delivered to U.S. recipients. Do not send this test.";
  if (actual !== "UTILITY" || intended !== "UTILITY") return "The provider category does not match the intended Utility use. Do not send this test.";
  return null;
}
export type TemplateMinistry = "finance" | "kids" | "followup" | "leadership";

export type CatalogTemplate = {
  key: string;
  ministry: TemplateMinistry;
  category: TemplateCategory;
  categoryReason: string;
  priority: boolean;
  title: string;
  body: string;
  samples: Record<string, string>;
  workflow: string;
  submissionHeld?: boolean;
  replacementFor?: readonly string[];
};

export const PRIORITY_TEMPLATE_KEYS = [
  "finance_contribution_ack",
  "kids_checkin_confirmation",
  "kids_request_parent",
  "kids_ready_for_pickup",
  "kids_urgent_attention",
  "kids_checkout_confirmation",
  "visitor_welcome",
  "visitor_appointment",
  "visitor_personal",
  "leadership_notice",
  "leadership_assignment",
] as const;

export const TWILIO_CONTENT_CONSOLE = "https://console.twilio.com/us1/develop/sms/content-template-builder";

export const TEMPLATE_GROUPS = [
  { ministry: "finance", label: "Finance" },
  { ministry: "kids", label: "Shanah Kids" },
  { ministry: "followup", label: "Follow-Up Ministry" },
  { ministry: "leadership", label: "Leadership" },
] as const;

export function templateDashboardCounts(rows: { status: string; testStatus: string; workflowEnabled: boolean }[]) {
  return {
    total: rows.length,
    approved: rows.filter((row) => row.status === "approved").length,
    pending: rows.filter((row) => row.status === "pending").length,
    rejected: rows.filter((row) => row.status === "rejected").length,
    tested: rows.filter((row) => row.testStatus === "passed").length,
    activeWorkflows: rows.filter((row) => row.workflowEnabled).length,
  };
}

export function templateApprovalLabel(status: string) {
  if (status === "approved") return "Approved";
  if (status === "pending") return "Pending";
  if (status === "rejected") return "Rejected";
  if (status === "submitting") return "Submitting";
  return "Draft";
}

export function templateCategoryLabel(category: string) {
  return category === "MARKETING" ? "Marketing" : category === "UTILITY" ? "Utility" : category === "AUTHENTICATION" ? "Authentication" : "Unverified";
}

export function templateTestLabel(status: string) {
  if (status === "passed") return "Tested";
  if (status === "failed") return "Test failed";
  if (status === "pending") return "Test pending";
  return "Not tested";
}

export function templateWorkflowLabel(enabled: boolean) {
  return enabled ? "On" : "Off";
}

export function summarizeRejectionEvidence(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const whatsapp = record.whatsapp && typeof record.whatsapp === "object" ? record.whatsapp as Record<string, unknown> : record;
  const codes: { field: string; value: string }[] = [];
  const visit = (node: unknown, path: string) => {
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const next = path ? `${path}.${key}` : key;
      if (/code|subcode|error/i.test(key) && (typeof value === "string" || typeof value === "number") && String(value) !== "") {
        codes.push({ field: next, value: String(value) });
      } else if (value && typeof value === "object") visit(value, next);
    }
  };
  visit(payload, "");
  return {
    status: typeof whatsapp.status === "string" ? whatsapp.status : null,
    rejectionReason: typeof whatsapp.rejection_reason === "string" ? whatsapp.rejection_reason : null,
    category: typeof whatsapp.category === "string" ? whatsapp.category : null,
    name: typeof whatsapp.name === "string" ? whatsapp.name : null,
    contentType: typeof whatsapp.content_type === "string" ? whatsapp.content_type : null,
    codes,
  };
}

export function latestSuccessfulSync(rows: { lastSyncedAt: string | null }[]) {
  return rows.reduce<string | null>((latest, row) => {
    if (!row.lastSyncedAt) return latest;
    if (!latest || row.lastSyncedAt > latest) return row.lastSyncedAt;
    return latest;
  }, null);
}

/** Draft copy only. None of these are approved until Twilio says so. */
export const WHATSAPP_TEMPLATE_CATALOG: CatalogTemplate[] = [
  {
    key: "finance_contribution_ack",
    ministry: "finance",
    category: "UTILITY",
    categoryReason: "Receipt for a contribution that was already recorded. It does not ask for another gift.",
    priority: true,
    title: "Contribution acknowledgment",
    workflow: "finance_acknowledgment",
    body: "Shanah City: Your contribution of {{1}} was recorded. Your receipt is here: {{2}}. This message does not ask for another gift.",
    samples: { "1": "$1.00", "2": "https://shanahcity.org/give/receipt?t=example" },
  },
  {
    key: "kids_checkin_confirmation",
    ministry: "kids",
    category: "UTILITY",
    categoryReason: "Confirmation of a check-in already in progress. The code stays behind a phone check.",
    priority: true,
    title: "Check-in confirmation",
    workflow: "kids_check_in",
    body: "Shanah Kids: Check-in is confirmed. Private pickup details for the verified guardian: {{1}}. The link expires after the service.",
    samples: { "1": "https://shanahcity.org/kids-pickup/access?t=example" },
  },
  {
    key: "kids_request_parent",
    ministry: "kids",
    category: "UTILITY",
    categoryReason: "Operational request during a check-in that is already open.",
    priority: true,
    title: "Request Parent",
    workflow: "kids_request",
    body: KIDS_WHATSAPP_TEMPLATE_COPY.kids_request_parent,
    samples: {},
  },
  {
    key: "kids_ready_for_pickup",
    ministry: "kids",
    category: "UTILITY",
    categoryReason: "Pickup status for a child who is already checked in. The code is not in the message.",
    priority: true,
    title: "Ready for pickup",
    workflow: "kids_pickup",
    body: "Shanah Kids: Please come to the Shanah Kids desk for pickup. Private pickup details: {{1}}. The link expires after the service.",
    samples: { "1": "https://shanahcity.org/kids-pickup/access?t=example" },
  },
  {
    key: "kids_urgent_attention",
    ministry: "kids",
    category: "UTILITY",
    categoryReason: "Immediate operational alert for a child who is already checked in. No medical detail.",
    priority: true,
    title: "Urgent parent attention",
    workflow: "kids_urgent",
    body: KIDS_WHATSAPP_TEMPLATE_COPY.kids_urgent_attention,
    samples: {},
  },
  {
    key: "kids_checkout_confirmation",
    ministry: "kids",
    category: "UTILITY",
    categoryReason: "Confirmation that an open check-in has been completed.",
    priority: true,
    title: "Checkout confirmation",
    workflow: "kids_checkout",
    body: KIDS_WHATSAPP_TEMPLATE_COPY.kids_checkout_confirmation,
    samples: {},
  },
  {
    key: "visitor_welcome",
    ministry: "followup",
    category: "MARKETING",
    categoryReason: "A welcome is not a receipt or an account update. Meta treats welcome messages as Marketing.",
    priority: true,
    title: "First-time visitor welcome",
    workflow: "visitor_welcome",
    body: "Shanah City: Thank you for visiting with us. We are glad you came. Reply to this message if you would like a follow-up.",
    samples: {},
  },
  {
    key: "visitor_appointment",
    ministry: "followup",
    category: "UTILITY",
    categoryReason: "Confirms a follow-up time the visitor already arranged. It does not invite a new visit.",
    priority: true,
    title: "Follow-up appointment confirmation",
    workflow: "visitor_appointment",
    body: "Shanah City: Your follow-up conversation is confirmed for {{1}}. This confirms the time already arranged.",
    samples: { "1": "Sunday at 12:30 PM" },
  },
  {
    key: "visitor_personal",
    ministry: "followup",
    category: "MARKETING",
    categoryReason: "A personal note after a visit is a relationship message, not a transaction receipt.",
    priority: true,
    title: "Personal follow-up",
    workflow: "visitor_personal",
    body: "Shanah City: A personal follow-up note from your visit is ready: {{1}}. This message is optional.",
    samples: { "1": "https://shanahcity.org/follow-up/example" },
  },
  {
    key: "visitor_service_invitation",
    ministry: "followup",
    category: "MARKETING",
    categoryReason: "An invitation to a future service is promotional. It is not part of this submission.",
    priority: false,
    title: "Optional service invitation",
    workflow: "visitor_invitation",
    body: "Shanah City: You are invited to an upcoming service. Details: {{1}}",
    samples: { "1": "https://shanahcity.org" },
  },
  {
    key: "visitor_service_invitation_v2",
    ministry: "followup",
    category: "MARKETING",
    categoryReason: "Marketing invitation. The variable is between two sentences, so it is not at the start or end. This draft is not submitted.",
    priority: false,
    submissionHeld: true,
    title: "Optional service invitation, version 2",
    workflow: "visitor_invitation_v2",
    body: "Shanah City: You are invited to an upcoming service. The details are {{1}}. This invitation is optional.",
    samples: { "1": "https://shanahcity.org" },
  },
  {
    key: "kids_checkin_confirmation_v2",
    ministry: "kids",
    category: "UTILITY",
    categoryReason: "Version 2 of the check-in confirmation. The original rejected Content SID stays on the first template.",
    priority: false,
    title: "Check-in confirmation, version 2",
    workflow: "kids_check_in_v2",
    body: "Shanah Kids: Your child's check-in is confirmed. View your secure pickup details here: {{1}}. Please keep this information private.",
    samples: { "1": "https://shanahcity.org/kids-pickup/access?t=example" },
  },
  {
    key: "kids_checkin_confirmation_v3",
    ministry: "kids",
    category: "UTILITY",
    categoryReason: "Only for a completed guardian-initiated check-in for the current service. No child name, pickup credential, link or promotional content. The prior rejected versions remain unchanged.",
    priority: false,
    submissionHeld: true,
    replacementFor: ["kids_checkin_confirmation", "kids_checkin_confirmation_v2"],
    title: "Check-in confirmation, version 3",
    workflow: "kids_check_in_v3",
    body: "Shanah Kids: Your check-in for today's service is confirmed. Sign in to the Shanah City app to view your pickup details.",
    samples: {},
  },
  {
    key: "kids_ready_for_pickup_v2",
    ministry: "kids",
    category: "UTILITY",
    categoryReason: "Version 2 of the pickup notice. The original rejected Content SID stays on the first template.",
    priority: false,
    title: "Ready for pickup, version 2",
    workflow: "kids_pickup_v2",
    body: "Shanah Kids: Your child is ready for pickup. View your pickup details here: {{1}}. Please proceed to the Kids Ministry desk.",
    samples: { "1": "https://shanahcity.org/kids-pickup/access?t=example" },
  },
  {
    key: "visitor_service_invitation_v3",
    ministry: "followup",
    category: "MARKETING",
    categoryReason: "Authorized Marketing replacement. The variable sits between two sentences and the sample is an https address with a path.",
    priority: false,
    title: "Optional service invitation, version 3",
    workflow: "visitor_invitation_v3",
    body: "Shanah City invites you to worship with us at our upcoming service. Service details: {{1}}. We look forward to welcoming you!",
    samples: { "1": "https://shanahcity.org/church-site" },
  },
  {
    key: "leadership_notice",
    ministry: "leadership",
    category: "UTILITY",
    categoryReason: "Account alert for a notice already waiting. It names no confidential content and stops when acknowledged.",
    priority: true,
    title: "Important notification reminder",
    workflow: "leadership_notice",
    body: "Shanah City: A leadership notice is waiting in your account. Open the church app to read it. This reminder stops after you acknowledge it.",
    samples: {},
  },
  {
    key: "leadership_notice_v2",
    ministry: "leadership",
    category: "UTILITY",
    categoryReason: "Only when the recipient explicitly requested a reminder for a specific notice already in their leadership account. Use its real non-sensitive reference and date, never the confidential notice text. Not a generic announcement.",
    priority: false,
    submissionHeld: true,
    replacementFor: ["leadership_notice"],
    title: "Leadership notice acknowledgment reminder",
    workflow: "leadership_notice_v2",
    body: "Shanah City: Your requested reminder for leadership notice {{1}}, dated {{2}}: acknowledgment is still pending in your account. Sign in to review and acknowledge it.",
    samples: { "1": "LN-0001", "2": "January 10, 2027" },
  },
  {
    key: "leadership_assignment",
    ministry: "leadership",
    category: "UTILITY",
    categoryReason: "Reminder for an assignment already on the leader's account. It stops when the assignment is completed.",
    priority: true,
    title: "Outstanding assignment reminder",
    workflow: "leadership_assignment",
    body: "Shanah City: An assignment in your leadership account is still open. Open the church app to complete it. This reminder stops when the assignment is completed.",
    samples: {},
  },
  {
    key: "leadership_report",
    ministry: "leadership",
    category: "UTILITY",
    categoryReason: "Account reminder for a report already due. Held from this submission.",
    priority: false,
    title: "Overdue report reminder",
    workflow: "leadership_report",
    body: "Shanah City: A ministry report is overdue. Sign in to complete it.",
    samples: {},
  },
  {
    key: "leadership_meeting",
    ministry: "leadership",
    category: "UTILITY",
    categoryReason: "Reminder for a meeting already on the leadership calendar. Held from this submission.",
    priority: false,
    title: "Leadership meeting reminder",
    workflow: "leadership_meeting",
    body: "Shanah City: Leadership meeting reminder for {{1}}. Sign in for the agenda.",
    samples: { "1": "Tuesday at 6:00 PM" },
  },
];

export const WORKFLOW_REGISTRY = [
  { key: "finance_acknowledgment", ministry: "Finance", label: "Contribution acknowledgment", note: "WhatsApp stays off. Existing Finance SMS is unchanged and is not expanded by this screen." },
  { key: "kids_check_in", ministry: "Shanah Kids", label: "Check-in confirmation", note: "App first. WhatsApp is held until this template is approved and a controlled test is authorized." },
  { key: "kids_request", ministry: "Shanah Kids", label: "Request Parent", note: "App first. External sending stays off." },
  { key: "kids_pickup", ministry: "Shanah Kids", label: "Ready for pickup", note: "App first. The message does not include a pickup code." },
  { key: "kids_urgent", ministry: "Shanah Kids", label: "Urgent parent attention", note: "App first. A call remains available to the teacher." },
  { key: "kids_checkout", ministry: "Shanah Kids", label: "Checkout confirmation", note: "App first. External sending stays off." },
  { key: "visitor_welcome", ministry: "Follow-Up", label: "First-time visitor welcome", note: "Not sent automatically. A worker uses the visitor's chosen consented channel." },
  { key: "visitor_appointment", ministry: "Follow-Up", label: "Appointment confirmation", note: "Off until the template is approved." },
  { key: "visitor_personal", ministry: "Follow-Up", label: "Personal follow-up", note: "Off until the template is approved. Notes stay inside the app." },
  { key: "visitor_invitation", ministry: "Follow-Up", label: "Service invitation", note: "Marketing. Visitors are not enrolled automatically." },
  { key: "kids_check_in_v2", ministry: "Shanah Kids", label: "Check-in confirmation, version 2", note: "Replacement only. Sending stays off until this template is approved and a controlled test is authorized." },
  { key: "kids_pickup_v2", ministry: "Shanah Kids", label: "Ready for pickup, version 2", note: "Replacement only. Sending stays off until this template is approved and a controlled test is authorized." },
  { key: "visitor_invitation_v3", ministry: "Follow-Up", label: "Service invitation, version 3", note: "Marketing replacement. Sending stays off. Visitors are not enrolled automatically." },
  { key: "leadership_notice", ministry: "Leadership", label: "Important notice", note: "App notification remains the default. External reminders stay off." },
  { key: "leadership_assignment", ministry: "Leadership", label: "Assignment reminder", note: "Stops when the assignment is acknowledged. External sending stays off." },
  { key: "leadership_report", ministry: "Leadership", label: "Overdue report", note: "The text does not include the report. External sending stays off." },
  { key: "leadership_meeting", ministry: "Leadership", label: "Meeting reminder", note: "External sending stays off." },
] as const;

export function catalogTemplate(key: string) {
  return WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === key) ?? null;
}

/** Only these two reviewed Utility drafts may be explicitly submitted while the send hold remains. */
export function isPreparedUtilityReplacement(key: string) {
  return key === "kids_checkin_confirmation_v3" || key === "leadership_notice_v2";
}

export function canAuthorizePreparedUtilitySubmission(key: string, role: string, confirmed: boolean) {
  const seed = catalogTemplate(key);
  return confirmed === true && role === "senior_pastor" && isPreparedUtilityReplacement(key) && seed?.submissionHeld === true && seed.category === "UTILITY";
}

export function previewTemplate(body: string, samples: Record<string, string>) {
  return body.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, token: string) => samples[token] ?? `{{${token}}}`);
}

/** Meta rejects a body whose first or last content is a variable. */
export function variableAtMessageEdge(body: string) {
  const text = body.trim();
  return /^\{\{\s*\d+\s*\}\}/.test(text) || /\{\{\s*\d+\s*\}\}$/.test(text);
}

export function templateBodyError(body: string) {
  const text = body.trim();
  if (text.length < 8 || text.length > 1000) return "Write a template between 8 and 1000 characters.";
  if (/pickup code|medical|diagnosis|covenant partner|please give|donate now/i.test(text)) {
    return "Remove pickup codes, medical details, and fundraising language.";
  }
  const tokens = new Set([...text.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((match) => match[1]));
  if ([...tokens].some((token) => Number(token) < 1 || Number(token) > 9)) return "Template variables use {{1}} through {{9}}.";
  return null;
}

/** Twilio and Meta reject a new WhatsApp template that breaks these variable rules. */
export function whatsAppSubmissionIssues(template: Pick<CatalogTemplate, "body" | "samples">) {
  const bodyError = templateBodyError(template.body);
  if (bodyError) return bodyError;
  const body = template.body.trim();
  if (variableAtMessageEdge(body) || /\{\{\s*\d+\s*\}\}[^\p{L}\p{N}]*$/u.test(body)) {
    return "A variable cannot be at the beginning or end of the message, including when only punctuation follows it.";
  }
  if (/\{\{\s*\d+\s*\}\}\s*\{\{\s*\d+\s*\}\}/.test(body)) return "Variables need words between them.";
  const numbers = [...body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((match) => Number(match[1]));
  const unique = [...new Set(numbers)].sort((left, right) => left - right);
  if (unique.length && (unique[0] !== 1 || unique.some((value, index) => value !== index + 1))) {
    return "Template variables must be numbered {{1}}, {{2}}, and so on, without gaps.";
  }
  const words = body.replace(/\{\{\s*\d+\s*\}\}/g, " ").split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  if (unique.length && words.length < unique.length * 2 + 1) return "The message needs more words around each variable.";
  for (const token of unique) {
    const sample = template.samples[String(token)]?.trim() ?? "";
    if (!sample) return `Variable {{${token}}} needs a sample value.`;
    if (/[\r\n]/.test(sample)) return "Sample values cannot contain line breaks.";
    if (/^https?:\/\//i.test(sample)) {
      try {
        const url = new URL(sample);
        if (url.protocol !== "https:") return "A URL sample must use https.";
        if (!url.pathname || url.pathname === "/") return "A URL sample needs a path after the domain.";
      } catch {
        return "A URL sample must be a valid https address.";
      }
    }
  }
  return null;
}

export type ProviderApproval = "approved" | "pending" | "rejected" | "draft";

/** Approved only when the provider status is exactly approved. */
export function interpretProviderApproval(payload: unknown): { status: ProviderApproval; reason: string | null; sid: string | null } {
  if (!payload || typeof payload !== "object") return { status: "draft", reason: null, sid: null };
  const record = payload as Record<string, unknown>;
  const sid = typeof record.sid === "string" && /^HX[0-9a-f]{32}$/i.test(record.sid) ? record.sid : null;
  const whatsapp = record.whatsapp && typeof record.whatsapp === "object" ? record.whatsapp as Record<string, unknown> : null;
  const raw = String(whatsapp?.status ?? record.status ?? "").toLowerCase();
  if (raw === "approved") {
    return String(whatsapp?.status ?? "").toLowerCase() === "approved"
      ? { status: "approved", reason: null, sid }
      : { status: "draft", reason: null, sid };
  }
  if (raw === "rejected" && whatsapp) return { status: "rejected", reason: String(whatsapp.rejection_reason || record.rejection_reason || "The provider rejected this template."), sid };
  if (raw && whatsapp) return { status: "pending", reason: null, sid };
  return { status: "draft", reason: null, sid };
}

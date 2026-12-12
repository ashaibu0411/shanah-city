import { KIDS_WHATSAPP_TEMPLATE_COPY } from "@/lib/communications/kids-parent-notice";

export type TemplateCategory = "UTILITY" | "MARKETING";
export type TemplateMinistry = "finance" | "kids" | "followup" | "leadership";

export type CatalogTemplate = {
  key: string;
  ministry: TemplateMinistry;
  category: TemplateCategory;
  title: string;
  body: string;
  samples: Record<string, string>;
  workflow: string;
};

export const TWILIO_CONTENT_CONSOLE = "https://console.twilio.com/us1/develop/sms/content-template-builder";

/** Draft copy only. None of these are approved until Twilio says so. */
export const WHATSAPP_TEMPLATE_CATALOG: CatalogTemplate[] = [
  {
    key: "finance_contribution_ack",
    ministry: "finance",
    category: "UTILITY",
    title: "Contribution acknowledgment",
    workflow: "finance_acknowledgment",
    body: "Shanah City: Thank you for your contribution of {{1}}. Your secure receipt is here: {{2}}",
    samples: { "1": "$1.00", "2": "https://shanahcity.org/receipts/example" },
  },
  {
    key: "kids_checkin_confirmation",
    ministry: "kids",
    category: "UTILITY",
    title: "Check-in confirmation",
    workflow: "kids_check_in",
    body: `${KIDS_WHATSAPP_TEMPLATE_COPY.kids_checkin_confirmation} Private pickup details: {{1}}`,
    samples: { "1": "https://shanahcity.org/kids-pickup/example" },
  },
  {
    key: "kids_request_parent",
    ministry: "kids",
    category: "UTILITY",
    title: "Request Parent",
    workflow: "kids_request",
    body: KIDS_WHATSAPP_TEMPLATE_COPY.kids_request_parent,
    samples: {},
  },
  {
    key: "kids_ready_for_pickup",
    ministry: "kids",
    category: "UTILITY",
    title: "Ready for pickup",
    workflow: "kids_pickup",
    body: KIDS_WHATSAPP_TEMPLATE_COPY.kids_ready_for_pickup,
    samples: {},
  },
  {
    key: "kids_urgent_attention",
    ministry: "kids",
    category: "UTILITY",
    title: "Urgent parent attention",
    workflow: "kids_urgent",
    body: KIDS_WHATSAPP_TEMPLATE_COPY.kids_urgent_attention,
    samples: {},
  },
  {
    key: "kids_checkout_confirmation",
    ministry: "kids",
    category: "UTILITY",
    title: "Checkout confirmation",
    workflow: "kids_checkout",
    body: KIDS_WHATSAPP_TEMPLATE_COPY.kids_checkout_confirmation,
    samples: {},
  },
  {
    key: "visitor_welcome",
    ministry: "followup",
    category: "UTILITY",
    title: "First-time visitor welcome",
    workflow: "visitor_welcome",
    body: "Shanah City: Thank you for worshiping with us. Your follow-up minister can reach you through the channel you chose.",
    samples: {},
  },
  {
    key: "visitor_appointment",
    ministry: "followup",
    category: "UTILITY",
    title: "Follow-up appointment confirmation",
    workflow: "visitor_appointment",
    body: "Shanah City: Your follow-up conversation is confirmed for {{1}}.",
    samples: { "1": "Sunday at 12:30 PM" },
  },
  {
    key: "visitor_personal",
    ministry: "followup",
    category: "UTILITY",
    title: "Personal follow-up",
    workflow: "visitor_personal",
    body: "Shanah City: Your follow-up minister left a personal note. Open it here: {{1}}",
    samples: { "1": "https://shanahcity.org/follow-up/example" },
  },
  {
    key: "visitor_service_invitation",
    ministry: "followup",
    category: "MARKETING",
    title: "Optional service invitation",
    workflow: "visitor_invitation",
    body: "Shanah City: You are invited to an upcoming service. Details: {{1}}",
    samples: { "1": "https://shanahcity.org" },
  },
  {
    key: "leadership_notice",
    ministry: "leadership",
    category: "UTILITY",
    title: "Important notification reminder",
    workflow: "leadership_notice",
    body: "Shanah City: You have an important leadership notice. Sign in to review it. This message does not include confidential details.",
    samples: {},
  },
  {
    key: "leadership_assignment",
    ministry: "leadership",
    category: "UTILITY",
    title: "Outstanding assignment reminder",
    workflow: "leadership_assignment",
    body: "Shanah City: An assignment needs your attention. Sign in to the leadership page to review it.",
    samples: {},
  },
  {
    key: "leadership_report",
    ministry: "leadership",
    category: "UTILITY",
    title: "Overdue report reminder",
    workflow: "leadership_report",
    body: "Shanah City: A ministry report is overdue. Sign in to complete it.",
    samples: {},
  },
  {
    key: "leadership_meeting",
    ministry: "leadership",
    category: "UTILITY",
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
  { key: "leadership_notice", ministry: "Leadership", label: "Important notice", note: "App notification remains the default. External reminders stay off." },
  { key: "leadership_assignment", ministry: "Leadership", label: "Assignment reminder", note: "Stops when the assignment is acknowledged. External sending stays off." },
  { key: "leadership_report", ministry: "Leadership", label: "Overdue report", note: "The text does not include the report. External sending stays off." },
  { key: "leadership_meeting", ministry: "Leadership", label: "Meeting reminder", note: "External sending stays off." },
] as const;

export function catalogTemplate(key: string) {
  return WHATSAPP_TEMPLATE_CATALOG.find((item) => item.key === key) ?? null;
}

export function previewTemplate(body: string, samples: Record<string, string>) {
  return body.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, token: string) => samples[token] ?? `{{${token}}}`);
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

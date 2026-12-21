import { safeVisionString } from "@/lib/vision-center-access-server";
import {
  callAskShepherdStructuredJson,
  callAskShepherdTranscription,
  getAskShepherdAiCapabilities,
  isAskShepherdAiConfigured,
  type ChatMessage,
} from "@/lib/ask-shepherd-ai-server";
import {
  isAskShepherdMeetingIntelligenceEnabled,
  isAskShepherdMeetingIntelligenceSyntheticVerificationMode,
  isAskShepherdMeetingIntelligenceVerified,
} from "@/lib/ask-shepherd-feature";

export type VisionMeetingAIDraft = {
  transcript: string;
  minutesMarkdown: string;
  executiveSummary: string;
  ministrySummaries: Array<{ ministryKey: string; summary: string }>;
  ministries: string[];
  decisions: string[];
  recommendations: string[];
  outstandingQuestions: string[];
  followUpItems: string[];
  actionItems: Array<{
    title: string;
    detail: string;
    suggestedOwnerName: string;
    suggestedDueDate: string;
    ministryKey: string;
    priority: "low" | "medium" | "high" | "critical";
  }>;
  provider: string;
  model: string;
};

function aiFeatureEnabled() {
  return isAskShepherdMeetingIntelligenceEnabled();
}

function transcriptionModel() {
  return process.env.ASK_SHEPHERD_AI_TRANSCRIBE_MODEL?.trim() || "gpt-4o-mini-transcribe";
}

function analysisModel() {
  return process.env.ASK_SHEPHERD_AI_STRUCTURED_MODEL?.trim() || "gpt-4o-mini";
}

function minifyLines(lines: string[]) {
  return lines
    .map((line) => safeVisionString(line, 400))
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 16);
}

function safeShortText(value: string, limit: number) {
  return safeVisionString(value, limit).replace(/\s+/g, " ").trim();
}

export function isVisionMeetingAIConfigured() {
  return aiFeatureEnabled() && isAskShepherdMeetingIntelligenceVerified() && isAskShepherdAiConfigured();
}

/**
 * Synthetic-only verification path for isolated non-production validation.
 * This is intentionally separate from production runtime gating.
 */
export function isVisionMeetingAISyntheticVerificationConfigured() {
  return aiFeatureEnabled() && isAskShepherdMeetingIntelligenceSyntheticVerificationMode() && isAskShepherdAiConfigured();
}

export function visionMeetingAIConfigHint() {
  const caps = getAskShepherdAiCapabilities();
  if (!aiFeatureEnabled()) {
    return "Enable ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1 to allow Ask Shepherd Meeting Intelligence.";
  }
  if (!isAskShepherdMeetingIntelligenceVerified()) {
    return "Run synthetic verification and set ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED=1 before enabling production meeting AI.";
  }
  if (!isAskShepherdAiConfigured()) {
    return "Configure ASK_SHEPHERD_AI_API_KEY (or OPENAI_API_KEY) for centralized Ask Shepherd AI access.";
  }
  if (!caps.supportsAudioTranscription) {
    return "Configured Ask Shepherd provider endpoint does not advertise audio transcription support. Set ASK_SHEPHERD_AI_TRANSCRIBE_API_URL explicitly.";
  }
  return "Ask Shepherd Meeting Intelligence is configured.";
}

export function visionMeetingAISyntheticConfigHint() {
  if (!aiFeatureEnabled()) {
    return "Enable ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1 to run synthetic meeting verification.";
  }
  if (!isAskShepherdMeetingIntelligenceSyntheticVerificationMode()) {
    return "Set ASK_SHEPHERD_MEETING_INTELLIGENCE_SYNTHETIC_ONLY=1 in an isolated non-production environment.";
  }
  if (!isAskShepherdAiConfigured()) {
    return "Configure ASK_SHEPHERD_AI_API_KEY (or OPENAI_API_KEY) for synthetic transcription and analysis verification.";
  }
  return "Synthetic verification mode is configured.";
}

export async function transcribeVisionMeetingAudio(input: {
  bytes: Buffer;
  fileName: string;
  contentType: string;
}) {
  if (!aiFeatureEnabled()) throw new Error("Ask Shepherd Meeting Intelligence is disabled until ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1 is set.");
  const result = await callAskShepherdTranscription({
    bytes: input.bytes,
    fileName: input.fileName,
    contentType: input.contentType,
    model: transcriptionModel(),
  });
  if (!result.ok) {
    if (result.code === "not_configured") throw new Error("ASK_SHEPHERD_AI_API_KEY or OPENAI_API_KEY is required for transcription.");
    throw new Error(`Ask Shepherd transcription failed (${result.logHint}${result.httpStatus ? `, ${result.httpStatus}` : ""}).`);
  }
  return { transcript: result.text, provider: "ask-shepherd", model: result.model };
}

export async function generateVisionMeetingDraft(input: {
  transcript: string;
  meetingTitle: string;
  meetingOn: string;
  knownMinistries: string[];
}) {
  if (!aiFeatureEnabled()) throw new Error("Ask Shepherd Meeting Intelligence is disabled until ASK_SHEPHERD_MEETING_INTELLIGENCE_ENABLED=1 is set.");
  const system = [
    "You are a church leadership meeting assistant.",
    "Return strict JSON only.",
    "Never fabricate people, dates, or decisions.",
    "When uncertain, leave fields blank and mention uncertainty in detail.",
  ].join(" ");
  const user = [
    `Meeting title: ${safeVisionString(input.meetingTitle, 180)}`,
    `Meeting date: ${safeVisionString(input.meetingOn, 24)}`,
    `Known ministries: ${input.knownMinistries.join(", ") || "unknown"}`,
    "Build concise leadership minutes in markdown with sections: Executive Summary, Ministry Discussions, Decisions, Recommendations, Action Items, Outstanding Questions, Follow-up.",
    "Also extract executive summary, ministry-specific summaries, decisions/recommendations/action items, outstanding questions and follow-up items as arrays.",
    'Action item fields: title, detail, suggestedOwnerName, suggestedDueDate (YYYY-MM-DD if explicit else ""), ministryKey (from known ministries or ""), priority (low|medium|high|critical).',
    "Transcript:",
    safeVisionString(input.transcript, 130000),
  ].join("\n");
  const schema = {
    type: "json_schema",
    json_schema: {
      name: "vision_meeting_draft",
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          minutesMarkdown: { type: "string" },
          executiveSummary: { type: "string" },
          ministrySummaries: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                ministryKey: { type: "string" },
                summary: { type: "string" },
              },
              required: ["ministryKey", "summary"],
            },
          },
          ministries: { type: "array", items: { type: "string" } },
          decisions: { type: "array", items: { type: "string" } },
          recommendations: { type: "array", items: { type: "string" } },
          outstandingQuestions: { type: "array", items: { type: "string" } },
          followUpItems: { type: "array", items: { type: "string" } },
          actionItems: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                title: { type: "string" },
                detail: { type: "string" },
                suggestedOwnerName: { type: "string" },
                suggestedDueDate: { type: "string" },
                ministryKey: { type: "string" },
                priority: { type: "string", enum: ["low", "medium", "high", "critical"] },
              },
              required: ["title", "detail", "suggestedOwnerName", "suggestedDueDate", "ministryKey", "priority"],
            },
          },
        },
        required: [
          "minutesMarkdown",
          "executiveSummary",
          "ministrySummaries",
          "ministries",
          "decisions",
          "recommendations",
          "outstandingQuestions",
          "followUpItems",
          "actionItems",
        ],
      },
    },
  };
  const result = await callAskShepherdStructuredJson<Omit<VisionMeetingAIDraft, "transcript" | "provider" | "model">>({
    messages: [
      { role: "system", content: system } satisfies ChatMessage,
      { role: "user", content: user } satisfies ChatMessage,
    ],
    schemaName: "vision_meeting_draft",
    schema: schema.json_schema.schema as Record<string, unknown>,
    model: analysisModel(),
    temperature: 0.2,
  });
  if (!result.ok) {
    if (result.code === "not_configured") throw new Error("ASK_SHEPHERD_AI_API_KEY or OPENAI_API_KEY is required for analysis.");
    throw new Error(`Ask Shepherd minutes generation failed (${result.logHint}${result.httpStatus ? `, ${result.httpStatus}` : ""}).`);
  }
  const parsed = result.data;
  return {
    transcript: safeVisionString(input.transcript, 150000),
    minutesMarkdown: safeVisionString(parsed.minutesMarkdown, 60000),
    executiveSummary: safeShortText(parsed.executiveSummary || "", 1200),
    ministrySummaries: (parsed.ministrySummaries || [])
      .slice(0, 20)
      .map((entry) => ({
        ministryKey: safeShortText(entry.ministryKey || "", 64),
        summary: safeShortText(entry.summary || "", 800),
      }))
      .filter((entry) => entry.summary.length > 0),
    ministries: minifyLines(parsed.ministries || []),
    decisions: minifyLines(parsed.decisions || []),
    recommendations: minifyLines(parsed.recommendations || []),
    outstandingQuestions: minifyLines(parsed.outstandingQuestions || []),
    followUpItems: minifyLines(parsed.followUpItems || []),
    actionItems: (parsed.actionItems || [])
      .slice(0, 25)
      .map((item) => ({
        title: safeVisionString(item.title, 180),
        detail: safeVisionString(item.detail, 800),
        suggestedOwnerName: safeVisionString(item.suggestedOwnerName, 120),
        suggestedDueDate: /^\d{4}-\d{2}-\d{2}$/.test(item.suggestedDueDate) ? item.suggestedDueDate : "",
        ministryKey: safeVisionString(item.ministryKey, 64),
        priority: ["low", "medium", "high", "critical"].includes(item.priority) ? item.priority : "medium",
      }))
      .filter((item) => item.title.length > 0),
    provider: "ask-shepherd",
    model: result.model,
  } satisfies VisionMeetingAIDraft;
}

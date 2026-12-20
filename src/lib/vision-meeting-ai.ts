import { safeVisionString } from "@/lib/vision-center-access-server";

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

function openAiApiKey() {
  return process.env.VISION_MEETING_AI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || null;
}

function aiFeatureEnabled() {
  return process.env.VISION_MEETING_AI_ENABLED === "1";
}

function transcriptionModel() {
  return process.env.VISION_MEETING_TRANSCRIBE_MODEL?.trim() || "gpt-4o-mini-transcribe";
}

function analysisModel() {
  return process.env.VISION_MEETING_ANALYSIS_MODEL?.trim() || "gpt-4o-mini";
}

function requestTimeoutMs() {
  const raw = Number(process.env.VISION_MEETING_AI_TIMEOUT_MS || 90_000);
  if (!Number.isFinite(raw)) return 90_000;
  return Math.min(Math.max(Math.trunc(raw), 15_000), 300_000);
}

function maxRetries() {
  const raw = Number(process.env.VISION_MEETING_AI_RETRIES || 2);
  if (!Number.isFinite(raw)) return 2;
  return Math.min(Math.max(Math.trunc(raw), 0), 5);
}

function retryDelayMs(attempt: number) {
  return Math.min(2_000 + attempt * 1_500, 8_000);
}

function shouldRetry(status: number) {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

async function wait(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetries(
  input: RequestInfo | URL,
  init: RequestInit,
  phase: "transcription" | "analysis",
) {
  const timeoutMs = requestTimeoutMs();
  const retries = maxRetries();
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(input, {
        ...init,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (response.ok) return response;
      if (!shouldRetry(response.status) || attempt >= retries) {
        throw new Error(`${phase} request failed (${response.status}).`);
      }
      await wait(retryDelayMs(attempt));
      continue;
    } catch (error) {
      clearTimeout(timer);
      const aborted = error instanceof Error && error.name === "AbortError";
      lastError = aborted
        ? new Error(`${phase} request timed out after ${timeoutMs}ms.`)
        : error instanceof Error
          ? error
          : new Error(`${phase} request failed.`);
      if (attempt >= retries) break;
      await wait(retryDelayMs(attempt));
    }
  }
  throw lastError || new Error(`${phase} request failed.`);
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
  return aiFeatureEnabled() && Boolean(openAiApiKey());
}

export function visionMeetingAIConfigHint() {
  return "Enable VISION_MEETING_AI_ENABLED=1 and configure VISION_MEETING_AI_API_KEY (or OPENAI_API_KEY) before enabling AI transcription.";
}

export async function transcribeVisionMeetingAudio(input: {
  bytes: Buffer;
  fileName: string;
  contentType: string;
}) {
  const apiKey = openAiApiKey();
  if (!aiFeatureEnabled()) throw new Error("AI transcription is disabled until VISION_MEETING_AI_ENABLED=1 is set.");
  if (!apiKey) throw new Error("VISION_MEETING_AI_API_KEY or OPENAI_API_KEY is required for transcription.");
  const form = new FormData();
  form.append("model", transcriptionModel());
  form.append("response_format", "text");
  form.append("file", new Blob([new Uint8Array(input.bytes)], { type: input.contentType }), input.fileName);
  const res = await fetchWithRetries("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  }, "transcription");
  const text = (await res.text()).trim();
  if (!text) throw new Error("Transcription returned no text.");
  return { transcript: text.slice(0, 150000), provider: "openai", model: transcriptionModel() };
}

export async function generateVisionMeetingDraft(input: {
  transcript: string;
  meetingTitle: string;
  meetingOn: string;
  knownMinistries: string[];
}) {
  const apiKey = openAiApiKey();
  if (!aiFeatureEnabled()) throw new Error("AI minutes generation is disabled until VISION_MEETING_AI_ENABLED=1 is set.");
  if (!apiKey) throw new Error("VISION_MEETING_AI_API_KEY or OPENAI_API_KEY is required for analysis.");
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
  const res = await fetchWithRetries("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: analysisModel(),
      temperature: 0.2,
      response_format: schema,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  }, "analysis");
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("Minutes generation returned no content.");
  const parsed = JSON.parse(content) as Omit<VisionMeetingAIDraft, "transcript" | "provider" | "model">;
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
    provider: "openai",
    model: analysisModel(),
  } satisfies VisionMeetingAIDraft;
}

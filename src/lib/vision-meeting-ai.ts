import { safeVisionString } from "@/lib/vision-center-access-server";

export type VisionMeetingAIDraft = {
  transcript: string;
  minutesMarkdown: string;
  ministries: string[];
  decisions: string[];
  recommendations: string[];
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

function transcriptionModel() {
  return process.env.VISION_MEETING_TRANSCRIBE_MODEL?.trim() || "gpt-4o-mini-transcribe";
}

function analysisModel() {
  return process.env.VISION_MEETING_ANALYSIS_MODEL?.trim() || "gpt-4o-mini";
}

function minifyLines(lines: string[]) {
  return lines
    .map((line) => safeVisionString(line, 400))
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 16);
}

export function isVisionMeetingAIConfigured() {
  return Boolean(openAiApiKey());
}

export function visionMeetingAIConfigHint() {
  return "Configure VISION_MEETING_AI_API_KEY (or OPENAI_API_KEY) and optional transcription/analysis model overrides before enabling AI transcription.";
}

export async function transcribeVisionMeetingAudio(input: {
  bytes: Buffer;
  fileName: string;
  contentType: string;
}) {
  const apiKey = openAiApiKey();
  if (!apiKey) throw new Error("VISION_MEETING_AI_API_KEY or OPENAI_API_KEY is required for transcription.");
  const form = new FormData();
  form.append("model", transcriptionModel());
  form.append("response_format", "text");
  form.append("file", new Blob([new Uint8Array(input.bytes)], { type: input.contentType }), input.fileName);
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Transcription failed (${res.status}).`);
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
    "Build concise leadership minutes in markdown with sections: Summary, Decisions, Recommendations, Action Items, Risks, Follow-up.",
    "Also extract decisions/recommendations/action items as arrays.",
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
          ministries: { type: "array", items: { type: "string" } },
          decisions: { type: "array", items: { type: "string" } },
          recommendations: { type: "array", items: { type: "string" } },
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
        required: ["minutesMarkdown", "ministries", "decisions", "recommendations", "actionItems"],
      },
    },
  };
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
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
  });
  if (!res.ok) throw new Error(`Minutes generation failed (${res.status}).`);
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("Minutes generation returned no content.");
  const parsed = JSON.parse(content) as Omit<VisionMeetingAIDraft, "transcript" | "provider" | "model">;
  return {
    transcript: safeVisionString(input.transcript, 150000),
    minutesMarkdown: safeVisionString(parsed.minutesMarkdown, 60000),
    ministries: minifyLines(parsed.ministries || []),
    decisions: minifyLines(parsed.decisions || []),
    recommendations: minifyLines(parsed.recommendations || []),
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

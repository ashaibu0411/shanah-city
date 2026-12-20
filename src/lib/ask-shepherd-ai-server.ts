/**
 * Server-only AI calls for Ask Shepherd.
 * Credentials never exposed to the browser.
 */

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type ProviderErrorCode = "not_configured" | "provider_error" | "empty_response" | "network_error";

export type AiChatResult =
  | { ok: true; text: string; model: string }
  | {
      ok: false;
      code: ProviderErrorCode;
      /** Safe log line only — no raw provider body. */
      logHint: string;
      httpStatus?: number;
    };

export type AiTranscriptionResult =
  | { ok: true; text: string; model: string }
  | {
      ok: false;
      code: ProviderErrorCode;
      logHint: string;
      httpStatus?: number;
    };

export type AiStructuredResult<T> =
  | { ok: true; model: string; data: T }
  | {
      ok: false;
      code: ProviderErrorCode;
      logHint: string;
      httpStatus?: number;
    };

export type AskShepherdAiCapabilities = {
  providerKind: "openai" | "custom";
  supportsStructuredChat: boolean;
  supportsAudioTranscription: boolean;
};

function getModel() {
  return process.env.ASK_SHEPHERD_AI_MODEL?.trim() || "gpt-4o-mini";
}

function getChatApiUrl() {
  const explicit = process.env.ASK_SHEPHERD_AI_API_URL?.trim();
  if (explicit) return explicit;
  return "https://api.openai.com/v1/chat/completions";
}

function getTranscriptionApiUrl() {
  const explicit = process.env.ASK_SHEPHERD_AI_TRANSCRIBE_API_URL?.trim();
  if (explicit) return explicit;
  const chatUrl = getChatApiUrl();
  if (chatUrl.endsWith("/chat/completions")) {
    return chatUrl.replace(/\/chat\/completions$/, "/audio/transcriptions");
  }
  return "https://api.openai.com/v1/audio/transcriptions";
}

function providerKindFromUrl(url: string): "openai" | "custom" {
  try {
    const host = new URL(url).host.toLowerCase();
    return host.includes("openai.com") ? "openai" : "custom";
  } catch {
    return "custom";
  }
}

function getApiKey() {
  return process.env.ASK_SHEPHERD_AI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || "";
}

function getTimeoutMs() {
  return Math.min(120_000, Math.max(5_000, Number(process.env.ASK_SHEPHERD_AI_TIMEOUT_MS) || 45_000));
}

function getMaxRetries() {
  const n = Number(process.env.ASK_SHEPHERD_AI_RETRIES);
  if (!Number.isFinite(n)) return 2;
  return Math.min(5, Math.max(0, Math.trunc(n)));
}

function shouldRetry(status: number) {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

function retryDelayMs(attempt: number) {
  return Math.min(2_000 + attempt * 1_500, 8_000);
}

async function wait(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export function isAskShepherdAiConfigured(): boolean {
  return Boolean(getApiKey());
}

export function getAskShepherdAiCapabilities(): AskShepherdAiCapabilities {
  const chat = getChatApiUrl();
  const transcription = getTranscriptionApiUrl();
  const hostMatch = (() => {
    try {
      return new URL(chat).host === new URL(transcription).host;
    } catch {
      return false;
    }
  })();
  return {
    providerKind: providerKindFromUrl(chat),
    supportsStructuredChat: true,
    supportsAudioTranscription: hostMatch || transcription.startsWith("https://api.openai.com/"),
  };
}

/** Test hook: override fetch for mocks. */
let fetchImpl: typeof fetch = globalThis.fetch;

export function setAskShepherdAiFetchForTests(fn: typeof fetch) {
  fetchImpl = fn;
}

export function resetAskShepherdAiFetchForTests() {
  fetchImpl = globalThis.fetch;
}

async function providerRequest(input: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit;
}): Promise<
  | { ok: true; text: string }
  | { ok: false; code: ProviderErrorCode; logHint: string; httpStatus?: number }
> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return { ok: false, code: "not_configured", logHint: "missing_api_key" };
  }
  const retries = getMaxRetries();
  let lastFailure: { ok: false; code: ProviderErrorCode; logHint: string; httpStatus?: number } | null = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), getTimeoutMs());
    try {
      const res = await fetchImpl(input.url, {
        method: input.method || "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          ...(input.headers || {}),
        },
        body: input.body,
        signal: controller.signal,
      });
      const raw = await res.text();
      clearTimeout(timer);
      if (res.ok) return { ok: true, text: raw };
      lastFailure = {
        ok: false,
        code: "provider_error",
        logHint: `provider_http_${res.status}`,
        httpStatus: res.status,
      };
      if (!shouldRetry(res.status) || attempt >= retries) {
        return lastFailure;
      }
      await wait(retryDelayMs(attempt));
    } catch (error) {
      clearTimeout(timer);
      const abort = error instanceof Error && error.name === "AbortError";
      lastFailure = {
        ok: false,
        code: "network_error",
        logHint: abort ? "timeout_or_abort" : "fetch_failed",
      };
      if (attempt >= retries) return lastFailure;
      await wait(retryDelayMs(attempt));
    }
  }
  return (
    lastFailure || {
      ok: false,
      code: "network_error",
      logHint: "fetch_failed",
    }
  );
}

export async function callAskShepherdChat(messages: ChatMessage[]): Promise<AiChatResult> {
  const model = getModel();
  const maxTokens = Math.min(4096, Math.max(256, Number(process.env.ASK_SHEPHERD_AI_MAX_TOKENS) || 1200));
  const response = await providerRequest({
    url: getChatApiUrl(),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      temperature: 0.4,
    }),
  });
  if (!response.ok) return response;
  try {
    const data = JSON.parse(response.text) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return { ok: false, code: "empty_response", logHint: "empty_choices" };
    }
    return { ok: true, text: text.slice(0, 24_000), model };
  } catch {
    return { ok: false, code: "provider_error", logHint: "invalid_provider_json" };
  }
}

export async function callAskShepherdStructuredJson<T>(input: {
  messages: ChatMessage[];
  schemaName: string;
  schema: Record<string, unknown>;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<AiStructuredResult<T>> {
  const model = input.model?.trim() || process.env.ASK_SHEPHERD_AI_STRUCTURED_MODEL?.trim() || getModel();
  const maxTokens = Math.min(4096, Math.max(256, input.maxTokens || Number(process.env.ASK_SHEPHERD_AI_MAX_TOKENS) || 1200));
  const response = await providerRequest({
    url: getChatApiUrl(),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      messages: input.messages,
      max_tokens: maxTokens,
      temperature: input.temperature ?? 0.2,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: input.schemaName,
          schema: input.schema,
        },
      },
    }),
  });
  if (!response.ok) return response;
  try {
    const parsed = JSON.parse(response.text) as { choices?: Array<{ message?: { content?: string } }> };
    const content = parsed.choices?.[0]?.message?.content?.trim();
    if (!content) return { ok: false, code: "empty_response", logHint: "empty_choices" };
    return { ok: true, model, data: JSON.parse(content) as T };
  } catch {
    return { ok: false, code: "provider_error", logHint: "invalid_provider_json" };
  }
}

export async function callAskShepherdTranscription(input: {
  bytes: Buffer;
  fileName: string;
  contentType: string;
  model?: string;
}): Promise<AiTranscriptionResult> {
  const model = input.model?.trim() || process.env.ASK_SHEPHERD_AI_TRANSCRIBE_MODEL?.trim() || "gpt-4o-mini-transcribe";
  const form = new FormData();
  form.append("model", model);
  form.append("response_format", "text");
  form.append("file", new Blob([new Uint8Array(input.bytes)], { type: input.contentType }), input.fileName);
  const response = await providerRequest({
    url: getTranscriptionApiUrl(),
    body: form,
  });
  if (!response.ok) return response;
  const text = response.text.trim();
  if (!text) return { ok: false, code: "empty_response", logHint: "empty_transcription" };
  return { ok: true, text: text.slice(0, 150000), model };
}

import { MAX_TRANSCRIPTION_BYTES, MAX_MEETING_TRANSCRIPT_CHARS } from "@/lib/vision-meeting-policy";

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


/** Stream chat only; structured outputs and transcription retain their existing transport. */
export async function streamAskShepherdChat(
  messages: ChatMessage[],
  onDelta: (delta: string) => void,
  signal?: AbortSignal,
): Promise<AiChatResult> {
  const model = getModel();
  const apiKey = getApiKey();
  if (!apiKey) return { ok: false, code: "not_configured", logHint: "missing_api_key" };
  const maxTokens = Math.min(4096, Math.max(256, Number(process.env.ASK_SHEPHERD_AI_MAX_TOKENS) || 1200));
  const retries = getMaxRetries();
  for (let attempt = 0; attempt <= retries; attempt++) {
    let text = "";
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    const timer = setTimeout(abort, getTimeoutMs());
    try {
      const res = await fetchImpl(getChatApiUrl(), {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.4, stream: true }),
        signal: controller.signal,
      });
      if (!res.ok) {
        await res.body?.cancel();
        if (signal?.aborted || attempt >= retries || !shouldRetry(res.status)) {
          return { ok: false, code: "provider_error", logHint: `provider_http_${res.status}`, httpStatus: res.status };
        }
      } else {
        const emit = (chunk: string) => {
          const part = chunk.slice(0, Math.max(0, 24_000 - text.length));
          if (part) { text += part; onDelta(part); }
        };
        if (!res.headers.get("content-type")?.includes("text/event-stream")) {
          // Compatible providers may return a regular completion even when streaming is requested.
          const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
          emit(data.choices?.[0]?.message?.content ?? "");
        } else {
          if (!res.body) throw new Error("missing_stream_body");
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let pending = "";
          let completed = false;
          try {
            while (!completed) {
              const { done, value } = await reader.read();
              pending += decoder.decode(value, { stream: !done });
              let newline: number;
              while ((newline = pending.indexOf("\n")) >= 0) {
                const line = pending.slice(0, newline).trim();
                pending = pending.slice(newline + 1);
                if (!line.startsWith("data:")) continue;
                const payload = line.slice(5).trim();
                if (payload === "[DONE]") { completed = true; break; }
                const frame = JSON.parse(payload) as {
                  error?: unknown;
                  choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>;
                };
                if (frame.error) throw new Error("provider_stream_error");
                const choice = frame.choices?.[0];
                if (typeof choice?.delta?.content === "string") emit(choice.delta.content);
                if (choice?.finish_reason === "content_filter") throw new Error("provider_content_filter");
              }
              if (done) break;
            }
            if (!completed) throw new Error("incomplete_provider_stream");
          } finally {
            await reader.cancel().catch(() => {});
            reader.releaseLock();
          }
        }
        if (!text.trim()) return { ok: false, code: "empty_response", logHint: "empty_choices" };
        return { ok: true, text: text.trim(), model };
      }
    } catch {
      // Never replay a partially displayed reply.
      if (text || signal?.aborted || attempt >= retries) {
        return { ok: false, code: "network_error", logHint: "stream_interrupted" };
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
    if (signal?.aborted) return { ok: false, code: "network_error", logHint: "stream_interrupted" };
    await wait(retryDelayMs(attempt));
  }
  return { ok: false, code: "network_error", logHint: "stream_interrupted" };
}

export async function callAskShepherdStructuredJson<T>(input: {
  messages: ChatMessage[];
  schemaName: string;
  schema: Record<string, unknown>;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  requireComplete?: boolean;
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
    const parsed = JSON.parse(response.text) as { choices?: Array<{ finish_reason?: string; message?: { content?: string } }> };
    if (input.requireComplete && parsed.choices?.[0]?.finish_reason !== "stop") {
      return { ok: false, code: "provider_error", logHint: "incomplete_structured_response" };
    }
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
  const model = input.model?.trim() || process.env.ASK_SHEPHERD_AI_TRANSCRIBE_MODEL?.trim() || "gpt-transcribe";
  if (!input.bytes.length || input.bytes.length > MAX_TRANSCRIPTION_BYTES) {
    return { ok: false, code: "provider_error", logHint: "transcription_file_size_out_of_bounds" };
  }
  const form = new FormData();
  form.append("model", model);
  const currentModel = model === "gpt-transcribe" || model.startsWith("gpt-transcribe-");
  form.append("response_format", currentModel ? "json" : "text");
  if (currentModel) form.append("chunking_strategy", "auto");
  form.append("file", new Blob([new Uint8Array(input.bytes)], { type: input.contentType }), input.fileName);
  const response = await providerRequest({
    url: getTranscriptionApiUrl(),
    body: form,
  });
  if (!response.ok) return response;
  let text: string;
  try {
    const value: unknown = currentModel ? JSON.parse(response.text)?.text : response.text;
    if (typeof value !== "string") return { ok: false, code: "provider_error", logHint: "invalid_transcription_response" };
    text = value.trim();
  } catch {
    return { ok: false, code: "provider_error", logHint: "invalid_transcription_response" };
  }
  if (!text) return { ok: false, code: "empty_response", logHint: "empty_transcription" };
  if (text.length > MAX_MEETING_TRANSCRIPT_CHARS) return { ok: false, code: "provider_error", logHint: "transcript_too_long" };
  return { ok: true, text, model };
}

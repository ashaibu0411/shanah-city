"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AppNavIconGlyph } from "@/components/home/premium/PremiumHomeIcons";
import { ASK_SHEPHERD_BUILTIN_RESOURCES } from "@/lib/ask-shepherd-resources-data";
import { AskShepherdMarkdown } from "@/components/leadership/AskShepherdMarkdown";

import type { AskShepherdDepartmentKey } from "@/lib/ask-shepherd-departments";

const STARTERS = [
  { title: "Plan ministry growth", icon: "growth", category: "leadership-development", prompt: "Help me set measurable ministry growth goals and create a practical 30-day action plan." },
  { title: "Build a stronger team", icon: "/community", category: "team-challenges", prompt: "Help me build an engaged, reliable ministry team and delegate responsibilities effectively." },
  { title: "Prepare a message", icon: "/messages", category: "communication", prompt: "Help me write an encouraging, clear message to my ministry team about our next steps." },
  { title: "Navigate a challenge", icon: "/give", category: "conflict", prompt: "Help me approach a difficult ministry conversation with biblical wisdom, empathy and accountability." },
] as const;

const FINANCE_STARTERS = [
  { title: "Sunday count", icon: "/give", category: "app-guide", prompt: "How do I submit a Sunday count?" },
  { title: "Record a gift", icon: "/give", category: "app-guide", prompt: "How do I record a gift?" },
  { title: "Covenant Partners", icon: "/community", category: "app-guide", prompt: "How do I view Covenant Partners?" },
  { title: "Finance reports", icon: "growth", category: "app-guide", prompt: "How do I view finance reports?" },
] as const;

type SessionPayload = {
  department: { key: string; label: string; groupId: string };
  access: { accessReason: string; isPastoralOversight: boolean };
  categories: { id: string; label: string }[];
  aiConfigured: boolean;
};

type ChatReply = {
  error?: string;
  assistantMessage?: string;
  conversationId?: string | null;
  ephemeralTeamContextLocked?: boolean;
  usedStaticSafeguarding?: boolean;
  safeguarding?: string;
  streamReceiptToken?: string;
};

async function readStreamingReply(response: Response, onDelta: (delta: string) => void): Promise<ChatReply> {
  if (!response.body) throw new Error("No reply received. Please try again.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let complete: ChatReply | undefined;
  try {
    while (true) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      let newline: number;
      while ((newline = pending.indexOf("\n")) >= 0) {
        const line = pending.slice(0, newline);
        pending = pending.slice(newline + 1);
        if (!line.trim()) continue;
        const frame = JSON.parse(line) as ChatReply & { type: string; delta?: string };
        if (frame.type === "delta" && typeof frame.delta === "string") onDelta(frame.delta);
        if (frame.type === "error") throw new Error(frame.error || "Ask Shepherd could not complete the reply.");
        if (frame.type === "complete") complete = frame;
      }
      if (done) break;
    }
    if (pending.trim() || !complete || typeof complete.assistantMessage !== "string") {
      throw new Error("The reply was interrupted. Please try again.");
    }
    return complete;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

type ConvSummary = {
  id: string;
  title: string;
  category: string;
  savedToLibrary: boolean;
  updatedAt: string;
};

export function AskShepherdClient({ departmentKey = "worship", welcomeHeader }: { departmentKey?: AskShepherdDepartmentKey; welcomeHeader?: ReactNode }) {
  const financeGuideOnly = departmentKey === "finance-guide";
  const supportsTeamContext = departmentKey === "worship";
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConvSummary[]>([]);
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  /** Set only when continuing a **saved** thread (messages persist server-side). */
  const [conversationId, setConversationId] = useState<string | null>(null);
  /** Server-signed state: ephemeral thread used consented team context — save must stay disabled. */
  const [teamContextSaveLocked, setTeamContextSaveLocked] = useState(false);
  const [containsCriticalSafeguarding, setContainsCriticalSafeguarding] = useState(false);
  const [category, setCategory] = useState(financeGuideOnly ? "app-guide" : "general");
  const [teamMemberUserId, setTeamMemberUserId] = useState("");
  const [memberOptions, setMemberOptions] = useState<{ id: string; name: string; hasSharedTemperamentSummary: boolean }[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamingAnswer, setStreamingAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const answerRef = useRef<HTMLHeadingElement | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const [copyFeedback, setCopyFeedback] = useState("");

  const base = `/api/leadership/ask-shepherd/${departmentKey}`;

  const refreshSession = useCallback(async () => {
    setLoadError(null);
    const res = await fetch(`${base}/session`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError(String(data.error ?? "Could not load Ask Shepherd."));
      return;
    }
    setSession(data as SessionPayload);
  }, [base]);

  const refreshConversations = useCallback(async () => {
    const res = await fetch(`${base}/conversations`, { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as { conversations?: ConvSummary[] };
    if (res.ok && data.conversations) setConversations(data.conversations);
  }, [base]);

  const refreshMembers = useCallback(async () => {
    const res = await fetch(`${base}/members`, { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as {
      members?: { id: string; name: string; hasSharedTemperamentSummary: boolean }[];
    };
    if (res.ok && data.members) setMemberOptions(data.members);
  }, [base]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (!session) return;
    void refreshConversations();
    if (supportsTeamContext) void refreshMembers();
  }, [session, refreshConversations, refreshMembers, supportsTeamContext]);

  useEffect(() => {
    if (messages.length > 0) {
      answerRef.current?.focus({ preventScroll: true });
      answerRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
    }
    setShowLibrary(false);
  }, [messages.length]);

  const eligibleMembers = memberOptions.filter((m) => m.hasSharedTemperamentSummary);

  async function send() {
    const msg = input.trim();
    if (!msg || busy) return;
    if (conversationId && teamMemberUserId.trim()) {
      setError("Clear team context or start a new chat before continuing a saved conversation.");
      return;
    }
    setBusy(true);
    setError(null);
    setCopyFeedback("");
    setStreamingAnswer("");
    const historyBefore = messages;
    setMessages((m) => [...m, { role: "user", content: msg }]);
    setInput("");
    try {
      const res = await fetch(`${base}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/x-ndjson" },
        credentials: "include",
        body: JSON.stringify({
          message: msg,
          category,
          conversationId,
          teamMemberUserId: teamMemberUserId.trim() || null,
          ephemeralHistory: historyBefore,
        }),
      });
      const data = res.ok && res.headers.get("content-type")?.includes("application/x-ndjson")
        ? await readStreamingReply(res, delta => setStreamingAnswer(previous => previous + delta))
        : (await res.json().catch(() => ({}))) as ChatReply;
      // The final reply is not added to chat history until its private receipt is installed.
      if (data.streamReceiptToken) {
        const receipt = await fetch(`${base}/chat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ streamReceiptToken: data.streamReceiptToken }),
        });
        if (!receipt.ok) throw new Error("Could not verify the private chat. Start a new chat before continuing.");
      }
      if (data.ephemeralTeamContextLocked === true) {
        setTeamContextSaveLocked(true);
      }
      if (!res.ok) {
        throw new Error(String(data.error ?? "Request failed"));
      }
      if (data.conversationId !== null && data.conversationId !== undefined) {
        setConversationId(String(data.conversationId));
      }
      if (data.usedStaticSafeguarding || data.safeguarding === "critical") {
        setContainsCriticalSafeguarding(true);
      }
      setMessages((m) => [...m, { role: "assistant", content: String(data.assistantMessage) }]);
      void refreshConversations();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
      setMessages(historyBefore);
      setInput(msg);
    } finally {
      setStreamingAnswer("");
      setBusy(false);
    }
  }

  async function loadConversation(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${base}/conversations/${id}`, { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as {
        conversation?: {
          id: string;
          messages: { role: string; content: string }[];
        };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Could not load conversation");
      const conv = data.conversation!;
      setConversationId(conv.id);
      setTeamMemberUserId("");
      setInput("");
      setCopyFeedback("");
      setTeamContextSaveLocked(false);
      setContainsCriticalSafeguarding(false);
      setMessages(
        conv.messages
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function newChat() {
    setBusy(true);
    try {
      const res = await fetch(`${base}/session/clear-ephemeral-team-context`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Could not start a new private chat. Please try again.");
      setConversationId(null);
      setMessages([]);
      setInput("");
      setCopyFeedback("");
      setTeamMemberUserId("");
      setTeamContextSaveLocked(false);
      setContainsCriticalSafeguarding(false);
      setError(null);
    } catch {
      setError("Could not start a new private chat. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function saveToLibrary() {
    if (messages.length === 0) return;
    if (containsCriticalSafeguarding) {
      setError("Sensitive safeguarding conversations cannot be saved to the library. Use your church safeguarding process.");
      return;
    }
    if (teamContextSaveLocked) {
      setError(
        "This thread used consented team context and cannot be saved. Copy what you need, tap New chat (starts a new server session), then continue without team context if you need to save.",
      );
      return;
    }
    if (conversationId) {
      setError("This is already a saved thread. Use Delete in Saved guidance to remove it.");
      return;
    }
    const title =
      window.prompt("Title for saved guidance", messages.find((m) => m.role === "user")?.content.slice(0, 60) ?? "Saved guidance") ??
      "";
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${base}/save`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title.trim(),
          category,
          messages,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      if (!res.ok) throw new Error(String(data.error ?? "Save failed"));
      await newChat();
      void refreshConversations();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function removeConversation(id: string) {
    if (busy) return;
    if (!confirm("Delete this saved conversation?")) return;
    const res = await fetch(`${base}/conversations/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (conversationId === id) void newChat();
      void refreshConversations();
    }
  }

  async function copyLast() {
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (!last?.content) return;
    if (!navigator.clipboard) {
      setCopyFeedback("Copy is unavailable here. Select the response text to copy it manually.");
      return;
    }
    try {
      await navigator.clipboard.writeText(last.content);
      setCopyFeedback("Response copied");
    } catch {
      setCopyFeedback("Could not copy. Select the response text to copy it manually.");
    }
  }

  if (loadError) {
    return <>{welcomeHeader}<div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">{loadError}</div></>;
  }

  if (!session) {
    return <>{welcomeHeader}<div className="text-sm text-night-600">Loading…</div></>;
  }

  const control = "min-h-[44px] rounded-lg border border-night-200 px-3 py-2 text-sm font-medium text-night-800 transition hover:bg-sand-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b762d] disabled:opacity-50";
  const selectStyle = "mt-1 min-h-[44px] w-full min-w-0 rounded-lg border border-night-200 bg-white px-3 py-2 text-sm text-night-900";
  const hasResponse = messages.some(m => m.role === "assistant");
  const readingMode = messages.length > 0;
  const latest = messages.at(-1);
  const answer = latest?.role === "assistant" ? latest.content : null;

  function chooseStarter(starter: typeof STARTERS[number] | typeof FINANCE_STARTERS[number]) {
    if (busy) return;
    setInput(starter.prompt);
    if (session?.categories.some(c => c.id === starter.category)) setCategory(starter.category);
    composerRef.current?.focus();
  }

  return (
    <>
    {!readingMode && welcomeHeader}
    <div className={`mx-auto pb-24 ${readingMode ? "max-w-[760px]" : "max-w-6xl"}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {!readingMode && <p className="text-sm text-night-600">{financeGuideOnly ? "Private help for your Finance Team role" : `Private leadership support for ${session.department.label}`}</p>}
        <div className={`flex flex-wrap items-center gap-2 ${readingMode ? "ml-auto" : ""}`}>
          {readingMode && <button type="button" className={control} aria-expanded={showLibrary} aria-controls="shepherd-library" disabled={busy} onClick={() => setShowLibrary(v => !v)}>{financeGuideOnly ? "Saved guidance" : "Saved guidance & resources"}</button>}
        <button type="button" className={control} disabled={busy} onClick={() => void newChat()}>
          <span aria-hidden="true" className="mr-2 text-lg leading-none">+</span>New chat
        </button>
        </div>
      </div>
      {!financeGuideOnly && !session.aiConfigured && (
        <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          AI guidance is temporarily unavailable. App guide instructions, ministry resources and immediate safeguarding guidance are still available.
        </div>
      )}
      <div className={`grid min-w-0 gap-5 ${readingMode ? "" : "xl:grid-cols-[minmax(0,1fr)_280px]"}`}>
        <section id="ask" aria-label="Ask Shepherd chat" className={`min-w-0 scroll-mt-24 ${readingMode ? "bg-transparent" : "overflow-hidden rounded-2xl border border-night-200 bg-white shadow-sm"}`}>
          {!readingMode && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-night-200 px-4 py-3 sm:px-6">
            <p className="text-sm font-semibold text-night-900">{conversationId ? "Saved conversation" : "New conversation"}</p>
            <a href="#saved" className="text-sm font-medium text-night-700 underline underline-offset-4 xl:hidden">Saved guidance</a>
          </div>}
          <div role="log" aria-label="Ask Shepherd conversation" aria-live="polite" className={`min-w-0 ${readingMode ? "px-1 py-4 sm:px-4 sm:py-6" : "px-3 py-4 sm:px-6 sm:py-5"}`}>
            {messages.length === 0 && (
              <div className="py-1 sm:py-5">
                <div className="mx-auto max-w-lg text-center">
                  <div aria-hidden="true" className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#ffe58f] text-2xl font-semibold text-[#29251e]">✦</div>
                  <h2 className="text-2xl font-semibold tracking-tight text-night-950 sm:text-3xl">Ask Shepherd</h2>
                  <p className="mt-2 text-sm leading-relaxed text-night-600">{financeGuideOnly ? "What would you like to do in Finance?" : "How can I help you lead today?"}</p>
                </div>
                <div data-testid="shepherd-starters" className="mt-5 grid grid-cols-2 gap-2 sm:gap-3">
                  {(financeGuideOnly ? FINANCE_STARTERS : STARTERS).map(starter => (
                    <button key={starter.title} type="button" onClick={() => chooseStarter(starter)} disabled={busy || Boolean(input.trim())}
                      className="flex min-h-[82px] min-w-0 flex-col items-start justify-center gap-2 rounded-xl border border-night-200 bg-white px-3 py-3 text-left text-sm font-medium leading-snug text-night-900 transition hover:border-[#9b762d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#9b762d] disabled:opacity-50 sm:min-h-[92px]">
                      {starter.icon === "growth" ? <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center text-xl font-semibold leading-none text-night-700">↗</span> : <AppNavIconGlyph href={starter.icon} className="h-5 w-5 shrink-0 text-night-700" />}
                      <span className="break-words">{starter.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {readingMode && (
              <div data-testid="shepherd-answer-page">
                <h1 ref={answerRef} tabIndex={-1} className="mb-5 scroll-mt-28 font-display text-xl font-semibold text-night-900 outline-none sm:text-2xl">{conversationId ? "Saved guidance" : "Ask Shepherd"}</h1>
                {answer !== null ? (
                  <article aria-label="Latest answer" data-testid="shepherd-latest-answer">
                    <AskShepherdMarkdown content={answer} />
                  </article>
                ) : streamingAnswer ? (
                  <article aria-label="Answer in progress" aria-live="off" aria-busy="true" data-testid="shepherd-streaming-answer">
                    <AskShepherdMarkdown content={streamingAnswer} />
                    <p role="status" className="mt-3 text-sm text-night-600">Writing your answer…</p>
                  </article>
                ) : <p role="status" className="text-night-600">Ask Shepherd is thinking…</p>}
              </div>
            )}
          </div>
          {readingMode && answer !== null && (
            <details key={messages.length} className="mx-1 mb-4 border-t border-night-200 pt-3 sm:mx-4">
              <summary className="min-h-[44px] cursor-pointer py-3 text-sm font-medium text-night-700">Conversation history</summary>
              <div className="space-y-5 pb-3">
                {messages.slice(0, -1).map((m, i) => (
                  <div key={i} className="min-w-0">
                    <p className="mb-1 text-xs font-semibold text-night-600">{m.role === "user" ? "You" : "Ask Shepherd"}</p>
                    {m.role === "assistant" ? <AskShepherdMarkdown content={m.content} /> : <p className="whitespace-pre-wrap break-words text-night-900">{m.content}</p>}
                  </div>
                ))}
              </div>
            </details>
          )}
          <div className={`border-t border-night-200 pb-4 pt-3 ${readingMode ? "px-1 sm:px-4" : "px-3 sm:px-6"}`}>
            {containsCriticalSafeguarding && !conversationId && (
              <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950" role="status">This conversation includes critical safeguarding guidance and cannot be saved to the library.</p>
            )}
            {error && <p role="alert" className="mb-2 text-sm text-rose-600">{error}</p>}
            <form onSubmit={e => { e.preventDefault(); void send(); }} className="rounded-xl border border-night-300 bg-white p-3 focus-within:border-[#9b762d]">
              <label htmlFor="shepherd-message" className="sr-only">Your question</label>
              <textarea id="shepherd-message" ref={composerRef}
                className={`${readingMode ? "min-h-[56px]" : "min-h-[88px]"} w-full resize-y bg-white text-[16px] leading-relaxed text-night-900 placeholder:text-night-600 outline-none`}
                placeholder={readingMode ? "Ask a follow-up question…" : financeGuideOnly ? "Ask how to use a Finance workspace task…" : "Ask about leading your ministry or using the Shanah City app…"}
                value={input} onChange={e => setInput(e.target.value)} disabled={busy} />
              <div className="flex flex-col items-stretch gap-2 border-t border-night-200 pt-2 sm:flex-row sm:items-end sm:justify-between">
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-night-700">
                  Topic
                  <select className="min-h-[44px] w-full min-w-0 rounded-lg border border-night-200 bg-white px-2 py-2 text-sm text-night-900" value={category} disabled={busy} onChange={e => setCategory(e.target.value)}>
                    {session.categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </label>
                <button type="submit" className="min-h-[44px] shrink-0 self-end rounded-lg bg-[#ffe58f] px-3 py-2 text-sm font-semibold text-[#29251e] sm:px-5 transition hover:bg-[#f4d66f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b762d] disabled:opacity-50" disabled={busy || !input.trim()}>
                  {busy ? (streamingAnswer ? "Writing…" : "Thinking…") : "Send"} <span aria-hidden="true" className="ml-1">↑</span>
                </button>
              </div>
            </form>
            {readingMode && supportsTeamContext && teamMemberUserId && <p className="mt-3 text-xs text-night-600">Consented team context is attached. Review or clear it below before sending a follow-up.</p>}
            <details open={readingMode ? undefined : true} key={readingMode ? "answer-context" : "welcome-context"} className="mt-3">
              <summary className="cursor-pointer py-2 text-xs font-medium text-night-700">Ministry context &amp; privacy</summary>
            {supportsTeamContext ? (
              <div className="mt-3">
                <label className="block text-xs font-medium text-night-700">
                  Optional: consented team context
                  <select className={selectStyle} value={teamMemberUserId} disabled={busy || Boolean(conversationId)} onChange={e => setTeamMemberUserId(e.target.value)}>
                    <option value="">General guidance (no member profile)</option>
                    {eligibleMembers.map(m => <option key={m.id} value={m.id}>{m.name} — shared temperament summary</option>)}
                  </select>
                </label>
                <p className="mt-2 text-xs leading-relaxed text-night-600">Only members who completed the temperament reflection and chose to share a summary appear here. Shared context is never written into the saved library; saving is blocked for threads that used it.</p>
              </div>
            ) : <p className="mt-3 text-xs leading-relaxed text-night-600">{financeGuideOnly ? "Ask about a Finance task without entering donor names, amounts or other confidential information. This guide does not retrieve records or perform transactions." : "Name your ministry and describe the leadership challenge without including confidential personal details. Ask Shepherd does not retrieve member profiles or other restricted records."}</p>}
            </details>
            {hasResponse && answer !== null && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" className={control} disabled={busy} onClick={() => void copyLast()}>Copy last response</button>
                {!conversationId && !containsCriticalSafeguarding && (
                  <button type="button" className={control} disabled={busy || teamContextSaveLocked} onClick={() => void saveToLibrary()}>Save to library</button>
                )}
                {teamContextSaveLocked && <p className="text-xs text-night-600">Threads using consented team context cannot be saved.</p>}
              </div>
            )}
            <p role="status" className="mt-1 text-xs text-night-600">{copyFeedback}</p>
            <p className="mt-3 text-xs leading-relaxed text-night-600">Unsaved chats are private to this session. Review guidance before acting.</p>
            <details className="mt-2 border-t border-night-200 pt-2 text-xs leading-relaxed text-night-600">
              <summary className="cursor-pointer font-medium text-night-800">Privacy and responsible use</summary>
              <p className="mt-2">Unsaved chats stay in this browser session only. Use Save to library to keep guidance; critical safeguarding topics never store your message text on the server. Opening a saved thread continues on the server.</p>
              <p className="mt-2">Ask Shepherd is not a substitute for pastoral judgment or licensed counseling. Escalate abuse or safeguarding concerns through the church safeguarding process.</p>
            </details>
          </div>
        </section>
        <aside id="shepherd-library" hidden={readingMode && !showLibrary} className={`min-w-0 space-y-4 ${readingMode ? "order-first" : ""}`}>
          <section id="saved" className="scroll-mt-24 rounded-2xl border border-night-200 bg-white p-4">
            <h2 className="text-base font-semibold text-night-900">Saved guidance</h2>
            <p className="mt-1 text-xs leading-relaxed text-night-600">Return to conversations you have chosen to save.</p>
            <ul className="mt-3 divide-y divide-night-200 text-sm">
              {conversations.map(c => <li key={c.id} className="min-w-0 py-2">
                <button type="button" disabled={busy} className="w-full break-words py-2 text-left font-medium text-night-900 hover:underline disabled:opacity-50" onClick={() => void loadConversation(c.id)}>{c.title}</button>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs text-night-600">{new Date(c.updatedAt).toLocaleDateString("en-US")}</span>
                  <button type="button" disabled={busy} className="min-h-[36px] px-2 text-xs text-rose-700 disabled:opacity-50" onClick={() => void removeConversation(c.id)}>Delete</button>
                </div>
              </li>)}
              {conversations.length === 0 && <li className="rounded-lg bg-sand-50 p-3 text-sm text-night-600">No saved conversations yet.</li>}
            </ul>
          </section>
          {!financeGuideOnly && <details id="resources" className="scroll-mt-24 rounded-2xl border border-night-200 bg-white p-4">
            <summary className="cursor-pointer text-base font-semibold text-night-900">Ministry resources</summary>
            <p className="mt-2 text-xs text-night-600">Biblical guidance and practical principles, not a substitute for church policies.</p>
            <ul className="mt-3 divide-y divide-night-200">
              {ASK_SHEPHERD_BUILTIN_RESOURCES.map(r => <li key={r.slug} className="py-3 text-sm">
                <p className="font-medium text-night-900">{r.title}</p>
                <p className="mt-1 leading-relaxed text-night-700">{r.summary}</p>
              </li>)}
            </ul>
            {supportsTeamContext && <Link href="/worship/shepherding" className="text-sm font-medium text-brand-800 underline">Shepherding hub</Link>}
          </details>}
        </aside>
      </div>
    </div>
    </>
  );
}

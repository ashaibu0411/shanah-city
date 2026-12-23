import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAskShepherdApiRequest } from "@/lib/ask-shepherd-route";
import { parseAskShepherdDepartmentKey } from "@/lib/ask-shepherd-departments";
import {
  assertNotAdminBypassingAskShepherd,
  canUseLeadershipAppGuide,
  resolveAskShepherdAccess,
} from "@/lib/ask-shepherd-access-server";
import { runAskShepherdChatTurn } from "@/lib/ask-shepherd-server";
import { isAppGuideRequest } from "@/lib/ask-shepherd-app-guide";
import { assessSafeguardingSignals } from "@/lib/ask-shepherd-safeguarding";
import {
  ASK_SHEPHERD_EPHEMERAL_PRIVACY_COOKIE,
  appendEphemeralTurnReceipt,
  createFreshEphemeralPrivacyCookie,
  createStreamReceiptToken,
  redeemStreamReceiptToken,
  ephemeralTeamContextLockedFromPayload,
  isAskShepherdEphemeralPrivacyConfigured,
  parseEphemeralPrivacyCookie,
  setEphemeralPrivacyCookieOnResponse,
  validateEphemeralHistoryAgainstCookie,
  validateEphemeralPrivacyBinding,
} from "@/lib/ask-shepherd-ephemeral-privacy-cookie";

export async function POST(
  request: Request,
  context: { params: Promise<{ departmentKey: string }> },
) {
  const gate = await requireAskShepherdApiRequest();
  if ("error" in gate && gate.error) return gate.error;
  const user = gate.user!;

  const { departmentKey } = await context.params;
  const def = parseAskShepherdDepartmentKey(departmentKey);
  if (!def) {
    return NextResponse.json({ error: "Department not available." }, { status: 404 });
  }

  try {
    await assertNotAdminBypassingAskShepherd(user);
    const access = await resolveAskShepherdAccess(user, def);
    if (!access) {
      return NextResponse.json({ error: "Not authorized." }, { status: 403 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      message?: unknown;
      category?: unknown;
      conversationId?: unknown;
      teamMemberUserId?: unknown;
      ephemeralHistory?: unknown;
      streamReceiptToken?: unknown;
    };

    if (typeof body.streamReceiptToken === "string") {
      const cookieStore = await cookies();
      const next = redeemStreamReceiptToken({
        token: body.streamReceiptToken,
        previousRaw: cookieStore.get(ASK_SHEPHERD_EPHEMERAL_PRIVACY_COOKIE)?.value,
        userId: user.id,
        departmentKey: def.key,
      });
      if (!next) return NextResponse.json({ error: "Chat session changed. Start a new chat before continuing." }, { status: 409 });
      const res = NextResponse.json({ ok: true });
      setEphemeralPrivacyCookieOnResponse(res, next);
      return res;
    }

    const message = String(body.message ?? "").trim();
    const category = String(body.category ?? "general").trim() || "general";
    if (assessSafeguardingSignals(message).level === "none" && isAppGuideRequest(message, category) && !await canUseLeadershipAppGuide(user, access)) {
      return NextResponse.json({ error: "App Guide is reserved for department leaders and authorized Finance Team members." }, { status: 403 });
    }
    const conversationId =
      body.conversationId === null || body.conversationId === undefined || body.conversationId === ""
        ? null
        : String(body.conversationId).trim();
    const teamMemberUserId =
      body.teamMemberUserId === null ||
      body.teamMemberUserId === undefined ||
      body.teamMemberUserId === ""
        ? null
        : String(body.teamMemberUserId).trim();

    const ephemeralHistory = Array.isArray(body.ephemeralHistory)
      ? body.ephemeralHistory
          .map((row: { role?: unknown; content?: unknown }) => ({
            role: row.role === "assistant" ? ("assistant" as const) : row.role === "user" ? ("user" as const) : null,
            content: String(row.content ?? ""),
          }))
          .filter((row): row is { role: "user" | "assistant"; content: string } => row.role !== null)
      : [];

    const ephemeralTurn = conversationId === null || conversationId === "";

    const cookieStore = await cookies();
    const existingPrivacyCookie = cookieStore.get(ASK_SHEPHERD_EPHEMERAL_PRIVACY_COOKIE)?.value;

    if (ephemeralTurn) {
      const histCheck = validateEphemeralHistoryAgainstCookie({
        cookieRaw: existingPrivacyCookie,
        userId: user.id,
        departmentKey: def.key,
        ephemeralHistory,
      });
      if (!histCheck.ok) {
        const msg =
          histCheck.clientErrorCode === "privacy_verification_unconfigured" ?
            "Server configuration prevents verifying privacy rules."
          : histCheck.clientErrorCode === "ephemeral_history_malformed" ? "Invalid chat history format."
          : "Chat session changed. Start a new chat before continuing.";
        return NextResponse.json(
          { error: msg, clientErrorCode: histCheck.clientErrorCode },
          { status: histCheck.status },
        );
      }
    }

    const turnInput = {
      user,
      department: def,
      conversationId,
      message,
      category,
      teamMemberUserId,
      ephemeralHistory,
    };

    const existingBinding = validateEphemeralPrivacyBinding(parseEphemeralPrivacyCookie(existingPrivacyCookie), user.id, def.key);
    const wantsStream = request.headers.get("accept") === "application/x-ndjson" && !teamMemberUserId &&
      assessSafeguardingSignals(message).level === "none" &&
      !(ephemeralTurn && existingBinding.ok && ephemeralTeamContextLockedFromPayload(existingBinding.payload));
    if (wantsStream) {
      const baseCookie = ephemeralTurn ? (existingBinding.ok ? existingPrivacyCookie! : createFreshEphemeralPrivacyCookie({ userId: user.id, departmentKey: def.key })) : null;
      const encoder = new TextEncoder();
      const abort = new AbortController();
      const stop = () => abort.abort();
      request.signal.addEventListener("abort", stop, { once: true });
      if (request.signal.aborted) stop();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const emit = (frame: object) => {
            if (!abort.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(frame) + "\n"));
          };
          try {
            const result = await runAskShepherdChatTurn({ ...turnInput, signal: abort.signal, onDelta: delta => emit({ type: "delta", delta }) });
            if (!result.ok) {
              emit({ type: "error", error: result.error, clientErrorCode: result.clientErrorCode });
              return;
            }
            let streamReceiptToken: string | undefined;
            if (baseCookie) {
              const next = appendEphemeralTurnReceipt({ existingRaw: baseCookie, userId: user.id, departmentKey: def.key,
                userMessage: message, assistantMessage: result.assistantMessage, teamContextThisTurn: result.ephemeralUsedTeamContext === true,
                kind: result.usedStaticSafeguarding ? "crit" : "ai" });
              streamReceiptToken = createStreamReceiptToken(baseCookie, next);
            }
            emit({ type: "complete", ok: true, conversationId: result.conversationId, assistantMessage: result.assistantMessage,
              safeguarding: result.safeguarding, usedStaticSafeguarding: result.usedStaticSafeguarding ?? false,
              ephemeralTeamContextLocked: result.ephemeralUsedTeamContext === true, streamReceiptToken });
          } catch {
            emit({ type: "error", error: "Request could not be completed. Please try again." });
          } finally {
            request.signal.removeEventListener("abort", stop);
            try { controller.close(); } catch { /* Reader already canceled. */ }
          }
        },
        cancel() { stop(); },
      });
      const response = new NextResponse(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
      if (baseCookie && !existingBinding.ok) setEphemeralPrivacyCookieOnResponse(response, baseCookie);
      return response;
    }

    const result = await runAskShepherdChatTurn(turnInput);

    const usedThisTurn = "ephemeralUsedTeamContext" in result && result.ephemeralUsedTeamContext === true;

    let newPrivacyCookie: string | null = null;
    if (ephemeralTurn && result.ok && isAskShepherdEphemeralPrivacyConfigured()) {
      try {
        newPrivacyCookie = appendEphemeralTurnReceipt({
          existingRaw: existingPrivacyCookie,
          userId: user.id,
          departmentKey: def.key,
          userMessage: message,
          assistantMessage: result.assistantMessage,
          teamContextThisTurn: usedThisTurn,
          kind: result.usedStaticSafeguarding ? "crit" : "ai",
        });
      } catch {
        newPrivacyCookie = null;
      }
    }

    let ephemeralTeamContextLocked = false;
    if (ephemeralTurn) {
      const raw = newPrivacyCookie ?? existingPrivacyCookie;
      const bound = validateEphemeralPrivacyBinding(
        parseEphemeralPrivacyCookie(raw),
        user.id,
        def.key,
      );
      ephemeralTeamContextLocked = bound.ok && ephemeralTeamContextLockedFromPayload(bound.payload);
    }

    const buildJson = () => {
      if (!result.ok) {
        return {
          error: result.error,
          retryAfterSeconds: result.retryAfterSeconds,
          clientErrorCode: result.clientErrorCode,
          ...(ephemeralTurn ? { ephemeralTeamContextLocked } : {}),
        };
      }
      return {
        ok: true,
        conversationId: result.conversationId,
        assistantMessage: result.assistantMessage,
        safeguarding: result.safeguarding,
        usedStaticSafeguarding: result.usedStaticSafeguarding ?? false,
        ...(ephemeralTurn ? { ephemeralTeamContextLocked } : {}),
      };
    };

    if (!ephemeralTurn) {
      return NextResponse.json(buildJson(), { status: result.ok ? 200 : result.status });
    }

    const res = NextResponse.json(buildJson(), { status: result.ok ? 200 : result.status });
    if (newPrivacyCookie !== null) {
      setEphemeralPrivacyCookieOnResponse(res, newPrivacyCookie);
    }
    return res;
  } catch {
    return NextResponse.json({ error: "Request could not be completed." }, { status: 400 });
  }
}

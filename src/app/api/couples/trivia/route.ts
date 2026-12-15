import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  advanceTrivia,
  answerTrivia,
  ensureTriviaBankSeeded,
  getTriviaRoundForUser,
  playCardForRound,
  reportTriviaQuestion,
  resultsForRound,
  startTriviaRound,
  triviaCoverage,
  triviaEditorAccess,
} from "@/lib/couple-trivia-server";
import type { TriviaCategory, TriviaDifficulty, TriviaRoundMode } from "@/lib/couple-trivia-types";
import { getActiveCoupleLinkForUserId } from "@/lib/couple-link-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { gamePush } from "@/lib/couple-notify-payload";

async function actor() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getUserFromSession(token);
}

export async function GET(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const url = new URL(request.url);
  const roundId = url.searchParams.get("round");
  try {
    await ensureTriviaBankSeeded();
    const canEditQuestions = await triviaEditorAccess(user);
    if (roundId) {
      const round = await getTriviaRoundForUser(user, roundId);
      if (!round) return NextResponse.json({ error: "Round not found." }, { status: 404 });
      if (round.status === "completed") {
        return NextResponse.json({
          round,
          card: null,
          results: await resultsForRound(round),
          canEditQuestions,
        });
      }
      return NextResponse.json({
        round,
        card: await playCardForRound(round),
        canEditQuestions,
      });
    }
    return NextResponse.json({ coverage: await triviaCoverage(), canEditQuestions });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not open trivia." },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const user = await actor();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action ?? "");
  try {
    if (action === "start") {
      const round = await startTriviaRound(user, {
        size: typeof body.size === "number" ? body.size : Number(body.size ?? 10),
        mode: (body.mode as TriviaRoundMode | undefined) ?? "alone",
        category: (body.category as TriviaCategory | null | undefined) ?? null,
        difficulty: (body.difficulty as TriviaDifficulty | null | undefined) ?? null,
        partnerUserId: typeof body.partnerUserId === "string" ? body.partnerUserId : null,
      });
      if (round.mode === "challenge") {
        const link = await getActiveCoupleLinkForUserId(user.id);
        const partnerId = link ? partnerIdFromLink(link, user.id) : null;
        if (link && partnerId) {
          const push = gamePush("challenge", round.id, `${round.size}:start`);
          void notifyLinkedPartner({
            partnerId,
            coupleLinkId: link.id,
            kind: "game-challenge",
            payload: {
              title: push.title,
              body: push.body,
              url: `/couples/marriage/games?trivia=${encodeURIComponent(round.id)}`,
            },
            dedupeKey: `couple-trivia:challenge:${round.id}`,
          }).catch(() => undefined);
        }
      }
      return NextResponse.json({
        round,
        card: await playCardForRound(round),
        canEditQuestions: await triviaEditorAccess(user),
      });
    }
    if (action === "answer") {
      const card = await answerTrivia(user, String(body.roundId ?? ""), String(body.choiceId ?? ""));
      return NextResponse.json({ card });
    }
    if (action === "advance") {
      return NextResponse.json(await advanceTrivia(user, String(body.roundId ?? "")));
    }
    if (action === "results") {
      const round = await getTriviaRoundForUser(user, String(body.roundId ?? ""));
      if (!round) return NextResponse.json({ error: "Round not found." }, { status: 404 });
      return NextResponse.json({ results: await resultsForRound(round) });
    }
    if (action === "report") {
      const report = await reportTriviaQuestion(user, {
        questionId: String(body.questionId ?? ""),
        roundId: typeof body.roundId === "string" ? body.roundId : null,
        reason: String(body.reason ?? ""),
        details: typeof body.details === "string" ? body.details : "",
      });
      return NextResponse.json({ report });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Something went wrong." },
      { status: 400 },
    );
  }
}

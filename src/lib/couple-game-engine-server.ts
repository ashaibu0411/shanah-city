import type { PublicMember } from "@/lib/auth-types";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { getUserById } from "@/lib/auth-server";
import { formatById, GAME_MOODS, publishedFormats, type GameMood } from "@/lib/couple-game-catalog";
import { libraryReport } from "@/lib/couple-content-library";
import { contentLookup, playablePool } from "@/lib/couple-content-server";
import {
  currentItem,
  deckSize,
  roundComplete,
  unseenContent,
  viewForPlayer,
  type EngineCardView,
  type GameSessionRecord,
} from "@/lib/couple-game-engine";
import { gamePush, type CoupleGameNotifyKind } from "@/lib/couple-notify-payload";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { createCoupleCalendarEventForUser } from "@/lib/couple-calendar-server";
import { getZonedDateParts } from "@/lib/denver-time";
import { useDatabase } from "@/lib/use-database";
import * as engineDb from "@/lib/stores/couple-game-engine-db";
import * as engineJson from "@/lib/stores/couple-game-engine-json";

const store = () => (useDatabase() ? engineDb : engineJson);

function notifyPartner(
  link: { id: string; userAId: string; userBId: string },
  actorId: string,
  kind: CoupleGameNotifyKind,
  session: GameSessionRecord,
) {
  const partnerId = partnerIdFromLink(link, actorId);
  if (!partnerId || partnerId === actorId) return;
  const push = gamePush(kind, session.id, `${session.cursor}:${session.status}:${session.publicPick ?? ""}`);
  void notifyLinkedPartner({
    partnerId,
    coupleLinkId: link.id,
    kind: `game-${kind}`,
    payload: { title: push.title, body: push.body, url: push.url },
    dedupeKey: push.dedupeKey,
  }).catch((error) => {
    console.error("[couples-notify] game", error instanceof Error ? error.message : "failed");
  });
}

async function requireSession(user: PublicMember, sessionId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const session = await store().getEngineSession(sessionId);
  if (!session || session.coupleLinkId !== link.id) throw new Error("That game is not in your marriage.");
  const partnerId = partnerIdFromLink(link, user.id);
  if (!partnerId) throw new Error("Spouse link is incomplete.");
  return { link, session, partnerId };
}

function weeklyFeatured(now = new Date()) {
  const formats = publishedFormats().filter((format) => format.category !== "intimacy");
  const parts = getZonedDateParts(now);
  const week = Math.floor(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / 86400000 / 7);
  return formats[week % formats.length] ?? formats[0];
}

async function playerView(user: PublicMember, session: GameSessionRecord, partnerId: string): Promise<EngineCardView | null> {
  const answers = await store().listEngineAnswers(session.id);
  const partner = await getUserById(partnerId);
  const ids = session.publicPick ? [...session.contentIds, session.publicPick] : session.contentIds;
  const lookup = await contentLookup(ids);
  return viewForPlayer({
    session,
    answers,
    userId: user.id,
    partnerId,
    partnerName: partner?.name ?? "Your spouse",
    lookup,
  });
}

export async function getCoupleGamesHome(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const [sessions, seen, favorites, mood] = await Promise.all([
    store().listEngineSessions(link.id),
    store().listSeenContent(link.id),
    store().listFavoriteFormats(link.id, user.id),
    store().getGameMood(link.id, user.id),
  ]);
  const formats = publishedFormats();
  const played = new Set(sessions.map((session) => session.formatId));
  const continueSession = sessions.find((session) => session.status === "active") ?? null;
  const invitations = sessions.filter((session) => session.status === "invited" && session.hostUserId !== user.id);
  const recent = [...sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const report = libraryReport();
  return {
    moods: GAME_MOODS,
    mood,
    library: { total: report.published, byCategory: report.byCategory, byStatus: report.byStatus },
    featured: weeklyFeatured(),
    formats: formats.map((format) => ({
      ...format,
      played: played.has(format.id),
      favorite: favorites.includes(format.id),
    })),
    favorites: formats.filter((format) => favorites.includes(format.id)),
    fresh: formats.filter((format) => !played.has(format.id)),
    continueSession: continueSession
      ? { id: continueSession.id, formatId: continueSession.formatId, title: formatById(continueSession.formatId)?.title ?? "Game" }
      : null,
    invitations: invitations.map((session) => ({
      id: session.id,
      formatId: session.formatId,
      title: formatById(session.formatId)?.title ?? "Game",
    })),
    recent: recent.map((session) => ({
      id: session.id,
      formatId: session.formatId,
      title: formatById(session.formatId)?.title ?? "Game",
      status: session.status,
    })),
    daily: {
      href: "/couples/marriage/daily",
      title: "Daily Love Challenge",
      prompt: "One practice for today. Nothing is lost if you skip it.",
    },
    seenCount: seen.length,
    recentlyPublished: report.published,
  };
}

export async function startCoupleGame(user: PublicMember, body: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  const format = formatById(String(body.formatId ?? ""));
  if (!format) throw new Error("Choose a game.");
  if (!format.live || format.category === "intimacy") {
    throw new Error("Intimacy Corner is not available yet.");
  }
  const seen = new Set(await store().listSeenContent(link.id));
  const replay = body.replay === true;
  const pool = unseenContent(format, seen, replay, await playablePool(format.id));
  if (pool.length === 0) {
    const alternatives = [];
    for (const candidate of publishedFormats()) {
      if (candidate.id === format.id || candidate.category === "intimacy" || !candidate.live) continue;
      const other = unseenContent(candidate, seen, false, await playablePool(candidate.id));
      if (other.length > 0) alternatives.push({ id: candidate.id, title: candidate.title });
      if (alternatives.length >= 3) break;
    }
    return { exhausted: true as const, formatId: format.id, alternatives, replayAvailable: true };
  }
  const count = Math.min(deckSize(format), pool.length);
  const contentIds = format.mechanic === "wheel" ? [] : pool.slice(0, count).map((item) => item.id);
  const invite = body.invite === true;
  const session = await store().createEngineSession({
    coupleLinkId: link.id,
    formatId: format.id,
    status: invite ? "invited" : "active",
    hostUserId: user.id,
    contentIds,
    cursor: 0,
    publicPick: undefined,
  });
  notifyPartner(link, user.id, invite ? "invite" : format.mechanic === "challenge" ? "challenge" : "invite", session);
  const partnerId = partnerIdFromLink(link, user.id);
  return {
    exhausted: false as const,
    session,
    view: partnerId ? await playerView(user, session, partnerId) : null,
  };
}

export async function respondToCoupleGame(user: PublicMember, sessionId: string, action: "accept" | "decline") {
  const { link, session } = await requireSession(user, sessionId);
  if (session.status !== "invited") throw new Error("That invitation is already settled.");
  if (session.hostUserId === user.id) throw new Error("Your partner answers the invitation.");
  const next = await store().updateEngineSession(session.id, { status: action === "accept" ? "active" : "declined" });
  if (action === "accept") notifyPartner(link, user.id, "challenge", next);
  return { session: next };
}

export async function openCoupleGame(user: PublicMember, sessionId: string) {
  const { session, partnerId } = await requireSession(user, sessionId);
  if (session.status === "declined") throw new Error("This invitation was declined.");
  const view = await playerView(user, session, partnerId);
  return { session, view, needsSpin: session.formatId !== "" && !view && formatById(session.formatId)?.mechanic === "wheel" };
}

export async function spinCoupleGame(user: PublicMember, sessionId: string) {
  const { link, session } = await requireSession(user, sessionId);
  const format = formatById(session.formatId);
  if (!format || format.mechanic !== "wheel") throw new Error("This game does not spin.");
  if (session.publicPick) {
    const partnerId = partnerIdFromLink(link, user.id)!;
    return { view: await playerView(user, session, partnerId) };
  }
  const seen = new Set(await store().listSeenContent(link.id));
  const available = await playablePool(format.id);
  const pool = unseenContent(format, seen, false, available);
  const pick = pool[0] ?? unseenContent(format, new Set(), true, available)[0];
  if (!pick) throw new Error("There is nothing on the wheel yet.");
  const next = await store().updateEngineSession(session.id, {
    publicPick: pick.id,
    contentIds: [pick.id],
    status: "active",
  });
  await store().markContentSeen({ coupleLinkId: link.id, contentId: pick.id, sessionId: session.id });
  notifyPartner(link, user.id, "round", next);
  const partnerId = partnerIdFromLink(link, user.id)!;
  return { view: await playerView(user, next, partnerId) };
}

export async function submitCoupleGameAnswer(user: PublicMember, sessionId: string, body: Record<string, unknown>) {
  const { link, session, partnerId } = await requireSession(user, sessionId);
  if (session.status === "invited") throw new Error("Accept the invitation before you play.");
  if (session.status === "declined" || session.status === "completed") throw new Error("This game is finished.");
  const format = formatById(session.formatId);
  const ids = session.publicPick ? [...session.contentIds, session.publicPick] : session.contentIds;
  const lookup = await contentLookup(ids);
  const item = currentItem(session, lookup);
  if (!format || !item) throw new Error("Spin or start the round first.");
  if (body.choiceId !== undefined && (format.mechanic === "choice-match" || format.mechanic === "vote")) {
    const choice = String(body.choiceId);
    const allowed =
      format.mechanic === "vote"
        ? [user.id, partnerId]
        : (item.choices ?? []).map((entry) => entry.id);
    if (!allowed.includes(choice)) throw new Error("Choose one of the options.");
  }
  const existing = (await store().listEngineAnswers(session.id)).find(
    (answer) => answer.userId === user.id && answer.contentId === item.id,
  );
  const squares = Array.isArray(body.squares) ? body.squares.map(String) : existing?.squares ?? [];
  const saved = await store().upsertEngineAnswer({
    sessionId: session.id,
    contentId: item.id,
    userId: user.id,
    text: body.text !== undefined ? String(body.text).slice(0, 2000) : existing?.text ?? "",
    choiceId: body.choiceId !== undefined ? String(body.choiceId) : existing?.choiceId,
    squares,
    revealConsent: body.reveal === true ? true : existing?.revealConsent ?? false,
  });
  const answers = await store().listEngineAnswers(session.id);
  const view = viewForPlayer({
    session,
    answers,
    userId: user.id,
    partnerId,
    partnerName: (await getUserById(partnerId))?.name ?? "Your spouse",
    lookup,
  });
  if (view && !view.partnerSubmitted && view.iSubmitted) {
    notifyPartner(link, user.id, format.mechanic === "challenge" ? "turn" : "round", session);
  }
  if (view && view.partnerSubmitted && view.iSubmitted && !view.revealed && (format.mechanic === "private-reveal" || format.mechanic === "blind-plan")) {
    notifyPartner(link, user.id, "reveal", session);
  }
  if (view && roundComplete(view)) {
    await store().markContentSeen({ coupleLinkId: link.id, contentId: item.id, sessionId: session.id });
  }
  return { answer: { id: saved.id }, view };
}

export async function advanceCoupleGame(user: PublicMember, sessionId: string) {
  const { link, session, partnerId } = await requireSession(user, sessionId);
  const view = await playerView(user, session, partnerId);
  if (!view || !roundComplete(view)) throw new Error("Finish this round together before moving on.");
  const lookup = await contentLookup(session.contentIds);
  const item = currentItem(session, lookup);
  if (item) await store().markContentSeen({ coupleLinkId: link.id, contentId: item.id, sessionId: session.id });
  if (session.cursor + 1 >= session.contentIds.length) {
    const next = await store().updateEngineSession(session.id, { status: "completed" });
    return { session: next, view: await playerView(user, next, partnerId) };
  }
  const next = await store().updateEngineSession(session.id, { cursor: session.cursor + 1, publicPick: undefined });
  notifyPartner(link, user.id, "turn", next);
  return { session: next, view: await playerView(user, next, partnerId) };
}

export async function favoriteCoupleGame(user: PublicMember, formatId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  if (!formatById(formatId)) throw new Error("Choose a game.");
  const favorites = await store().toggleFavoriteFormat({ coupleLinkId: link.id, userId: user.id, formatId });
  return { favorites };
}

export async function setCoupleGameMood(user: PublicMember, mood: string) {
  const link = await assertActiveCoupleWorkspace(user);
  if (!GAME_MOODS.some((entry) => entry.id === mood)) throw new Error("Choose a mood.");
  await store().setGameMood(link.id, user.id, mood as GameMood);
  return getCoupleGamesHome(user);
}

export async function saveCoupleGameToCalendar(user: PublicMember, sessionId: string, body: Record<string, unknown>) {
  if (body.confirm !== true) throw new Error("Confirm before adding this to your calendar.");
  const { session } = await requireSession(user, sessionId);
  const ids = session.publicPick ? [...session.contentIds, session.publicPick] : session.contentIds;
  const lookup = await contentLookup(ids);
  const item = lookup(session.publicPick ?? session.contentIds[session.cursor] ?? "");
  if (!item) throw new Error("There is no plan to save yet.");
  const dateKey = String(body.dateKey ?? getZonedDateParts().dateKey);
  await createCoupleCalendarEventForUser(user, {
    title: item.prompt.slice(0, 120),
    dateKey,
    time: String(body.time ?? "19:00"),
    category: "date-night",
    recurrence: "none",
    notes: formatById(session.formatId)?.title,
  });
  return { saved: true };
}

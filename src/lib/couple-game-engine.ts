import {
  contentById,
  contentForFormat,
  formatById,
  type GameContentItem,
  type GameFormat,
  type GameMechanic,
} from "@/lib/couple-game-catalog";

export type GameSessionStatus = "invited" | "active" | "completed" | "declined";

export type GameSessionRecord = {
  id: string;
  coupleLinkId: string;
  formatId: string;
  status: GameSessionStatus;
  hostUserId: string;
  contentIds: string[];
  cursor: number;
  publicPick?: string;
  createdAt: string;
  updatedAt: string;
};

export type GameAnswerRecord = {
  id: string;
  sessionId: string;
  contentId: string;
  userId: string;
  text: string;
  choiceId?: string;
  squares: string[];
  revealConsent: boolean;
  createdAt: string;
};

export type EngineCardView = {
  sessionId: string;
  formatId: string;
  title: string;
  mechanic: GameMechanic;
  status: GameSessionStatus;
  prompt: string;
  choices: { id: string; label: string }[];
  myText?: string;
  myChoiceId?: string;
  partnerText?: string;
  partnerChoiceId?: string;
  partnerSubmitted: boolean;
  iSubmitted: boolean;
  myReveal: boolean;
  partnerReveal: boolean;
  revealed: boolean;
  matched?: boolean;
  board: { id: string; label: string; mine: boolean; partner: boolean }[];
  cursor: number;
  total: number;
  hostUserId: string;
  canSaveToCalendar: boolean;
};

export function unseenContent(format: GameFormat, seen: Set<string>, replay: boolean) {
  const pool = contentForFormat(format.id).filter((item) => replay || !seen.has(item.id));
  return pool;
}

export function deckSize(format: GameFormat) {
  if (format.mechanic === "challenge") return 7;
  if (format.mechanic === "wheel" || format.mechanic === "blind-plan") return 1;
  if (format.mechanic === "board") return 1;
  return 1;
}

export function currentItem(session: GameSessionRecord): GameContentItem | null {
  if (session.publicPick) return contentById(session.publicPick);
  const id = session.contentIds[session.cursor];
  return id ? contentById(id) ?? null : null;
}

function submitted(answer: GameAnswerRecord | undefined, mechanic: GameMechanic) {
  if (!answer) return false;
  if (mechanic === "board") return answer.squares.length > 0;
  if (mechanic === "choice-match" || mechanic === "vote") return Boolean(answer.choiceId);
  if (mechanic === "challenge") return answer.revealConsent || answer.text === "done";
  return answer.text.trim().length > 0;
}

export function viewForPlayer(input: {
  session: GameSessionRecord;
  answers: GameAnswerRecord[];
  userId: string;
  partnerId: string;
  partnerName: string;
}): EngineCardView | null {
  const format = formatById(input.session.formatId);
  const item = currentItem(input.session);
  if (!format || !item) return null;
  const mine = input.answers.find((answer) => answer.userId === input.userId && answer.contentId === item.id);
  const theirs = input.answers.find((answer) => answer.userId === input.partnerId && answer.contentId === item.id);
  const iSubmitted = submitted(mine, format.mechanic);
  const partnerSubmitted = submitted(theirs, format.mechanic);
  const bothConsent = Boolean(mine?.revealConsent && theirs?.revealConsent);
  const revealed =
    format.mechanic === "wheel" ||
    format.mechanic === "board" ||
    format.mechanic === "challenge" ||
    (format.mechanic === "vote" && iSubmitted && partnerSubmitted) ||
    (format.mechanic === "choice-match" && iSubmitted && partnerSubmitted) ||
    (format.mechanic === "blind-plan" && bothConsent) ||
    (format.mechanic === "private-reveal" && bothConsent);

  const choices =
    format.mechanic === "vote"
      ? [
          { id: input.userId, label: "Me" },
          { id: input.partnerId, label: input.partnerName },
        ]
      : item.choices ?? [];

  const board = (item.squares ?? []).map((square) => ({
    id: square.id,
    label: square.label,
    mine: mine?.squares.includes(square.id) ?? false,
    partner: revealed ? theirs?.squares.includes(square.id) ?? false : false,
  }));

  return {
    sessionId: input.session.id,
    formatId: format.id,
    title: format.title,
    mechanic: format.mechanic,
    status: input.session.status,
    prompt: format.mechanic === "blind-plan" && input.userId !== input.session.hostUserId && !revealed
      ? "A surprise is waiting. You can accept it without seeing the plan."
      : item.prompt,
    choices,
    myText: mine?.text || undefined,
    myChoiceId: mine?.choiceId,
    partnerText: revealed ? theirs?.text || undefined : undefined,
    partnerChoiceId: revealed ? theirs?.choiceId : undefined,
    partnerSubmitted,
    iSubmitted,
    myReveal: Boolean(mine?.revealConsent),
    partnerReveal: Boolean(theirs?.revealConsent),
    revealed,
    matched:
      revealed && format.mechanic === "choice-match" && mine?.choiceId && theirs?.choiceId
        ? mine.choiceId === theirs.choiceId
        : undefined,
    board,
    cursor: input.session.cursor,
    total: Math.max(input.session.contentIds.length, 1),
    hostUserId: input.session.hostUserId,
    canSaveToCalendar: format.category === "date" || format.mechanic === "wheel" || format.mechanic === "challenge",
  };
}

export function roundComplete(view: EngineCardView) {
  if (view.mechanic === "wheel") return Boolean(view.prompt);
  if (view.mechanic === "board" || view.mechanic === "challenge") return view.iSubmitted && view.partnerSubmitted;
  return view.revealed;
}

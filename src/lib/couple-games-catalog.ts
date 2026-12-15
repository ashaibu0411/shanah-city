export type CoupleGameId =
  | "know-spouse"
  | "bible-trivia"
  | "conversation"
  | "this-or-that"
  | "weekly";

export type CoupleGameMeta = {
  id: CoupleGameId;
  emoji: string;
  title: string;
  subtitle: string;
};

export const COUPLE_GAME_CATALOG: CoupleGameMeta[] = [
  {
    id: "know-spouse",
    emoji: "💑",
    title: "How well do you know your spouse?",
    subtitle: "Quick questions about favorites and memories",
  },
  {
    id: "bible-trivia",
    emoji: "📖",
    title: "Marriage Bible Trivia",
    subtitle: "Authored Scripture questions with stable answers",
  },
  {
    id: "conversation",
    emoji: "💬",
    title: "Conversation cards",
    subtitle: "Meaningful prompts to go deeper",
  },
  {
    id: "this-or-that",
    emoji: "⚖️",
    title: "This or that",
    subtitle: "Playful choices — no wrong answers",
  },
  {
    id: "weekly",
    emoji: "🏆",
    title: "Challenge of the week",
    subtitle: "One fun assignment to try together",
  },
];

export const KNOW_SPOUSE_QUESTIONS = [
  "What is one way your spouse felt loved this week?",
  "What is their current favorite snack or drink?",
  "What is a memory from your first year together that still makes you smile?",
  "What is stressing them most right now — and how can you help?",
  "What is one dream they have mentioned lately?",
  "What song, show, or hobby have they been into recently?",
  "When do they feel most connected to you?",
  "What is one thing you appreciate about them today?",
  "What is their love language in action this month — words, time, gifts, acts, or touch?",
  "What is one goal they are working toward that you can cheer on?",
  "When did they last feel truly heard by you?",
  "What is their ideal way to rest after a hard day?",
  "What is a small surprise that would delight them this week?",
  "Who is someone they are praying for right now?",
  "What is a tradition from their childhood they still cherish?",
  "What is one thing they are proud of that you can celebrate out loud?",
  "What date idea have they mentioned (even jokingly) lately?",
  "What is one habit of yours that helps them feel safe?",
  "What is one habit of yours that you could adjust to love them better?",
  "What does “feeling pursued” look like for them — not just on date night?",
];

/** @deprecated Client bank retired — use /api/couples/trivia and couple-trivia bank. */
export const BIBLE_TRIVIA: never[] = [];

export const CONVERSATION_PROMPTS = [
  "What is one thing I did this week that made you feel cared for?",
  "If we had a free evening with no kids and no screens, what would you want to do?",
  "What is one area where you want us to grow spiritually this season?",
  "How can I pray for you more specifically this week?",
  "What is a tradition from your family you want to keep — or start — in our home?",
  "When did you last feel proud of us as a team?",
  "What is one small habit that would make our mornings or evenings smoother?",
  "What dream should we write down and plan for together?",
  "What is one boundary that would protect our peace this season?",
  "When did you feel closest to God together recently?",
  "What is one apology we still need to make to each other?",
  "What would make our home feel more like a refuge this week?",
  "What is one way we can serve someone else as a team?",
  "What fear are you carrying that I can pray over tonight?",
  "What is one thing we should stop doing that drains us?",
  "What is one thing we should start doing that would refresh us?",
  "How can we protect our Sabbath or rest day as a couple?",
  "What does forgiveness look like for the last disagreement we had?",
  "What money conversation do we keep postponing, and what is one gentle next step?",
  "How can we protect friendship in our marriage when the week is packed?",
  "What is one way we handled conflict better than we used to?",
  "Which shared memory do you want us to retell to our kids or friends this month?",
  "What would make you feel more pursued in ordinary Tuesdays, not only on dates?",
  "Where do you need more of my emotional presence and less of my advice?",
];

export const THIS_OR_THAT = [
  { a: "Breakfast date", b: "Late-night dessert run" },
  { a: "Road trip playlist you pick", b: "Road trip playlist they pick" },
  { a: "Board game night", b: "Movie marathon" },
  { a: "Try a new restaurant", b: "Cook something new at home" },
  { a: "Share highs and lows daily", b: "Weekly longer check-in" },
  { a: "Morning prayer together", b: "Evening prayer together" },
  { a: "Stay in for the night", b: "Dress up and go out" },
  { a: "Text love notes", b: "Leave handwritten notes" },
  { a: "Adventure day", b: "Cozy home day" },
  { a: "Plan the date together", b: "Surprise each other" },
  { a: "Talk it out right away", b: "Pause and pray first" },
  { a: "Beach vacation", b: "Mountain getaway" },
  { a: "Learn something new together", b: "Revisit a favorite place" },
  { a: "Talk finances with a plan", b: "Talk finances with prayer first" },
  { a: "Family movie night", b: "Adults-only quiet night after bedtime" },
  { a: "Serve on a team together", b: "Invite someone for a simple meal" },
  { a: "Write goals for the year", b: "Write gratitude for this month" },
];

export const WEEKLY_CHALLENGES = [
  "Write each other a short note and hide it where they'll find it before Sunday.",
  "Plan one phone-free hour together — walk, coffee, or couch time.",
  "Pray out loud for each other’s biggest stress this week.",
  "Recall your first date and share one detail the other might have forgotten.",
  "Do one chore your spouse usually handles — without being asked.",
  "Share three specific things you admire about your spouse — no repeats from last time.",
  "Put phones in another room for one meal and ask each other one deep question.",
  "Read one short Bible passage together and each share one takeaway.",
  "Plan a $0 date in the next 7 days and put it on the calendar now.",
  "Send your spouse a voice memo telling them why you’re grateful for them.",
  "Ask: “What can I carry for you this week?” — then follow through on one thing.",
  "Have a 20-minute money check-in: one win, one worry, one next step — no blame.",
  "Each share one way the other made home feel safer this month.",
  "Choose a conflict repair phrase you both agree to use next time tension rises.",
  "Plan one act of generosity as a couple before the week ends.",
];

export function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

export function shuffleDeck<T>(items: readonly T[]): T[] {
  const deck = [...items];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

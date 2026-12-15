import type { GameFormat, GameMechanic } from "@/lib/couple-game-catalog";

export type GamePlayMode = "linked" | "together" | "invite";

export type FormatVisualTheme = {
  accent: string;
  soft: string;
  label: string;
};

export type FormatPlayMeta = {
  instructions: string[];
  togetherHint: string;
  conversationStarter: string;
  completionEncouragement: string;
  /** Pastoral display title when it differs from the catalog short title. */
  displayTitle?: string;
};

const THEMES: Record<GameMechanic, FormatVisualTheme> = {
  "private-reveal": {
    accent: "var(--couples-midnight)",
    soft: "color-mix(in srgb, var(--couples-blush) 14%, white)",
    label: "Private answers",
  },
  "choice-match": {
    accent: "var(--couples-blush)",
    soft: "color-mix(in srgb, var(--couples-gold-light) 55%, white)",
    label: "Compare choices",
  },
  vote: {
    accent: "var(--couples-mocha)",
    soft: "color-mix(in srgb, var(--couples-gold-light) 40%, white)",
    label: "Vote together",
  },
  wheel: {
    accent: "var(--couples-midnight)",
    soft: "color-mix(in srgb, var(--couples-blush) 10%, #fff8f4)",
    label: "Shared spin",
  },
  board: {
    accent: "var(--couples-mocha)",
    soft: "color-mix(in srgb, var(--couples-gold-light) 50%, white)",
    label: "Shared board",
  },
  challenge: {
    accent: "var(--couples-midnight)",
    soft: "color-mix(in srgb, var(--couples-blush) 12%, white)",
    label: "Daily practice",
  },
  "blind-plan": {
    accent: "var(--couples-blush)",
    soft: "color-mix(in srgb, var(--couples-midnight) 6%, white)",
    label: "Surprise plan",
  },
};

const META: Record<string, FormatPlayMeta> = {
  "know-me": {
    displayTitle: "How Well Do You Know Your Spouse?",
    instructions: [
      "Each of you answers privately about the other.",
      "Nothing is shown until you both agree to reveal.",
      "Talk about what surprised you — there is no score.",
    ],
    togetherHint: "Pass the phone so each spouse answers while signed in, or play on both phones.",
    conversationStarter: "What did you learn that you want to remember this week?",
    completionEncouragement: "Knowing each other more deeply is a gift. Keep asking with kindness.",
  },
  "match-me": {
    displayTitle: "Match Your Answers",
    instructions: [
      "Choose without peeking at your spouse’s pick.",
      "When both have chosen, you will see whether you matched.",
      "Matching is fun — different answers are conversation fuel, not failure.",
    ],
    togetherHint: "Ideal on two phones, or take turns on one device while signed in.",
    conversationStarter: "If you chose differently, what would help you meet in the middle?",
    completionEncouragement: "You practiced listening for each other’s preferences. That builds trust.",
  },
  "most-likely": {
    instructions: [
      "Vote at the same time for who is most likely.",
      "Reveal happens when both votes are in.",
      "Laugh kindly — this is play, not a verdict.",
    ],
    togetherHint: "Best on two phones so votes stay simultaneous.",
    conversationStarter: "What story from this week fits that vote?",
    completionEncouragement: "Humor shared safely keeps marriage light and close.",
  },
  rather: {
    instructions: [
      "Pick the option that fits you right now.",
      "You do not have to match.",
      "Share why after both choices appear.",
    ],
    togetherHint: "Play on two phones or pass the phone between signed-in sessions.",
    conversationStarter: "What made your choice feel right today?",
    completionEncouragement: "Naming preferences out loud makes room for each other.",
  },
  "truth-dare": {
    instructions: [
      "Answer the truth or accept the dare in private first.",
      "Reveal only when you both agree.",
      "Keep dares respectful and marriage-building.",
    ],
    togetherHint: "Write privately, then reveal face to face.",
    conversationStarter: "What felt vulnerable to share — and what felt safe?",
    completionEncouragement: "Courage and kindness together deepen intimacy without pressure.",
  },
  wheel: {
    instructions: [
      "One spin. Both phones show the same result.",
      "Do the prompt together, then mark next when you are ready.",
      "You can favorite this game for another night.",
    ],
    togetherHint: "Spin once, then enjoy the prompt side by side.",
    conversationStarter: "Which part of that prompt do you want to try again?",
    completionEncouragement: "A shared moment of play is worth celebrating.",
  },
  "date-roulette": {
    instructions: [
      "Spin a date idea you can actually do.",
      "Decide together whether to put it on the calendar.",
      "Nothing is scheduled until you confirm.",
    ],
    togetherHint: "Spin together, then confirm only if you both want the plan.",
    conversationStarter: "What would make this date feel restful for both of you?",
    completionEncouragement: "Planning time together is an act of care.",
  },
  firsts: {
    instructions: [
      "Write your memory privately.",
      "Reveal only when you both agree.",
      "Honor each other’s version of the story.",
    ],
    togetherHint: "Write first, then share face to face.",
    conversationStarter: "What do you want to recreate from that first in a small way?",
    completionEncouragement: "Remembering beginnings can renew the present.",
  },
  finish: {
    instructions: [
      "Complete the sentence in your own words.",
      "Reveal together when you are both ready.",
      "Listen without fixing unless they ask.",
    ],
    togetherHint: "Private writing first keeps answers honest.",
    conversationStarter: "What sentence ending do you want to protect this month?",
    completionEncouragement: "Finishing each other’s sentences with care is a marriage skill.",
  },
  appreciation: {
    displayTitle: "Appreciation Challenge",
    instructions: [
      "Write specific appreciation — names, moments, details.",
      "It stays hidden until you both open it.",
      "Receive the words without diminishing them.",
    ],
    togetherHint: "Write quietly, then reveal and thank each other.",
    conversationStarter: "What appreciation do you want to practice again this week?",
    completionEncouragement: "Gratitude spoken out loud strengthens love.",
  },
  "love-language": {
    displayTitle: "Love Language Discovery",
    instructions: [
      "Choose the care that fits this season — not a lifelong label.",
      "Compare after both have chosen.",
      "Use the result as a practice, not a diagnosis.",
    ],
    togetherHint: "Choose privately, then plan one small act of care.",
    conversationStarter: "Which choice can you try for each other in the next seven days?",
    completionEncouragement: "Learning how care lands is lifelong, patient work.",
  },
  dream: {
    instructions: [
      "Mark hopes either of you want on the board.",
      "Nothing is scored.",
      "Pick one hope you are willing to plan later.",
    ],
    togetherHint: "Sit together and tap hopes you both recognize.",
    conversationStarter: "Which hope deserves one concrete next step?",
    completionEncouragement: "Shared dreams keep a marriage looking forward together.",
  },
  bingo: {
    displayTitle: "Couples Bingo",
    instructions: [
      "Mark what is already true — leave the rest for another week.",
      "There is no winning score.",
      "Celebrate what you have already practiced.",
    ],
    togetherHint: "Mark the board together on one phone or both.",
    conversationStarter: "Which unmarked square would feel joyful to try next?",
    completionEncouragement: "Noticing what you already do well builds confidence.",
  },
  faith: {
    instructions: [
      "Answer from the heart about faith and marriage.",
      "Reveal only when you both agree.",
      "Pray briefly if that feels natural — no pressure.",
    ],
    togetherHint: "Write privately, then pray or talk face to face.",
    conversationStarter: "Where do you want God’s help most this week?",
    completionEncouragement: "Seeking God together is a quiet strength.",
  },
  heart: {
    displayTitle: "Heart-to-Heart",
    instructions: [
      "This is a slower, deeper question.",
      "Answers stay private until you both agree.",
      "Respond with curiosity, not defense.",
    ],
    togetherHint: "Create an undistracted window before revealing.",
    conversationStarter: "What felt hard to say — and what made it safer?",
    completionEncouragement: "Honest hearts, gently held, grow closer.",
  },
  "mystery-date": {
    instructions: [
      "One spouse writes the plan; the other accepts before seeing details.",
      "Reveal only when you both agree.",
      "Keep the surprise kind and realistic.",
    ],
    togetherHint: "Planner writes first; the other accepts, then you reveal together.",
    conversationStarter: "What made the surprise feel thoughtful?",
    completionEncouragement: "Trusting each other with joy builds adventure into ordinary weeks.",
  },
  adventure: {
    instructions: [
      "Check off outings only after you have done them.",
      "Add progress anytime — nothing expires.",
      "No ranking against other couples.",
    ],
    togetherHint: "Update the board after you get home.",
    conversationStarter: "Which adventure feels doable this month?",
    completionEncouragement: "Small shared adventures keep friendship alive.",
  },
  "this-or-that": {
    instructions: [
      "Tap the option that fits you.",
      "Compare after both choose.",
      "Different tastes are welcome.",
    ],
    togetherHint: "Quick rounds work well on two phones.",
    conversationStarter: "What does your spouse’s pick tell you about this season?",
    completionEncouragement: "Playful preference talk keeps communication warm.",
  },
  "seven-days": {
    displayTitle: "Seven-Day Marriage Challenge",
    instructions: [
      "One small practice a day — mark it when you both have done it.",
      "Progress stays if you close the app.",
      "Missed days are not failures; pick up when you can.",
    ],
    togetherHint: "Check in each evening and mark the day together.",
    conversationStarter: "Which day’s practice do you want to keep as a habit?",
    completionEncouragement: "Seven small fidelities can reshape a week of love.",
  },
};

export function themeForMechanic(mechanic: GameMechanic): FormatVisualTheme {
  return THEMES[mechanic];
}

export function playMetaForFormat(format: GameFormat | null | undefined): FormatPlayMeta {
  if (!format) {
    return {
      instructions: ["Follow the prompts together.", "Answers stay private until you both agree where required."],
      togetherHint: "Play on linked phones or pass the device between signed-in sessions.",
      conversationStarter: "What do you want to carry from this game into the week?",
      completionEncouragement: "Thank you for investing in your marriage tonight.",
    };
  }
  return (
    META[format.id] ?? {
      instructions: [format.summary, "Answers stay between the two of you."],
      togetherHint: "Use both phones or take turns while signed in.",
      conversationStarter: "What stood out for you?",
      completionEncouragement: "Every honest conversation is a step toward closeness.",
      displayTitle: format.title,
    }
  );
}

export function displayTitleForFormat(format: GameFormat | null | undefined) {
  if (!format) return "Couples game";
  return playMetaForFormat(format).displayTitle ?? format.title;
}

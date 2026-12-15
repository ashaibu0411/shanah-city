export const GAME_MOODS = [
  { id: "fun", label: "Fun and laughter" },
  { id: "know", label: "Know your partner" },
  { id: "deep", label: "Deep conversations" },
  { id: "romance", label: "Romance and affection" },
  { id: "faith", label: "Faith and marriage" },
  { id: "challenge", label: "A shared challenge" },
  { id: "date", label: "Date night" },
] as const;

export type GameMood = (typeof GAME_MOODS)[number]["id"];

export type GameMechanic =
  | "private-reveal"
  | "choice-match"
  | "vote"
  | "wheel"
  | "board"
  | "challenge"
  | "blind-plan";

export type GameFormat = {
  id: string;
  title: string;
  summary: string;
  mechanic: GameMechanic;
  category: GameMood | "intimacy";
  live: boolean;
  featured?: boolean;
};

export type GameChoice = { id: string; label: string };

export type GameContentItem = {
  id: string;
  formatId: string;
  category: GameFormat["category"];
  prompt: string;
  choices?: GameChoice[];
  squares?: GameChoice[];
};

export const GAME_FORMATS: GameFormat[] = [
  { id: "know-me", title: "How Well Do You Know Your Spouse?", summary: "Write what you think, then reveal together.", mechanic: "private-reveal", category: "know", live: true, featured: true },
  { id: "match-me", title: "Match Your Answers", summary: "Pick without comparing notes, then see if you match.", mechanic: "choice-match", category: "know", live: true },
  { id: "most-likely", title: "Most Likely To", summary: "Vote at the same time, then show both choices.", mechanic: "vote", category: "fun", live: true },
  { id: "rather", title: "Would You Rather", summary: "Each of you picks one. Matching is optional.", mechanic: "choice-match", category: "fun", live: true },
  { id: "truth-dare", title: "Truth or Dare", summary: "A private answer, shown only if you both agree.", mechanic: "private-reveal", category: "fun", live: true },
  { id: "wheel", title: "Spin the Wheel", summary: "One spin, the same result on both phones.", mechanic: "wheel", category: "fun", live: true },
  { id: "date-roulette", title: "Date Night Roulette", summary: "Spin a plan, then decide together whether to calendar it.", mechanic: "wheel", category: "date", live: true },
  { id: "firsts", title: "Our Firsts", summary: "Each of you remembers. Reveal only when you both say yes.", mechanic: "private-reveal", category: "romance", live: true },
  { id: "finish", title: "Finish My Sentence", summary: "Complete the line in private, then compare.", mechanic: "private-reveal", category: "deep", live: true },
  { id: "appreciation", title: "Appreciation Challenge", summary: "Write something kind. It stays hidden until you both open it.", mechanic: "private-reveal", category: "romance", live: true },
  { id: "love-language", title: "Love Language Discovery", summary: "Choose how care shows up this week — not a diagnosis.", mechanic: "choice-match", category: "romance", live: true },
  { id: "dream", title: "Dream Together", summary: "A shared board. Either of you can add a hope.", mechanic: "board", category: "deep", live: true },
  { id: "bingo", title: "Couples Bingo", summary: "Mark what you have already done. No score.", mechanic: "board", category: "romance", live: true },
  { id: "faith", title: "Faith Together", summary: "A short question to pray or talk through.", mechanic: "private-reveal", category: "faith", live: true },
  { id: "heart", title: "Heart-to-Heart", summary: "A slower question. Answers stay private until you both agree.", mechanic: "private-reveal", category: "deep", live: true },
  { id: "intimacy-cards", title: "Intimacy Conversation Cards", summary: "Not available until both of you opt in and the section is reviewed.", mechanic: "private-reveal", category: "intimacy", live: false },
  { id: "mystery-date", title: "Mystery Date", summary: "One of you plans. The other accepts before hearing the details.", mechanic: "blind-plan", category: "date", live: true },
  { id: "adventure", title: "Couples Adventure", summary: "A shared list of small outings you can check off together.", mechanic: "board", category: "challenge", live: true },
  { id: "this-or-that", title: "This or That", summary: "Two choices. You each tap one.", mechanic: "choice-match", category: "fun", live: true },
  { id: "seven-days", title: "Seven-Day Marriage Challenge", summary: "One small practice a day. Progress stays when you close the app.", mechanic: "challenge", category: "challenge", live: true },
];

const choice = (left: string, right: string): GameChoice[] => [
  { id: "a", label: left },
  { id: "b", label: right },
];

export const GAME_CONTENT: GameContentItem[] = [
  { id: "know-01", formatId: "know-me", category: "know", prompt: "What did your partner wear the last time you went out together?" },
  { id: "know-02", formatId: "know-me", category: "know", prompt: "Name the snack they reach for when the evening has been long." },
  { id: "know-03", formatId: "know-me", category: "know", prompt: "Which room in your home do they say feels most like rest?" },
  { id: "match-01", formatId: "match-me", category: "know", prompt: "Where would they rather spend a free Saturday morning?", choices: choice("A quiet kitchen and coffee", "A walk before the day starts") },
  { id: "match-02", formatId: "match-me", category: "know", prompt: "What kind of gift lands best right now?", choices: choice("Time with the phones away", "A practical help they did not ask for") },
  { id: "match-03", formatId: "match-me", category: "know", prompt: "How do they like to end a hard day?", choices: choice("Talk it through", "Sit together without fixing it") },
  { id: "likely-01", formatId: "most-likely", category: "fun", prompt: "Who is most likely to start the dishes and then get lost in a story?" },
  { id: "likely-02", formatId: "most-likely", category: "fun", prompt: "Who is most likely to suggest one more song before leaving the car?" },
  { id: "likely-03", formatId: "most-likely", category: "fun", prompt: "Who is most likely to remember a birthday the other person forgot?" },
  { id: "rather-01", formatId: "rather", category: "fun", prompt: "Would you rather cook a new recipe or revisit the meal from your first year together?", choices: choice("New recipe", "The old meal") },
  { id: "rather-02", formatId: "rather", category: "fun", prompt: "Would you rather have a sunrise errand together or a late dessert at home?", choices: choice("Sunrise errand", "Late dessert") },
  { id: "rather-03", formatId: "rather", category: "fun", prompt: "Would you rather plan the next trip or leave one day completely unscheduled?", choices: choice("Plan the trip", "Leave a day open") },
  { id: "truth-01", formatId: "truth-dare", category: "fun", prompt: "Truth: what is a small habit of mine you find oddly comforting?" },
  { id: "truth-02", formatId: "truth-dare", category: "fun", prompt: "Dare: send the other person a voice note naming one thing you are glad they did this week. Write the words here first." },
  { id: "truth-03", formatId: "truth-dare", category: "fun", prompt: "Truth: what song would you put on if we had ten minutes and nowhere to be?" },
  { id: "wheel-01", formatId: "wheel", category: "fun", prompt: "Trade compliments for two minutes. No repeating last week's list." },
  { id: "wheel-02", formatId: "wheel", category: "fun", prompt: "Put on a song you both know and dance in the kitchen, even if it is only one verse." },
  { id: "wheel-03", formatId: "wheel", category: "fun", prompt: "Tell the story of a time you laughed so hard you had to stop talking." },
  { id: "date-01", formatId: "date-roulette", category: "date", prompt: "Walk somewhere you can get a warm drink and leave the phones in a pocket." },
  { id: "date-02", formatId: "date-roulette", category: "date", prompt: "Recreate the cheapest date you remember and change one detail." },
  { id: "date-03", formatId: "date-roulette", category: "date", prompt: "Stay in, set the table, and let one of you choose the music." },
  { id: "first-01", formatId: "firsts", category: "romance", prompt: "What do you remember about the first time you prayed together, even briefly?" },
  { id: "first-02", formatId: "firsts", category: "romance", prompt: "What was the first ordinary Tuesday that felt like you were a team?" },
  { id: "first-03", formatId: "firsts", category: "romance", prompt: "What gift or gesture from the beginning do you still think about?" },
  { id: "finish-01", formatId: "finish", category: "deep", prompt: "Finish this: I feel close to you when..." },
  { id: "finish-02", formatId: "finish", category: "deep", prompt: "Finish this: A hope I have not said out loud is..." },
  { id: "finish-03", formatId: "finish", category: "deep", prompt: "Finish this: I want our home to feel like..." },
  { id: "thanks-01", formatId: "appreciation", category: "romance", prompt: "Write one specific thing they did this week that made you feel looked after." },
  { id: "thanks-02", formatId: "appreciation", category: "romance", prompt: "Name a strength of theirs that you want their friends to know about." },
  { id: "thanks-03", formatId: "appreciation", category: "romance", prompt: "Thank them for a way they have grown since you first met." },
  { id: "lang-01", formatId: "love-language", category: "romance", prompt: "Which care would help most in the next seven days?", choices: choice("Unhurried time", "Clear, kind words") },
  { id: "lang-02", formatId: "love-language", category: "romance", prompt: "What should we practice on purpose this week?", choices: choice("A practical help", "A small affectionate gesture") },
  { id: "lang-03", formatId: "love-language", category: "romance", prompt: "When you are tired, what reaches you first?", choices: choice("Someone handling a task", "Someone sitting with you") },
  {
    id: "dream-01",
    formatId: "dream",
    category: "deep",
    prompt: "Add a hope to the board. Either of you can mark one you are willing to plan.",
    squares: [
      { id: "trip", label: "A trip we can actually save for" },
      { id: "table", label: "A weekly meal with no agenda" },
      { id: "skill", label: "Learn one skill side by side" },
      { id: "home", label: "Change one corner of the house" },
      { id: "serve", label: "Serve someone together this season" },
      { id: "rest", label: "A shared rest day with no errands" },
      { id: "faith", label: "A faith rhythm we want to try" },
      { id: "family", label: "A family tradition to start or restore" },
    ],
  },
  {
    id: "bingo-01",
    formatId: "bingo",
    category: "romance",
    prompt: "Mark what is already true. Leave the rest for another week. Nothing is scored.",
    squares: [
      { id: "note", label: "Wrote a note" },
      { id: "walk", label: "Took a walk" },
      { id: "pray", label: "Prayed out loud" },
      { id: "laugh", label: "Laughed about an old story" },
      { id: "help", label: "Took a task off their list" },
      { id: "listen", label: "Listened without fixing" },
      { id: "tea", label: "Brought them something warm" },
      { id: "phone", label: "Put the phone away for a meal" },
      { id: "bless", label: "Spoke a blessing over them" },
    ],
  },
  { id: "faith-01", formatId: "faith", category: "faith", prompt: "Where did you notice God's kindness in our week, even if it was small?" },
  { id: "faith-02", formatId: "faith", category: "faith", prompt: "What is one burden you want us to pray about by name tonight?" },
  { id: "faith-03", formatId: "faith", category: "faith", prompt: "Which Scripture has been staying with you, and why?" },
  { id: "heart-01", formatId: "heart", category: "deep", prompt: "What is something you need from me that is hard to ask for?" },
  { id: "heart-02", formatId: "heart", category: "deep", prompt: "When we disagree, what helps you feel safe enough to stay in the conversation?" },
  { id: "heart-03", formatId: "heart", category: "deep", prompt: "What are you carrying that I might be underestimating?" },
  { id: "mystery-01", formatId: "mystery-date", category: "date", prompt: "Write the plan. Your partner will only see that a surprise is waiting until you both agree to open it." },
  {
    id: "adv-01",
    formatId: "adventure",
    category: "challenge",
    prompt: "Check off an outing when you have actually done it.",
    squares: [
      { id: "new", label: "Go somewhere neither of you has been in this city" },
      { id: "photo", label: "Take one photo you both like" },
      { id: "food", label: "Share a plate you have never ordered" },
      { id: "early", label: "Leave the house earlier than usual, on purpose" },
      { id: "thanks", label: "Thank someone who served you while you were out" },
      { id: "sunset", label: "Watch a sunset or sunrise without rushing" },
      { id: "market", label: "Wander a market or thrift aisle with no list" },
      { id: "serve-out", label: "Do one errand of kindness for someone else" },
    ],
  },
  { id: "tot-01", formatId: "this-or-that", category: "fun", prompt: "Morning light or evening lamps?", choices: choice("Morning light", "Evening lamps") },
  { id: "tot-02", formatId: "this-or-that", category: "fun", prompt: "Handwritten note or voice memo?", choices: choice("Handwritten note", "Voice memo") },
  { id: "tot-03", formatId: "this-or-that", category: "fun", prompt: "Window seat or aisle, if we travel?", choices: choice("Window", "Aisle") },
  { id: "day-01", formatId: "seven-days", category: "challenge", prompt: "Day one: leave a short note where they will find it before noon." },
  { id: "day-02", formatId: "seven-days", category: "challenge", prompt: "Day two: ask what you can carry for them, then do one of those things." },
  { id: "day-03", formatId: "seven-days", category: "challenge", prompt: "Day three: pray for them by name, out loud, even if it is one sentence." },
  { id: "day-04", formatId: "seven-days", category: "challenge", prompt: "Day four: take a ten-minute walk or sit together with phones in another room." },
  { id: "day-05", formatId: "seven-days", category: "challenge", prompt: "Day five: tell them a memory from this year that you do not want to forget." },
  { id: "day-06", formatId: "seven-days", category: "challenge", prompt: "Day six: handle one household task they usually do." },
  { id: "day-07", formatId: "seven-days", category: "challenge", prompt: "Day seven: name one hope for the next month and put one step on the calendar if you both want to." },
  { id: "know-04", formatId: "know-me", category: "know", prompt: "What chore or responsibility would they quietly love help with this week?" },
  { id: "know-05", formatId: "know-me", category: "know", prompt: "Which friend or family member has been on their heart lately?" },
  { id: "know-06", formatId: "know-me", category: "know", prompt: "What time of day do they usually feel most available for a real conversation?" },
  { id: "match-04", formatId: "match-me", category: "know", prompt: "What would make Sunday afternoon feel restorative for both of you?", choices: choice("A nap and quiet house", "A short outing then home early") },
  { id: "match-05", formatId: "match-me", category: "know", prompt: "When money feels tight, what helps most first?", choices: choice("A calm plan together", "A word of reassurance before the spreadsheet") },
  { id: "likely-04", formatId: "most-likely", category: "fun", prompt: "Who is most likely to remember a funny line from a sermon midweek?" },
  { id: "likely-05", formatId: "most-likely", category: "fun", prompt: "Who is most likely to suggest praying before a hard conversation?" },
  { id: "rather-04", formatId: "rather", category: "fun", prompt: "Would you rather talk through a budget goal tonight or schedule a money date this weekend?", choices: choice("Talk tonight", "Schedule the weekend") },
  { id: "rather-05", formatId: "rather", category: "fun", prompt: "Would you rather apologize first or ask clarifying questions first after a sharp moment?", choices: choice("Apologize first", "Clarify first") },
  { id: "truth-04", formatId: "truth-dare", category: "fun", prompt: "Truth: what is one way I can make conflict feel safer for you?" },
  { id: "truth-05", formatId: "truth-dare", category: "fun", prompt: "Dare: name three ordinary strengths you see in them that are not about appearance." },
  { id: "wheel-04", formatId: "wheel", category: "fun", prompt: "Swap phones for two minutes and each send one encouraging text to the other’s close friend or sibling (with permission)." },
  { id: "wheel-05", formatId: "wheel", category: "fun", prompt: "Each share one parenting or household win from this month, even a small one." },
  { id: "date-04", formatId: "date-roulette", category: "date", prompt: "Pack a simple picnic for a park bench — no screens until you both finish eating." },
  { id: "date-05", formatId: "date-roulette", category: "date", prompt: "Visit a bookstore or library, each pick one title that reminds you of the other, then swap." },
  { id: "first-04", formatId: "firsts", category: "romance", prompt: "What is the first time you felt proud of how you handled conflict as a team?" },
  { id: "first-05", formatId: "firsts", category: "romance", prompt: "What first holiday or ordinary season made your home feel like yours?" },
  { id: "finish-04", formatId: "finish", category: "deep", prompt: "Finish this: When we talk about money, I hope we..." },
  { id: "finish-05", formatId: "finish", category: "deep", prompt: "Finish this: A friendship habit I want us to protect is..." },
  { id: "thanks-04", formatId: "appreciation", category: "romance", prompt: "Thank them for a way they supported your faith or character this month." },
  { id: "thanks-05", formatId: "appreciation", category: "romance", prompt: "Name one quiet way they show up for your family that guests might miss." },
  { id: "lang-04", formatId: "love-language", category: "romance", prompt: "Which gesture would help after a tense parenting moment?", choices: choice("A hug and no lecture", "A short plan spoken kindly") },
  { id: "lang-05", formatId: "love-language", category: "romance", prompt: "What should we prioritize on the next free evening?", choices: choice("Undivided conversation", "Shared playfulness") },
  { id: "faith-04", formatId: "faith", category: "faith", prompt: "How can we invite God into a decision we have been delaying?" },
  { id: "faith-05", formatId: "faith", category: "faith", prompt: "Who outside our marriage should we bless or pray for together this week?" },
  { id: "heart-04", formatId: "heart", category: "deep", prompt: "What does healthy repair look like for you after we miss each other emotionally?" },
  { id: "heart-05", formatId: "heart", category: "deep", prompt: "What future plan feels exciting to you, and what part still feels scary?" },
  { id: "tot-04", formatId: "this-or-that", category: "fun", prompt: "Budget date with coffee or budget date with a whiteboard?", choices: choice("Coffee", "Whiteboard") },
  { id: "tot-05", formatId: "this-or-that", category: "fun", prompt: "Serve together at church or host someone for a simple meal at home?", choices: choice("Serve at church", "Host at home") },
];

export function publishedFormats() {
  return GAME_FORMATS.filter((format) => format.live);
}

export function formatById(id: string) {
  return GAME_FORMATS.find((format) => format.id === id) ?? null;
}

export function contentById(id: string) {
  return GAME_CONTENT.find((item) => item.id === id) ?? null;
}

export function contentForFormat(formatId: string) {
  return GAME_CONTENT.filter((item) => item.formatId === formatId);
}

export function libraryCounts() {
  const counts: Record<string, number> = {};
  for (const item of GAME_CONTENT) {
    counts[item.category] = (counts[item.category] ?? 0) + 1;
  }
  return { total: GAME_CONTENT.length, byCategory: counts };
}

export function assertUniqueLibrary() {
  const prompts = new Set<string>();
  const ids = new Set<string>();
  for (const item of GAME_CONTENT) {
    if (ids.has(item.id)) throw new Error(`Duplicate content id ${item.id}`);
    ids.add(item.id);
    const key = item.prompt.trim().toLowerCase();
    if (prompts.has(key)) throw new Error(`Duplicate prompt ${item.id}`);
    prompts.add(key);
    if (!formatById(item.formatId)) throw new Error(`Missing format ${item.formatId}`);
  }
}

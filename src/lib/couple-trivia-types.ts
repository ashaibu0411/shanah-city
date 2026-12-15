export const TRIVIA_CATEGORIES = [
  "biblical-couples",
  "covenant",
  "love",
  "communication",
  "forgiveness",
  "faith-prayer",
  "family",
  "wisdom",
  "faithfulness",
  "unity",
] as const;

export type TriviaCategory = (typeof TRIVIA_CATEGORIES)[number];

export const TRIVIA_DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type TriviaDifficulty = (typeof TRIVIA_DIFFICULTIES)[number];

export const TRIVIA_STATUSES = ["draft", "review", "published", "archived"] as const;
export type TriviaStatus = (typeof TRIVIA_STATUSES)[number];

export const TRIVIA_ROUND_SIZES = [5, 10, 20, 30] as const;
export type TriviaRoundSize = (typeof TRIVIA_ROUND_SIZES)[number];

export type TriviaChoice = { id: string; label: string };

export type TriviaQuestionSeed = {
  id: string;
  category: TriviaCategory;
  difficulty: TriviaDifficulty;
  question: string;
  choices: TriviaChoice[];
  correctChoiceId: string;
  scriptureRef: string;
  translation?: string;
  explanation: string;
  takeaway: string;
  /** Seeded status. Defaults to review so pastors can approve before publish. */
  status?: TriviaStatus;
};

export type TriviaQuestionRecord = {
  id: string;
  category: TriviaCategory;
  difficulty: TriviaDifficulty;
  question: string;
  choices: TriviaChoice[];
  correctChoiceId: string;
  scriptureRef: string;
  translation: string;
  explanation: string;
  takeaway: string;
  status: TriviaStatus;
  revision: number;
  createdAt: string;
  updatedAt: string;
};

export type TriviaRoundMode = "alone" | "together" | "challenge";

export type TriviaRoundRecord = {
  id: string;
  coupleLinkId: string;
  hostUserId: string;
  partnerUserId: string | null;
  mode: TriviaRoundMode;
  size: number;
  difficulty: TriviaDifficulty | null;
  category: TriviaCategory | null;
  questionIds: string[];
  /** Stable per-round answer order. */
  choiceOrder: Record<string, string[]>;
  answers: Record<string, string>;
  cursor: number;
  score: number;
  status: "active" | "completed" | "abandoned";
  createdAt: string;
  updatedAt: string;
};

/** Client payload before an answer is submitted — never includes the correct id. */
export type TriviaPlayCard = {
  roundId: string;
  questionId: string;
  index: number;
  total: number;
  score: number;
  category: TriviaCategory;
  difficulty: TriviaDifficulty;
  question: string;
  choices: TriviaChoice[];
  answered: boolean;
  selectedChoiceId?: string;
  correctChoiceId?: string;
  wasCorrect?: boolean;
  scriptureRef?: string;
  translation?: string;
  explanation?: string;
  takeaway?: string;
};

export type TriviaRoundResults = {
  roundId: string;
  score: number;
  total: number;
  incorrect: Array<{
    questionId: string;
    question: string;
    selectedLabel: string;
    correctLabel: string;
    scriptureRef: string;
    explanation: string;
    takeaway: string;
  }>;
};

export const TRIVIA_REPORT_REASONS = [
  "biblical-inaccuracy",
  "ambiguous-answer",
  "repeated-question",
  "spelling-error",
  "other",
] as const;

export type TriviaReportReason = (typeof TRIVIA_REPORT_REASONS)[number];

export type TriviaReportRecord = {
  id: string;
  questionId: string;
  roundId: string | null;
  reporterUserId: string;
  coupleLinkId: string | null;
  reason: TriviaReportReason | string;
  details: string;
  status: "open" | "resolved" | "dismissed";
  resolutionNote: string;
  resolvedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TriviaRevisionRecord = {
  id: string;
  questionId: string;
  revision: number;
  snapshot: TriviaQuestionRecord;
  editedBy: string | null;
  createdAt: string;
};

export const TRIVIA_REPORT_REASON_LABELS: Record<TriviaReportReason, string> = {
  "biblical-inaccuracy": "Biblical inaccuracy",
  "ambiguous-answer": "Ambiguous answer",
  "repeated-question": "Repeated question",
  "spelling-error": "Spelling or grammar",
  other: "Other",
};

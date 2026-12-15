export const GROWING_SERIES_ID = "becoming-one-31" as const;

export const GROWING_SERIES_TITLE = "Becoming One — 31 Days of Building a God-Centered Marriage";

export const GROWING_SERIES_SECTIONS = [
  { id: "purpose", label: "God's purpose for marriage", days: [1, 2, 3, 4, 5] as const },
  { id: "love", label: "Love, honor and understanding", days: [6, 7, 8, 9, 10] as const },
  { id: "communication", label: "Communication and forgiveness", days: [11, 12, 13, 14, 15] as const },
  { id: "prayer", label: "Prayer, faith and spiritual agreement", days: [16, 17, 18, 19, 20] as const },
  { id: "covenant", label: "Intimacy, trust and covenant faithfulness", days: [21, 22, 23, 24, 25] as const },
  { id: "legacy", label: "Family vision, stewardship and legacy", days: [26, 27, 28, 29, 30] as const },
  { id: "renewal", label: "Covenant renewal and dedication", days: [31] as const },
] as const;

/** Full authored day. Days without body stay unpublished until import. */
export type GrowingSeriesDaySeed = {
  day: number;
  title: string;
  scriptureRef: string;
  body: string;
  marriageApplication: string;
  prayerPoints: [string, string, string, string, string];
  declaration: string;
  furtherStudy: [string, string, string];
  discussionQuestion: string;
  assignment: string;
  published?: boolean;
};

export type GrowingSeriesDayRecord = GrowingSeriesDaySeed & {
  id: string;
  seriesId: typeof GROWING_SERIES_ID;
  updatedAt: string;
};

export type GrowingDayProgressRecord = {
  coupleLinkId: string;
  dayId: string;
  userId: string;
  completedAt: string | null;
  bookmarked: boolean;
  favorite: boolean;
  invitedPartnerAt: string | null;
  updatedAt: string;
};

export type GrowingDayProgressView = GrowingSeriesDayRecord & {
  completedByMe: boolean;
  completedBySpouse: boolean;
  bookmarked: boolean;
  favorite: boolean;
};

export type CoupleSpiritualTestimonyCategory =
  | "answered-prayer"
  | "marriage-breakthrough"
  | "family-milestone"
  | "financial"
  | "spiritual-encounter"
  | "gratitude";

export type CoupleSpiritualTestimonyRecord = {
  id: string;
  coupleLinkId: string;
  createdBy: string;
  title: string;
  body: string;
  category: CoupleSpiritualTestimonyCategory;
  dateKey: string;
  privacy: "personal" | "couple";
  favorite: boolean;
  photoKey: string | null;
  sourcePrayerId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CoupleScriptureFavoriteRecord = {
  id: string;
  coupleLinkId: string;
  userId: string;
  reference: string;
  translation: string;
  note: string;
  shared: boolean;
  createdAt: string;
};

export type CoupleScriptureReflectionRecord = {
  id: string;
  coupleLinkId: string;
  userId: string;
  reference: string;
  translation: string;
  body: string;
  shared: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CouplePrayerPrayConfirmRecord = {
  id: string;
  entryId: string;
  coupleLinkId: string;
  userId: string;
  prayedAt: string;
};

export type CouplePrayerAltarPrefsRecord = {
  coupleLinkId: string;
  userId: string;
  scheduledTime: string | null;
  reminderEnabled: boolean;
  updatedAt: string;
};

export const SPIRITUAL_GOAL_TEMPLATES = [
  {
    id: "pray-together-weekly",
    title: "Pray together regularly",
    description: "Set aside unhurried prayer time as a couple each week.",
  },
  {
    id: "finish-becoming-one",
    title: "Complete Becoming One (31 days)",
    description: "Walk the series at your own pace — each spouse marks their own days.",
  },
  {
    id: "scripture-together",
    title: "Read Scripture together",
    description: "Share a weekly Scripture meditation and talk about it.",
  },
  {
    id: "family-altar",
    title: "Establish a family altar",
    description: "A simple household rhythm of prayer and thanksgiving.",
  },
  {
    id: "serve-together",
    title: "Serve together",
    description: "Choose one act of service as a couple this season.",
  },
] as const;

export const TESTIMONY_CATEGORIES: { id: CoupleSpiritualTestimonyCategory; label: string }[] = [
  { id: "answered-prayer", label: "Answered prayer" },
  { id: "marriage-breakthrough", label: "Marriage breakthrough" },
  { id: "family-milestone", label: "Family milestone" },
  { id: "financial", label: "Financial testimony" },
  { id: "spiritual-encounter", label: "Spiritual encounter" },
  { id: "gratitude", label: "Gratitude for God's faithfulness" },
];

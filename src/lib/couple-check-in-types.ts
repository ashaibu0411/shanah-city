export const CHECK_IN_DIMENSIONS = [
  {
    id: "communication",
    label: "Communication",
    prompt: "What do you want to say about how you have been talking this week?",
    conversationStarter: "What would help you feel heard?",
  },
  {
    id: "connection",
    label: "Emotional connection",
    prompt: "What has closeness felt like for you lately, if you want to say?",
    conversationStarter: "When did you feel close recently?",
  },
  {
    id: "quality-time",
    label: "Quality time",
    prompt: "What time together would you like, even if it is small?",
    conversationStarter: "What would a meaningful hour look like?",
  },
  {
    id: "appreciation",
    label: "Appreciation",
    prompt: "What are you thankful for in your spouse this week?",
    conversationStarter: "Name one kindness you noticed.",
  },
  {
    id: "spiritual",
    label: "Faith and prayer",
    prompt: "Is there a prayer or a piece of faith you want to share?",
    conversationStarter: "What can we pray about by name?",
  },
  {
    id: "responsibilities",
    label: "Shared responsibilities",
    prompt: "What part of the week could use a hand?",
    conversationStarter: "What would lighten the load?",
  },
  {
    id: "support",
    label: "Requests for support",
    prompt: "What kind of support would help, if you want to ask?",
    conversationStarter: "You can skip this. Nothing is required.",
  },
] as const;

export type CheckInDimensionId = (typeof CHECK_IN_DIMENSIONS)[number]["id"];

export type CoupleCheckInAnswerRecord = {
  id: string;
  weekId: string;
  userId: string;
  dimension: CheckInDimensionId;
  reflection?: string;
  rating?: number;
  shareWithSpouse: boolean;
  createdAt: string;
};

export type CoupleCheckInWeekRecord = {
  id: string;
  coupleLinkId: string;
  weekStart: string;
  createdAt: string;
};

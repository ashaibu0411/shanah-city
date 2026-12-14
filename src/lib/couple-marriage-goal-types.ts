export const MARRIAGE_GOAL_CATEGORIES = [
  { id: "spiritual", label: "Spiritual" },
  { id: "financial", label: "Financial" },
  { id: "family", label: "Family" },
  { id: "parenting", label: "Parenting" },
  { id: "communication", label: "Communication" },
  { id: "enrichment", label: "Marriage enrichment" },
  { id: "experiences", label: "Experiences and travel" },
  { id: "service", label: "Service and ministry" },
  { id: "home", label: "Home and lifestyle" },
  { id: "personal", label: "Personal growth" },
  { id: "relationship", label: "Relationship development" },
] as const;

export type MarriageGoalCategory = (typeof MARRIAGE_GOAL_CATEGORIES)[number]["id"];

export type MarriageGoalMilestone = {
  id: string;
  title: string;
  done: boolean;
};

export type CoupleMarriageGoalRecord = {
  id: string;
  coupleLinkId: string;
  category: MarriageGoalCategory;
  title: string;
  description?: string;
  targetDate?: string;
  progress: number;
  milestones: MarriageGoalMilestone[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  visibility?: string;
  shareNotes?: string;
  reminder?: boolean;
  completedAt?: string | null;
};

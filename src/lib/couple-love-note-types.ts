export const COUPLE_LOVE_NOTE_TYPES = [
  { id: "appreciation", label: "Appreciation", emoji: "💛" },
  { id: "encouragement", label: "Encouragement", emoji: "🌿" },
  { id: "scripture", label: "Scripture", emoji: "📖" },
  { id: "anniversary", label: "Anniversary", emoji: "💍" },
  { id: "surprise", label: "Surprise", emoji: "🎁" },
  { id: "romance", label: "Romance", emoji: "🌹" },
  { id: "just_because", label: "Just Because", emoji: "✨" },
] as const;

export type CoupleLoveNoteType = (typeof COUPLE_LOVE_NOTE_TYPES)[number]["id"];

export const LOVE_NOTE_REACTIONS = ["❤️", "🥰", "🙏", "💐", "💛"] as const;
export type LoveNoteReactionEmoji = (typeof LOVE_NOTE_REACTIONS)[number];

export const LOVE_NOTE_PROMPTS = [
  "One thing I noticed about you today…",
  "I felt close to you when…",
  "Thank you for the way you…",
  "A prayer I have for us is…",
  "I am looking forward to…",
] as const;

export type CoupleLoveNoteReaction = {
  userId: string;
  emoji: LoveNoteReactionEmoji;
};

export type CoupleLoveNoteRecord = {
  id: string;
  coupleLinkId: string;
  fromUserId: string;
  noteType: CoupleLoveNoteType;
  body: string;
  scriptureRef?: string;
  readAt?: string;
  replyToId?: string;
  scheduledFor?: string;
  deliveredAt?: string;
  reactions: CoupleLoveNoteReaction[];
  favoriteUserIds: string[];
  createdAt: string;
};

export type CoupleLoveNoteView = CoupleLoveNoteRecord & {
  fromUserName: string;
  isFromMe: boolean;
  isUnread: boolean;
  isFavorite: boolean;
  isScheduled: boolean;
  studio?: {
    templateSlug: string;
    layout: string;
    motif: string;
    paper: string;
    ink: string;
    accent: string;
    font: "display" | "plain";
    greeting: string;
    message: string;
    scriptureRef: string;
    scriptureText: string;
    closing: string;
    recipientName: string;
    caption: string;
    photoMediaId: string | null;
    voiceMediaId: string | null;
  } | null;
};

export type Comment = {
  id: string;
  author: string;
  authorId?: string;
  content: string;
  createdAt: string;
  parentId?: string;
  replies?: Comment[];
  reactionCounts?: import("@/lib/community-post-reactions").CommunityPostReactionCounts;
  viewerReactions?: import("@/lib/community-post-reactions").CommunityPostReactionKind[];
  /** Set when loading for the signed-in viewer; not stored in the database. */
  canManage?: boolean;
};

export type CommunityPostMediaItem = {
  url: string;
  type: "image" | "video";
  /** Stored frame for a video. Private media stays on an authorized URL. */
  posterUrl?: string;
};

export type CommunityPost = {
  id: string;
  author: string;
  authorId?: string;
  campusId: string;
  content: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  mediaItems?: CommunityPostMediaItem[];
  timeAgo: string;
  type: "prayer" | "praise" | "general" | "announcement";
  reactions: number;
  reactionCounts?: import("@/lib/community-post-reactions").CommunityPostReactionCounts;
  viewerReactions?: import("@/lib/community-post-reactions").CommunityPostReactionKind[];
  targetGroupId?: string;
  targetGroupName?: string;
  comments: Comment[];
  createdAt?: string;
  /** Set when loading posts for the signed-in viewer; not stored in the database. */
  canManage?: boolean;
};

export type CommunityStatusReactionCounts = import("@/lib/community-story-reactions").CommunityStatusReactionCounts;

export type CommunityStoryReactionKind = import("@/lib/community-story-reactions").CommunityStoryReactionKind;

export type CommunityStatusMediaType = "image" | "video" | "text" | "link" | "audio" | "live";

export type CommunityStatusStoryKind = "default" | "service_invite";

export type CommunityStatusMusic = {
  trackId: string;
  title: string;
  artist: string;
  youtubeVideoId: string;
  /** Chosen segment of the authorized recording. Older Stories omit these fields. */
  clipStartSeconds?: number;
  clipDurationSec?: 30 | 60;
};

/** Member-owned overlay audio for a photo/text story (not YouTube catalog). */
export type CommunityStatusMemberStoryAudio = {
  url: string;
};

export type CommunityStatus = {
  id: string;
  authorId: string;
  authorName: string;
  mediaUrl: string;
  mediaType: CommunityStatusMediaType;
  caption?: string;
  storyKind?: CommunityStatusStoryKind;
  groupId?: string;
  postedByUserId?: string;
  music?: CommunityStatusMusic;
  memberStoryAudio?: CommunityStatusMemberStoryAudio;
  createdAt: string;
  expiresAt: string;
  reactions?: CommunityStatusReactionCounts;
  viewerReactions?: CommunityStoryReactionKind[];
};

export type AdminPeopleGroupStatus = {
  id: string;
  name: string;
  status: "member" | "pending";
};

export type AdminPeopleFamilyMember = {
  id: string;
  name: string;
  relationship: string;
  birthYear?: string;
  notes?: string;
  allergies?: string;
  medicalNotes?: string;
  authorizedPickup?: import("@/lib/kids-types").AuthorizedPickupContact[];
};

export type AdminPeopleEntry = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  campusId: string;
  role?: string;
  participationType?: import("@/lib/member-participation").MemberParticipationType;
  pastoralRole?: "senior_pastor" | "associate_pastor" | null;
  /** Missing parish standing is active. Inactive and suspended come from MemberParishStanding. */
  standing?: "active" | "inactive" | "suspended";
  hasPhoto?: boolean;
  notifications?: {
    push: boolean;
    messages: boolean;
    announcements: boolean;
    worship: boolean;
    kids: boolean;
  };
  createdAt: string;
  familyCount: number;
  family: AdminPeopleFamilyMember[];
  groups: AdminPeopleGroupStatus[];
};

export type VolunteerCheckIn = {
  id: string;
  name: string;
  ministry: string;
  checkedInAt: string;
  atChurch: boolean;
  distanceMeters: number;
};

export type KidCheckIn = {
  id: string;
  parentName: string;
  parentUserId?: string;
  familyMemberId?: string;
  childName: string;
  ageGroup: string;
  service: string;
  notes?: string;
  allergies?: string;
  medicalNotes?: string;
  authorizedPickup?: import("@/lib/kids-types").AuthorizedPickupContact[];
  securityCode: string;
  checkedInAt: string;
  checkedOutAt?: string;
  checkedOutBy?: string;
  pickupVerified?: boolean;
  pickupVerifiedAt?: string;
};

export type ChurchEvent = {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  category: "church";
};

export type UnavailabilityRequest = {
  id: string;
  personName: string;
  group: "choir" | "pastors";
  startDate: string;
  endDate: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
};

export type MessageThread = {
  id: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  isGroup?: boolean;
  /** 0 = off. New messages expire after this many seconds. */
  disappearingSeconds?: number;
  lastMessage: string;
  lastMessageAt: string;
  createdAt: string;
};

import type { ChatMessageReaction } from "@/lib/chat-utils";

export type DirectMessage = {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  content: string;
  reactions?: ChatMessageReaction[];
  attachmentUrl?: string;
  attachmentType?: string;
  attachmentName?: string;
  editedAt?: string;
  deletedAt?: string;
  createdAt: string;
  readAt?: string;
  /** When set, message is removed after this time (disappearing messages). */
  expiresAt?: string;
  reply?: import("@/lib/chat-reply-types").ChatMessageReply;
};

export type MemberDirectoryEntry = {
  avatarUrl?: string;
  id: string;
  name: string;
  campusId: string;
};

import type { ChatMessageReaction } from "@/lib/chat-utils";

export type GroupCategory =
  | "ministry"
  | "choir"
  | "small-group"
  | "youth"
  | "other";

export type GroupVisibility = "public" | "private";

export type Group = {
  id: string;
  name: string;
  description: string;
  category: GroupCategory;
  campusId?: string;
  createdBy: string;
  creatorName: string;
  createdAt: string;
  updatedAt: string;
  visibility: GroupVisibility;
  memberIds: string[];
  adminIds: string[];
  assistantAdminIds?: string[];
  requiresApproval?: boolean;
  isSystem?: boolean;
  signupVisible?: boolean;
  meetingSchedule?: string;
  meetingLink?: string;
  iconUrl?: string;
};

export type GroupJoinRequest = {
  id: string;
  groupId: string;
  groupName: string;
  userId: string;
  userName: string;
  userEmail: string;
  status: "pending" | "approved" | "rejected";
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewedByName?: string;
};

export type SignupGroupOption = {
  id: string;
  name: string;
  description: string;
  category: GroupCategory;
  requiresApproval: boolean;
};

export type GroupMemberPreview = {
  id: string;
  name: string;
  campusId: string;
  isAdmin: boolean;
  isAssistantLeader: boolean;
  isCreator: boolean;
  /** Leader-assigned retraining — member stays on roster but cannot use group features. */
  trainingRequired?: boolean;
};

export type GroupSummary = Group & {
  memberCount: number;
  isMember: boolean;
  isAdmin: boolean;
  isAssistantLeader: boolean;
  /** True when the signed-in viewer must complete assigned training for this group. */
  trainingPending?: boolean;
};

export type GroupDetail = GroupSummary & {
  members: GroupMemberPreview[];
  /** True for the signed-in viewer when they must complete training before group access. */
  trainingPending?: boolean;
  /** True when the viewer may add members or assign leaders without being on the roster. */
  canAdminister?: boolean;
  /** Canonical private Cares oversight from Admin Group or Senior Pastor, independent of roster membership. */
  canOverseeCares?: boolean;
};

export type GroupChatMessage = {
  id: string;
  groupId: string;
  groupName: string;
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
  expiresAt?: string;
  seenCount?: number;
  reply?: import("@/lib/chat-reply-types").ChatMessageReply;
};

/** Unified messages inbox row for a group the member has chatted in. */
export type GroupChatInboxEntry = {
  groupId: string;
  name: string;
  category: GroupCategory;
  iconUrl?: string;
  updatedAt: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
};

export const groupCategoryLabels: Record<GroupCategory, string> = {
  ministry: "Ministry",
  choir: "Choir & Worship",
  "small-group": "Small Group",
  youth: "Youth & Kids",
  other: "Other",
};

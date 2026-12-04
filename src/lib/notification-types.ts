import type { GroupCategory } from "@/lib/group-types";

export type FeedReadKey =
  | "community"
  | "devotions"
  | "media"
  | "worship"
  | "meetings"
  | "kids"
  | "vision";

export type AppNotificationItemType =
  | "push"
  | "direct_message"
  | "group_chat"
  | "community"
  | "devotion"
  | "media"
  | "worship"
  | "meeting"
  | "kids"
  | "ministry_report"
  | "vision"
  | "marriage";

export type AppNotificationItem = {
  id: string;
  type: AppNotificationItemType;
  title: string;
  body: string;
  href: string;
  count: number;
  at: string;
  groupId?: string;
  groupCategory?: GroupCategory;
  groupIconUrl?: string;
  groupUpdatedAt?: string;
};

export type AppNotificationsSummary = {
  total: number;
  directMessages: number;
  groupChat: number;
  community: number;
  devotions: number;
  media: number;
  worship: number;
  meetings: number;
  kids: number;
  vision: number;
  items: AppNotificationItem[];
  chatUnread?: Pick<AppNotificationItem, "type" | "href" | "groupId" | "count">[];
};

export const FEED_READ_KEYS: FeedReadKey[] = [
  "community",
  "devotions",
  "media",
  "worship",
  "meetings",
  "kids",
  "vision",
];

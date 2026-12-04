import type { AppNotificationItem } from "@/lib/notification-types";
import { useDatabase } from "@/lib/use-database";
import * as prepNotifyDb from "@/lib/stores/marriage-prep-notifications-db";
import * as prepNotifyJson from "@/lib/stores/marriage-prep-notifications-json";

const notifyStore = () => (useDatabase() ? prepNotifyDb : prepNotifyJson);

/** Unread Marriage Prep alerts for the main notification bell. Bodies are the stored privacy-safe copy. */
export async function getMarriagePrepBellItems(userId: string): Promise<AppNotificationItem[]> {
  const items = await notifyStore().listMarriagePrepNotificationsForUser(userId, 40);
  return items
    .filter((item) => !item.readAt)
    .map((item) => ({
      id: `marriage-${item.id}`,
      type: "marriage" as const,
      title: item.title,
      body: item.body,
      href: item.actionPath,
      count: 1,
      at: item.createdAt,
    }));
}

export async function markMarriagePrepBellItemRead(userId: string, itemId: string) {
  const id = itemId.replace(/^marriage-/, "");
  await notifyStore().markMarriagePrepNotificationRead(userId, id);
}

export async function markAllMarriagePrepBellItemsRead(userId: string) {
  await notifyStore().markAllMarriagePrepNotificationsRead(userId);
}

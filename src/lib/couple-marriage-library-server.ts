import type { PublicMember } from "@/lib/auth-types";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { publishedDevotionals } from "@/lib/couple-content-server";
import { parseDevotionReading } from "@/lib/devotion-reading";
import { useDatabase } from "@/lib/use-database";
import * as contentDb from "@/lib/stores/couple-hub-content-db";
import * as contentJson from "@/lib/stores/couple-hub-content-json";

const store = () => (useDatabase() ? contentDb : contentJson);

function textList(value: unknown) {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

export async function listMarriageLibrary(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const partnerId = partnerIdFromLink(link, user.id);
  const [items, reads] = await Promise.all([publishedDevotionals(), store().listDevotionReads(link.id)]);
  return {
    items: items.map((item) => ({
      id: item.id,
      title: item.title || item.prompt,
      scripture: String(item.body.scripture ?? ""),
      mineRead: reads.some((row) => row.contentId === item.id && row.userId === user.id),
      partnerRead: partnerId ? reads.some((row) => row.contentId === item.id && row.userId === partnerId) : false,
    })),
  };
}

export async function openMarriageLibraryItem(user: PublicMember, contentId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const partnerId = partnerIdFromLink(link, user.id);
  const item = (await publishedDevotionals()).find((entry) => entry.id === contentId);
  if (!item) throw new Error("That marriage devotional is not published.");
  const reads = await store().listDevotionReads(link.id);
  const teaching = String(item.body.teaching ?? "");
  return {
    id: item.id,
    title: item.title || item.prompt,
    scripture: String(item.body.scripture ?? ""),
    teaching,
    blocks: parseDevotionReading(teaching).length,
    discussion: textList(item.body.discussion),
    prayer: textList(item.body.prayer),
    declaration: String(item.body.declaration ?? ""),
    furtherStudy: String(item.body.furtherStudy ?? ""),
    activity: String(item.body.activity ?? ""),
    mineRead: reads.some((row) => row.contentId === item.id && row.userId === user.id),
    partnerRead: partnerId ? reads.some((row) => row.contentId === item.id && row.userId === partnerId) : false,
  };
}

export async function markMarriageLibraryRead(user: PublicMember, contentId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const item = (await publishedDevotionals()).find((entry) => entry.id === contentId);
  if (!item) throw new Error("That marriage devotional is not published.");
  await store().markDevotionRead({
    coupleLinkId: link.id,
    contentId,
    userId: user.id,
    readAt: new Date().toISOString(),
  });
  return openMarriageLibraryItem(user, contentId);
}

import {
  getGroupMemberIdsForStoryNotify,
  getGroupStoryPriorityAuthorIds,
} from "@/lib/group-community-story-server";
import { getStoryCircleUserIds } from "@/lib/community-story-priority-server";
import { attachReactionsToStatuses } from "@/lib/community-status-reaction-server";
import {
  deleteExpiredCommunityStatuses,
  getActiveCommunityStatuses,
} from "@/lib/community-status-server";
import { resolveDisplayNamesForCommunityStatuses } from "@/lib/member-display-name-server";
import { isConfirmedCommunityQaContent } from "@/lib/community-qa-content";
import { notifyCommunityStory } from "@/lib/push-server";
import { useDatabase } from "@/lib/use-database";

export async function loadCommunityStatusesForViewer(viewerId?: string) {
  if (!useDatabase()) {
    return { statuses: [], priorityAuthorIds: [] as string[] };
  }
  await deleteExpiredCommunityStatuses();
  const statuses = await getActiveCommunityStatuses();
  const enriched = await attachReactionsToStatuses(statuses, viewerId);
  const withDisplayNames = (await resolveDisplayNamesForCommunityStatuses(enriched)).filter(
    (status) =>
      !isConfirmedCommunityQaContent({
        author: status.authorName,
        caption: status.caption,
        mediaUrl: status.mediaUrl,
      }),
  );
  const priorityAuthorIds = viewerId
    ? [
        ...new Set([
          ...(await getStoryCircleUserIds(viewerId)),
          ...(await getGroupStoryPriorityAuthorIds(viewerId)),
        ]),
      ]
    : [];
  return { statuses: withDisplayNames, priorityAuthorIds };
}

export async function notifyStoryPosted(input: {
  authorId: string;
  authorName: string;
  caption?: string;
  groupId?: string;
}) {
  try {
    const recipientIds = input.groupId
      ? await getGroupMemberIdsForStoryNotify(input.groupId)
      : await getStoryCircleUserIds(input.authorId);
    await notifyCommunityStory({
      authorId: input.authorId,
      authorName: input.authorName,
      caption: input.caption,
      recipientIds,
    });
  } catch {
    // Push should not block story publish.
  }
}

export type { CommunityStoryReactionKind } from "@/lib/member-types";
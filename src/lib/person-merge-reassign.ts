import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string");
  }
  return [];
}

/** Move group JSON membership from `fromUserId` into `toUserId` without duplicates. */
async function mergeGroupMembership(tx: Tx, fromUserId: string, toUserId: string) {
  const groups = await tx.group.findMany();
  for (const group of groups) {
    const memberIds = parseStringArray(group.memberIds);
    const adminIds = parseStringArray(group.adminIds);
    const assistantAdminIds = parseStringArray(group.assistantAdminIds);
  const hadFrom =
      memberIds.includes(fromUserId) ||
      adminIds.includes(fromUserId) ||
      assistantAdminIds.includes(fromUserId);
    if (!hadFrom) continue;

    const nextMemberIds = [
      ...new Set(
        memberIds.filter((id) => id !== fromUserId).concat(memberIds.includes(fromUserId) ? [toUserId] : []),
      ),
    ];
    const nextAdminIds = [
      ...new Set(
        adminIds.filter((id) => id !== fromUserId).concat(adminIds.includes(fromUserId) ? [toUserId] : []),
      ),
    ];
    const nextAssistantAdminIds = [
      ...new Set(
        assistantAdminIds
          .filter((id) => id !== fromUserId)
          .concat(assistantAdminIds.includes(fromUserId) ? [toUserId] : []),
      ),
    ];

    await tx.group.update({
      where: { id: group.id },
      data: {
        memberIds: nextMemberIds,
        adminIds: nextAdminIds,
        assistantAdminIds: nextAssistantAdminIds,
        updatedAt: new Date(),
      },
    });
  }
}

/** Reassign user-owned rows before deleting the absorbed account. */
export async function reassignUserReferences(
  tx: Tx,
  fromUserId: string,
  toUserId: string,
): Promise<{ updatedTables: string[] }> {
  const updatedTables: string[] = [];

  const track = async (label: string, action: () => Promise<{ count: number }>) => {
    const result = await action();
    if (result.count > 0) updatedTables.push(`${label}:${result.count}`);
  };

  await tx.session.deleteMany({ where: { userId: fromUserId } });
  await tx.passwordResetToken.deleteMany({ where: { userId: fromUserId } });

  await track("familyMember", () =>
    tx.familyMember.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("activityLog", () =>
    tx.activityLog.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("groupJoinRequest", () =>
    tx.groupJoinRequest.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("pushSubscription", () =>
    tx.pushSubscription.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("nativePushToken", () =>
    tx.nativePushToken.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("pushInboxItem", () =>
    tx.pushInboxItem.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("delegatedPermission", () =>
    tx.delegatedPermission.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("meetingClick", () =>
    tx.meetingClick.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("devotionReaction", () =>
    tx.devotionReaction.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("givingRecord", () =>
    tx.givingRecord.updateMany({
      where: { userId: fromUserId },
      data: { userId: toUserId },
    }),
  );
  await track("notificationDismissal", () =>
    tx.notificationDismissal.updateMany({
      where: { userId: fromUserId },
      data: { userId: toUserId },
    }),
  );
  await track("feedReadState", () =>
    tx.feedReadState.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("galleryDownload", () =>
    tx.galleryDownload.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("temperamentAssessmentResponse", () =>
    tx.temperamentAssessmentResponse.updateMany({
      where: { userId: fromUserId },
      data: { userId: toUserId },
    }),
  );
  await track("askShepherdConversation", () =>
    tx.askShepherdConversation.updateMany({
      where: { userId: fromUserId },
      data: { userId: toUserId },
    }),
  );
  await track("askShepherdUsageDaily", () =>
    tx.askShepherdUsageDaily.updateMany({
      where: { userId: fromUserId },
      data: { userId: toUserId },
    }),
  );
  await track("followUpWorkerAvailability", () =>
    tx.followUpWorkerAvailability
      .deleteMany({ where: { userId: fromUserId } })
      .then((deleted) => ({ count: deleted.count })),
  );

  await tx.userBlock.deleteMany({
    where: { OR: [{ blockerId: fromUserId }, { blockedUserId: fromUserId }] },
  });
  await tx.messageReport.updateMany({
    where: { reporterId: fromUserId },
    data: { reporterId: toUserId },
  });
  await tx.messageReport.updateMany({
    where: { reportedUserId: fromUserId },
    data: { reportedUserId: toUserId },
  });
  await tx.messageThread.updateMany({
    where: { participantAId: fromUserId },
    data: { participantAId: toUserId },
  });
  await tx.messageThread.updateMany({
    where: { participantBId: fromUserId },
    data: { participantBId: toUserId },
  });

  await mergeGroupMembership(tx, fromUserId, toUserId);

  return { updatedTables };
}
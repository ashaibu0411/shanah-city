import { Prisma } from "@prisma/client";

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

const IDENTIFIER = /^[A-Za-z][A-Za-z0-9]*$/;

/** Drop absorbed rows that would violate a unique key, then point the rest at the survivor. Does not insert records. */
export async function moveUserColumn(
  tx: Tx,
  table: string,
  column: string,
  matchColumns: string[],
  fromUserId: string,
  toUserId: string,
): Promise<{ moved: number; keptExisting: number }> {
  for (const name of [table, column, ...matchColumns]) {
    if (!IDENTIFIER.test(name)) throw new Error("Invalid merge column.");
  }
  const tableSql = Prisma.raw(`"${table}"`);
  const columnSql = Prisma.raw(`"${column}"`);
  const matchSql =
    matchColumns.length === 0
      ? Prisma.raw("TRUE")
      : Prisma.raw(matchColumns.map((name) => `s."${name}" = a."${name}"`).join(" AND "));
  const keptExisting = await tx.$executeRaw(
    Prisma.sql`DELETE FROM ${tableSql} AS a USING ${tableSql} AS s WHERE a.${columnSql} = ${fromUserId} AND s.${columnSql} = ${toUserId} AND ${matchSql}`,
  );
  const moved = await tx.$executeRaw(
    Prisma.sql`UPDATE ${tableSql} SET ${columnSql} = ${toUserId} WHERE ${columnSql} = ${fromUserId}`,
  );
  return { moved: Number(moved), keptExisting: Number(keptExisting) };
}

/** Reassign user-owned rows before deleting the absorbed account. */
export async function reassignUserReferences(
  tx: Tx,
  fromUserId: string,
  toUserId: string,
  emails?: { absorbEmail: string; survivorEmail: string },
): Promise<{ updatedTables: string[] }> {
  const updatedTables: string[] = [];

  const track = async (label: string, action: () => Promise<{ count: number }>) => {
    const result = await action();
    if (result.count > 0) updatedTables.push(`${label}:${result.count}`);
  };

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
  await track("delegatedPermission", async () => {
    const result = await moveUserColumn(tx, "DelegatedPermission", "userId", ["permission"], fromUserId, toUserId);
    return { count: result.moved + result.keptExisting };
  });
  await track("meetingClick", () =>
    tx.meetingClick.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("devotionReaction", async () => {
    const result = await moveUserColumn(
      tx,
      "DevotionReaction",
      "userId",
      ["devotionId", "emoji"],
      fromUserId,
      toUserId,
    );
    return { count: result.moved + result.keptExisting };
  });
  await track("givingRecord", async () => {
    if (emails) {
      await tx.givingRecord.updateMany({
        where: { userId: fromUserId, donorEmail: { equals: emails.absorbEmail, mode: "insensitive" } },
        data: { donorEmail: emails.survivorEmail },
      });
    }
    return tx.givingRecord.updateMany({
      where: { userId: fromUserId },
      data: { userId: toUserId },
    });
  });
  await track("givingAnedotLedger", () =>
    tx.givingAnedotDonationLedger.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("givingAnedotIntent", () =>
    tx.givingAnedotIntent.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("notificationDismissal", async () => {
    const result = await moveUserColumn(tx, "NotificationDismissal", "userId", ["itemId"], fromUserId, toUserId);
    return { count: result.moved + result.keptExisting };
  });
  await track("pushInboxItem", async () => {
    const result = await moveUserColumn(tx, "PushInboxItem", "userId", ["dedupeKey"], fromUserId, toUserId);
    return { count: result.moved + result.keptExisting };
  });
  await track("feedReadState", async () => {
    const result = await moveUserColumn(tx, "FeedReadState", "userId", ["feedKey"], fromUserId, toUserId);
    return { count: result.moved + result.keptExisting };
  });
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
  await track("askShepherdUsageDaily", async () => {
    const result = await moveUserColumn(tx, "AskShepherdUsageDaily", "userId", ["dayUtc"], fromUserId, toUserId);
    return { count: result.moved + result.keptExisting };
  });
  await track("serviceAttendance", async () => {
    const result = await moveUserColumn(
      tx,
      "ServiceAttendance",
      "userId",
      ["serviceDateKey", "serviceKey"],
      fromUserId,
      toUserId,
    );
    return { count: result.moved + result.keptExisting };
  });
  await track("communicationPreference", async () => {
    const result = await moveUserColumn(
      tx,
      "CommunicationPreference",
      "userId",
      ["purpose", "channel"],
      fromUserId,
      toUserId,
    );
    return { count: result.moved + result.keptExisting };
  });
  await track("memberBirthday", async () => {
    const result = await moveUserColumn(tx, "MemberBirthday", "userId", [], fromUserId, toUserId);
    return { count: result.moved + result.keptExisting };
  });
  await track("memberParishStanding", async () => {
    const result = await moveUserColumn(tx, "MemberParishStanding", "userId", [], fromUserId, toUserId);
    return { count: result.moved + result.keptExisting };
  });
  await track("stripeSyncLease", async () => {
    const result = await moveUserColumn(tx, "GivingStripeMemberSyncLease", "userId", [], fromUserId, toUserId);
    return { count: result.moved + result.keptExisting };
  });
  await track("pastoralRole", () =>
    tx.pastoralRoleSlot.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("covenantPartnership", () =>
    tx.covenantPartnership.updateMany({ where: { userId: fromUserId }, data: { userId: toUserId } }),
  );
  await track("communityPost", () =>
    tx.communityPost.updateMany({ where: { authorId: fromUserId }, data: { authorId: toUserId } }),
  );
  await track("comment", () =>
    tx.comment.updateMany({ where: { authorId: fromUserId }, data: { authorId: toUserId } }),
  );
  await track("mergeAuditActor", () =>
    tx.userMergeAudit.updateMany({ where: { actorUserId: fromUserId }, data: { actorUserId: toUserId } }),
  );
  await track("mergeAuditSurvivor", () =>
    tx.userMergeAudit.updateMany({ where: { survivorUserId: fromUserId }, data: { survivorUserId: toUserId } }),
  );
  await track("dismissalActor", () =>
    tx.userDuplicateDismissal.updateMany({ where: { dismissedBy: fromUserId }, data: { dismissedBy: toUserId } }),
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
  await tx.message.updateMany({
    where: { senderId: fromUserId },
    data: { senderId: toUserId },
  });
  await track("postReaction", async () => {
    const result = await moveUserColumn(
      tx,
      "CommunityPostReaction",
      "userId",
      ["postId", "kind"],
      fromUserId,
      toUserId,
    );
    return { count: result.moved + result.keptExisting };
  });

  await mergeGroupMembership(tx, fromUserId, toUserId);

  return { updatedTables };
}